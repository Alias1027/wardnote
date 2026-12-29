package org.wardnote.connect.preview;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.*;
import java.io.*;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Only newly allocated SAF documents; no filesystem, URI or clipboard API is exposed to JavaScript.
 * Messages use a one-page port given only to the top frame at the confirmed origin.
 */
final class SecureFiles {
    private static final int PICK=712, SAVE=713, LIMIT=16*1024*1024;
    private final MainActivity activity;
    private final ContentResolver resolver;
    private final Copy copy;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private ValueCallback<Uri[]> input;
    private WebMessagePort port;
    private boolean active=true,writing,awaitingPicker;
    private volatile boolean cancelled;
    private String name;
    private int expected,count;
    private Uri target;
    private OutputStream stream;
    private MessageDigest digest;
    SecureFiles(MainActivity activity,Copy copy){this.activity=activity;this.copy=copy;resolver=activity.getContentResolver();}
    boolean busy(){return input!=null||writing||awaitingPicker;}
    boolean picker(){return awaitingPicker;}
    private String t(int i){return copy.t(i);}
    void attach(WebView page, String origin){
        final WebMessagePort[] pair=page.createWebMessageChannel();
        port=pair[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
            @Override public void onMessage(WebMessagePort p, WebMessage msg){
                if(!active||port==null||msg==null)return;
                String value=msg.getData();if(value==null||value.length()>50000){error();return;}
                if(value.startsWith("open:")){
                    if(busy()){reply("error");return;}
                    String[] args=value.split(":",-1);
                    if(args.length!=3||!args[1].matches("[1-9][0-9]{0,7}")||!SitePolicy.allowedName(args[2])){error();return;}
                    expected=Integer.parseInt(args[1]);name=args[2];if(expected>LIMIT){error();return;}
                    Intent create=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/octet-stream");
                    create.addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY,true).putExtra(Intent.EXTRA_TITLE,name);
                    create.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    writing=true;count=0;
                    try{awaitingPicker=true;activity.startActivityForResult(create,SAVE);}
                    catch(RuntimeException e){awaitingPicker=false;error();}
                }else if(writing&&!awaitingPicker){
                    if(pending){abort();return;}
                    pending=true;
                    io.execute(()->{
                        try{
                            if(cancelled||stream==null)throw new IOException();
                            if(value.startsWith("data:")){
                                byte[] b=Base64.decode(value.substring(5),Base64.NO_WRAP);
                                if(b.length<1||b.length>32768||count+b.length>expected)throw new IOException();
                                stream.write(b);digest.update(b);count+=b.length;
                                done("next");
                            }else if(value.equals("finish")&&count==expected){
                                stream.close();stream=null;
                                MessageDigest read=MessageDigest.getInstance("SHA-256");
                                int total=0;
                                try(InputStream in=resolver.openInputStream(target)){
                                    byte[] buf=new byte[32768];int n;
                                    while((n=in.read(buf))!=-1){
                                        if(cancelled||n==0||(total+=n)>expected)throw new IOException();
                                        read.update(buf,0,n);
                                    }
                                }
                                if(total!=expected||!MessageDigest.isEqual(digest.digest(),read.digest()))throw new IOException();
                                done("verified");
                            }else throw new IOException();
                        }catch(Exception e){abort();}
                    });
                }else if(!value.equals("cancel"))reply("error");
            }
        });
        page.postWebMessage(new WebMessage("wardnote-save-v1",new WebMessagePort[]{pair[1]}),Uri.parse(origin));
    }
    private boolean pending;
    private void done(String msg){
        activity.runOnUiThread(()->{if(active&&writing&&!cancelled){pending=false;if("verified".equals(msg))writing=false;reply(msg);}});
    }
    private void reply(String message){
        if(active&&port!=null)try{port.postMessage(new WebMessage(message));}catch(IllegalStateException ignored){}
    }
    private void error(){
        if(writing&&pending){abort();return;}
        pending=false;writing=false;reply("error");activity.notice(10);
    }
    private void closeStream(){
        try{if(stream!=null)stream.close();}catch(Exception ignored){}stream=null;
    }
    private void abort(){
        if(cancelled)return;
        cancelled=true;
        activity.runOnUiThread(()->{
            if(!active)return;
            io.execute(()->{closeStream();activity.runOnUiThread(()->{
                if(!active)return;
                cancelled=false;pending=false;error();
            });});
        });
    }
    void close(){
        active=false;cancelled=true;complete(null);
        if(port!=null)try{port.close();}catch(RuntimeException ignored){}
        io.execute(this::closeStream);io.shutdown();
    }
    private boolean multi;
    boolean pick(ValueCallback<Uri[]> result,WebChromeClient.FileChooserParams params,String origin){
        if(!active||busy()||(params.getMode()!=0&&params.getMode()!=1)){result.onReceiveValue(null);return true;}
        input=result;multi=params.getMode()==WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        new AlertDialog.Builder(activity).setTitle(origin).setMessage(t(12)+"\n\n"+t(9))
            .setNegativeButton(t(4),(d,k)->complete(null)).setOnCancelListener(d->complete(null))
            .setPositiveButton(t(13),(d,k)->{
                if(!active||input==null)return;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multi).putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try{awaitingPicker=true;activity.startActivityForResult(i,PICK);}
                catch(RuntimeException e){awaitingPicker=false;complete(null);activity.notice(9);}
            }).show();
        return true;
    }
    private void complete(Uri[] uris){
        ValueCallback<Uri[]> old=input;input=null;if(old!=null)old.onReceiveValue(uris);
    }
    private void check(Uri uri,boolean output)throws IOException{
        if(uri==null||!"content".equals(uri.getScheme())||uri.getAuthority()==null||!DocumentsContract.isDocumentUri(activity,uri))throw new IOException();
        try(Cursor cur=resolver.query(uri,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE},null,null,null)){
            if(cur==null||!cur.moveToFirst()||cur.isNull(1)||!SitePolicy.allowedName(cur.getString(0)))throw new IOException();
            if(output?(cur.getLong(1)!=0||!name.equals(cur.getString(0))):(cur.getLong(1)<=0||cur.getLong(1)>LIMIT))throw new IOException();
        }
    }
    void result(int request,int code,Intent data){
        if(!active||!awaitingPicker)return;
        if(request==PICK&&input!=null){
            awaitingPicker=false;
            if(code!=Activity.RESULT_OK||data==null){complete(null);return;}
            io.execute(()->{
                try{
                    ClipData clip=data.getClipData();int n=clip==null?1:clip.getItemCount();
                    if(n<1||n>(multi?10001:1))throw new IOException();
                    Uri[] files=new Uri[n];
                    for(int i=0;i<n;i++){
                        if(cancelled)return;
                        Uri uri=clip==null?data.getData():clip.getItemAt(i).getUri();check(uri,false);files[i]=uri;
                    }
                    activity.runOnUiThread(()->{if(active)complete(files);});
                }catch(Exception e){activity.runOnUiThread(()->{if(active){complete(null);activity.notice(9);}});}
            });
        }else if(request==SAVE&&writing){
            awaitingPicker=false;
            if(code!=Activity.RESULT_OK||data==null){error();return;}
            pending=true;
            io.execute(()->{
                try{
                    if(cancelled)return;
                    target=data.getData();check(target,true);
                    digest=MessageDigest.getInstance("SHA-256");
                    stream=resolver.openOutputStream(target,"w");
                    if(stream==null)throw new IOException();
                    done("ready");
                }catch(Exception e){abort();}
            });
        }
    }
}
