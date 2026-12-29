package org.wardnote.connect.preview;
import android.app.*;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.text.InputType;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Optional trusted-server client. Never accepts a URL from an incoming intent. */
public final class MainActivity extends Activity {
    private final Copy copy=new Copy();
    private volatile String approved;
    private volatile boolean paused;
    private WebView page;
    private SecureFiles files;
    private AlertDialog resumePrompt;
    private ServiceWorkerController workers;
    private String address="";
    private String saveScript;
    private int navigation;
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    void notice(int id){Toast.makeText(this,copy.t(id),Toast.LENGTH_LONG).show();}
    private LinearLayout frame(){
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setLayoutDirection(copy.direction());
        box.setOnApplyWindowInsetsListener((v,i)->{
            if(android.os.Build.VERSION.SDK_INT>=30){
                android.graphics.Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        setContentView(box);box.requestApplyInsets();
        return box;
    }
    private TextView label(String text,int size){
        TextView v=new TextView(this);v.setText(text);v.setTextSize(size);v.setTextColor(0xff194e43);
        v.setPadding(dp(8),dp(9),dp(8),dp(9));return v;
    }
    private Button button(int title,View.OnClickListener handler){
        Button b=new Button(this);b.setText(copy.t(title));b.setAllCaps(false);b.setOnClickListener(handler);return b;
    }
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        try(InputStream in=getAssets().open("save.js")){
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            byte[] buffer=new byte[4096];int n;
            while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
            saveScript=new String(out.toByteArray(),StandardCharsets.UTF_8);
        }catch(IOException ignored){notice(8);finish();return;}
        home();
    }
    private void home(){
        ScrollView scroll=new ScrollView(this);frame().addView(scroll);
        LinearLayout form=new LinearLayout(this);form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(18),dp(22),dp(18),dp(12));scroll.addView(form);
        form.addView(label("WardNote Connect",25));
        Spinner lang=new Spinner(this);
        lang.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,Copy.languages));
        lang.setSelection(copy.index);form.addView(lang,-1,dp(54));
        form.addView(label(copy.t(0),20));form.addView(label(copy.t(1),16));
        EditText url=new EditText(this);
        url.setHint("https://ward.example.org/");url.setSingleLine(true);
        url.setTextDirection(View.TEXT_DIRECTION_LTR);url.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        url.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        url.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);url.setSaveEnabled(false);url.setText(address);form.addView(url);
        form.addView(button(2,v->{
            String root=SitePolicy.origin(url.getText().toString().trim());
            if(root==null){url.setError(copy.t(5));return;}
            new AlertDialog.Builder(this).setTitle(copy.t(3)).setMessage("\u2066"+root+"\u2069\n\n"+copy.t(1))
                .setNegativeButton(copy.t(4),null).setPositiveButton(copy.t(3),(d,i)->{
                    if(page!=null)return;
                    try{connect(root);}catch(RuntimeException e){disconnect();notice(8);}
                }).show();
        }));
        form.addView(label(copy.t(9),14));
        lang.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){
            public void onNothingSelected(AdapterView<?> v){}
            public void onItemSelected(AdapterView<?> v,View child,int i,long id){
                if(i!=copy.index&&lang.isAttachedToWindow()&&page==null){
                    address=url.getText().toString();copy.index=i;home();
                }
            }
        });
    }
    private static WebResourceResponse reject(){
        return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
    }
    private boolean allowed(WebResourceRequest req){
        return !paused&&SitePolicy.accepts(approved,req.getUrl().toString(),req.isForMainFrame());
    }
    private void connect(String root){
        address=root;
        WebView.setWebContentsDebuggingEnabled(false);
        workers=ServiceWorkerController.getInstance();
        workers.getServiceWorkerWebSettings().setAllowFileAccess(false);
        workers.getServiceWorkerWebSettings().setAllowContentAccess(false);
        workers.setServiceWorkerClient(new ServiceWorkerClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r){return allowed(r)?null:reject();}
        });
        WebView w=new WebView(this);page=w;approved=root;paused=false;
        workers.getServiceWorkerWebSettings().setBlockNetworkLoads(false);
        w.setSaveEnabled(false);w.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        w.setOnLongClickListener(v->true);
        WebSettings s=w.getSettings();
        s.setAllowContentAccess(false);s.setAllowFileAccess(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString()+" WardNoteConnect/0.1.8-preview");
        CookieManager cm=CookieManager.getInstance();
        cm.setAcceptCookie(true);cm.setAcceptThirdPartyCookies(w,false);
        w.setDownloadListener((url,agent,disposition,mime,length)->notice(9));
        w.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest req){req.deny();}
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> reply,FileChooserParams p){
                if(view!=page||files==null||paused||!SitePolicy.accepts(approved,view.getUrl(),true))return false;
                return files.pick(reply,p,approved);
            }
        });
        w.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                return !allowed(req)||!req.isForMainFrame()||files!=null&&files.busy();
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                return allowed(req)?null:reject();
            }
            @Override public void onReceivedSslError(WebView view,SslErrorHandler handler,SslError error){
                handler.cancel();if(view==page)notice(8);
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError err){
                if(view==page&&req.isForMainFrame())notice(8);
            }
            @Override public void onPageStarted(WebView view,String url,Bitmap icon){
                if(view!=page)return;
                navigation++;closeFiles();
                if(!SitePolicy.accepts(approved,url,true)){disconnect();notice(8);}
            }
            @Override public void onPageFinished(WebView view,String url){
                if(view!=page||files!=null||!SitePolicy.accepts(approved,url,true)||!url.equals(view.getUrl()))return;
                final int ticket=navigation;
                view.evaluateJavascript("!!(window.isSecureContext && window.crypto && crypto.subtle && window.indexedDB && navigator.locks && navigator.cookieEnabled && document.getElementById('app'))",ok->{
                    if(view!=page||ticket!=navigation)return;
                    if(!"true".equals(ok)){notice(8);return;}
                    view.evaluateJavascript(saveScript,ignored->{
                        if(view!=page||ticket!=navigation||files!=null||!SitePolicy.accepts(approved,view.getUrl(),true))return;
                        files=new SecureFiles(MainActivity.this,copy);
                        files.attach(view,root);
                    });
                });
            }
        });
        LinearLayout main=frame(),bar=new LinearLayout(this);
        TextView site=label(root,13);site.setTextDirection(View.TEXT_DIRECTION_LTR);
        bar.addView(site,new LinearLayout.LayoutParams(0,-2,1));
        bar.addView(button(6,v->confirmExit()));main.addView(bar);
        main.addView(w,new LinearLayout.LayoutParams(-1,0,1));w.loadUrl(root+"/");
    }
    private void closeFiles(){if(files!=null){files.close();files=null;}}
    private void shutdown(){
        approved=null;navigation++;paused=false;closeFiles();
        if(resumePrompt!=null){resumePrompt.dismiss();resumePrompt=null;}
        if(workers!=null){
            workers.getServiceWorkerWebSettings().setBlockNetworkLoads(true);
            workers.setServiceWorkerClient(null);workers=null;
        }
        if(page!=null){
            WebView w=page;page=null;
            w.getSettings().setBlockNetworkLoads(true);w.stopLoading();
            if(w.getParent() instanceof ViewGroup)((ViewGroup)w.getParent()).removeView(w);
            w.destroy();CookieManager.getInstance().removeSessionCookies(null);
        }
    }
    private void disconnect(){shutdown();home();}
    private void confirmExit(){
        if(files!=null&&files.busy()){notice(11);return;}
        new AlertDialog.Builder(this).setTitle(copy.t(6)).setMessage(copy.t(7))
            .setNegativeButton(copy.t(4),null).setPositiveButton(copy.t(6),(d,i)->disconnect()).show();
    }
    @Override protected void onStop(){
        if(page!=null&&!paused&&(files==null||!files.picker())){
            paused=true;page.setVisibility(View.INVISIBLE);page.onPause();
            page.getSettings().setBlockNetworkLoads(true);workers.getServiceWorkerWebSettings().setBlockNetworkLoads(true);
        }
        super.onStop();
    }
    @Override protected void onStart(){
        super.onStart();
        if(page!=null&&paused&&resumePrompt==null){
            resumePrompt=new AlertDialog.Builder(this).setTitle(copy.t(3)).setMessage("\u2066"+approved+"\u2069\n\n"+copy.t(7))
                .setCancelable(false).setNegativeButton(copy.t(6),(d,i)->{resumePrompt=null;disconnect();})
                .setPositiveButton(copy.t(3),(d,i)->{
                    resumePrompt=null;
                    if(page==null)return;
                    workers.getServiceWorkerWebSettings().setBlockNetworkLoads(false);
                    page.getSettings().setBlockNetworkLoads(false);paused=false;page.onResume();page.setVisibility(View.VISIBLE);
                }).show();
        }
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);if(files!=null)files.result(request,code,data);
    }
    @Override public void onBackPressed(){if(page!=null)confirmExit();else super.onBackPressed();}
    @Override protected void onDestroy(){shutdown();super.onDestroy();}
}
