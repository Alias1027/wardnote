package org.wardnote.connect.preview;

public final class PolicyTest {
    private static int n;
    private static void check(boolean ok){if(!ok)throw new AssertionError("Case "+n);n++;}
    public static void main(String[] args){
        String root="https://ward.example.org";
        check(root.equals(SitePolicy.origin("HTTPS://WARD.Example.Org:443/")));
        check("https://10.2.3.4:9443".equals(SitePolicy.origin("https://10.2.3.4:9443/")));
        for(String bad:new String[]{"http://ward.example.org",root+"@x.com",root+"#x",root+":0",root+":080",root+":65536",root+"?x",root+"/admin","file:///root","https://1","https://127.0.0.01","https://0x7f000001","https://xn--test.net","https://a..org","https://a.com\\@b.com","https://a.com.","https://a.org\n","https://u:p@a.org"})check(SitePolicy.origin(bad)==null);
        check(SitePolicy.accepts(root,root+"/",true));
        check(SitePolicy.accepts(root,root+"/index.html",true));
        check(SitePolicy.accepts(root,root+"/api/status?a=1",false));
        check(!SitePolicy.accepts(root,root+"/api/status",true));
        for(String bad:new String[]{"https://ward.example.org.other.org/","http://ward.example.org/",root+":8443/",root+"@evil.org/",root+"/\\x","content://example/a","data:text/plain,hello","intent://x","javascript:void(0)"})check(!SitePolicy.accepts(root,bad,false));
        for(String good:new String[]{"ward-test.wnx","wardnote_12.wnpart","demo.wnmanifest"})check(SitePolicy.allowedName(good));
        for(String bad:new String[]{"demo.json","x.txt","../../a.wnx","a.wnx.apk","demo.wnx\n","\\a.wnx",":.wnx"})check(!SitePolicy.allowedName(bad));
        System.out.println("Site and file policy cases passed: "+n);
    }
}
