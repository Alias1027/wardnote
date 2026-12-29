package org.wardnote.connect.preview;
import java.net.URI;
import java.util.Locale;

/** One explicit DNS name or IPv4 address. No Unicode spoofing, legacy numeric hosts or hidden port. */
public final class SitePolicy {
    public static String origin(String value) {
        try {
            if(value==null||value.length()>300||!value.matches("(?i)https://[a-z0-9.-]+(:[0-9]{1,5})?/?"))return null;
            URI u=URI.create(value);
            String h=u.getHost();
            if(h==null||h.length()>253||h.endsWith(".")||h.startsWith(".")||h.contains(".."))return null;
            h=h.toLowerCase(Locale.ROOT);
            String[] labels=h.split("\\.");
            boolean ip=h.matches("[0-9.]+");
            if(ip && labels.length!=4)return null;
            for(String label:labels) {
                if(ip) {
                    if(label.length()>3||Integer.parseInt(label)>255||(label.length()>1&&label.startsWith("0")))return null;
                } else if(label.length()>63||label.startsWith("xn--")||label.startsWith("-")||label.endsWith("-"))return null;
            }
            if(!ip&&labels[labels.length-1].matches("[0-9]+|0x[0-9a-f]+"))return null;
            int port=u.getPort();
            if(port==0||port>65535)return null;
            String root="https://"+h+(port==-1?"":":"+port);
            if(!value.equalsIgnoreCase(root)&&!value.equalsIgnoreCase(root+"/"))return null;
            return "https://"+h+(port==-1||port==443?"":":"+port);
        }catch(IllegalArgumentException e){return null;}
    }
    public static boolean accepts(String approved,String url,boolean main){
        if(approved==null||url==null||!url.startsWith(approved+"/")||url.indexOf('\\')>=0)return false;
        try{
            URI u=URI.create(url);
            if(!approved.equals(origin(u.getScheme()+"://"+u.getRawAuthority())))return false;
            return !main||("/".equals(u.getRawPath())||"/index.html".equals(u.getRawPath()))&&u.getRawQuery()==null;
        }catch(IllegalArgumentException e){return false;}
    }
    public static boolean allowedName(String name){
        return name!=null && name.matches("[A-Za-z0-9][A-Za-z0-9_-]{0,146}\\.(wnx|wnpart|wnmanifest)");
    }
}
