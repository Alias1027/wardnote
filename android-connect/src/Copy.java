package org.wardnote.connect.preview;

import java.util.Locale;
import android.view.View;

/** Local prompts remain usable before any page or network access. */
final class Copy {
  static final String[] languages={"简体中文","English","Español","Français","Русский","العربية","हिन्दी","اردو"};
  static final String[] codes={"zh","en","es","fr","ru","ar","hi","ur"};
  private final static String[][] strings={
    {"未连接","Disconnected","Sin conexión","Déconnecté","Нет подключения","غير متصل","कनेक्ट नहीं है","رابطہ منقطع"},
    {"站点工作区独立于离线版。只连接机构核准的 HTTPS 根地址。连接会联系该站点，临床资料同步另行授权。","This workspace is separate from Offline. Enter only an approved HTTPS site root. Connecting contacts that site. Record sync needs separate authorization.","Este espacio es independiente de Offline. Usa solo la raíz HTTPS aprobada. La conexión contacta con el sitio. La sincronización requiere otra autorización.","Cet espace est distinct de la version hors ligne. Utilisez uniquement une adresse racine HTTPS approuvée. La connexion contacte ce site. La synchronisation requiert une autorisation distincte.","Это пространство отдельно от Offline. Введите только одобренный корневой HTTPS-адрес. При подключении приложение свяжется с сайтом. Синхронизация требует отдельного разрешения.","مساحة العمل منفصلة عن النسخة دون اتصال. أدخل عنوان جذر HTTPS معتمدًا فقط. سيتصل التطبيق بالموقع. تتطلب المزامنة إذنًا منفصلًا.","यह कार्यक्षेत्र ऑफलाइन संस्करण से अलग है। केवल स्वीकृत HTTPS मूल पता डालें। ऐप इस साइट से जुड़ेगा। सिंक के लिए अलग अनुमति चाहिए।","یہ جگہ آف لائن نسخے سے الگ ہے۔ صرف منظور شدہ HTTPS بنیادی پتہ دیں۔ ایپ سائٹ سے رابطہ کرے گی۔ مطابقت پذیری کے لیے الگ اجازت درکار ہے۔"},
    {"检查地址","Review address","Revisar dirección","Vérifier l’adresse","Проверить адрес","مراجعة العنوان","पता जाँचें","پتہ دیکھیں"},
    {"本次连接","Connect once","Conectar una vez","Connexion unique","Подключиться один раз","اتصال لمرة واحدة","एक बार जोड़ें","ایک بار جڑیں"},
    {"取消","Cancel","Cancelar","Annuler","Отмена","إلغاء","रद्द करें","منسوخ کریں"},
    {"仅允许 HTTPS 根地址，不含账号、路径或参数。","Use only an HTTPS root without credentials, path or query.","Solo la raíz HTTPS sin credenciales, ruta ni parámetros.","Racine HTTPS uniquement, sans identifiants, chemin ou paramètres.","Только корневой HTTPS-адрес без учётных данных, пути и параметров.","عنوان HTTPS الجذري فقط دون حساب أو مسار أو معاملات.","केवल HTTPS मूल पता दें। खाता, पथ या पैरामीटर न जोड़ें।","صرف HTTPS بنیادی پتہ دیں۔ اکاؤنٹ، راستہ یا پیرامیٹر شامل نہ کریں۔"},
    {"断开","Disconnect","Desconectar","Déconnecter","Отключить","قطع الاتصال","डिस्कनेक्ट करें","رابطہ منقطع کریں"},
    {"请先保存并退出站点账号。断开将关闭当前页面，未保存的输入可能丢失。","Save and sign out first. Disconnecting closes the page. Unsaved input may be lost.","Guarda y cierra la sesión antes de desconectar. Se cerrará la página y se pueden perder cambios sin guardar.","Enregistrez et déconnectez votre compte. Fermer la page peut entraîner la perte des modifications non enregistrées.","Сначала сохраните изменения и выйдите из аккаунта. При закрытии страницы несохранённые данные могут быть потеряны.","احفظ وسجّل الخروج أولًا. ستُغلق الصفحة وقد تفقد التغييرات غير المحفوظة.","पहले सहेजें और साइन आउट करें। पेज बंद होगा और बिना सहेजे बदलाव खो सकते हैं।","پہلے محفوظ کر کے سائن آؤٹ کریں۔ صفحہ بند ہو گا اور غیر محفوظ تبدیلیاں ضائع ہو سکتی ہیں۔"},
    {"连接失败，请检查地址、证书和系统 WebView。","Connection failed. Check the address, certificate and system WebView.","Error de conexión. Comprueba la dirección, el certificado y WebView.","Échec de connexion. Vérifiez l’adresse, le certificat et WebView.","Ошибка подключения. Проверьте адрес, сертификат и WebView.","فشل الاتصال. تحقق من العنوان والشهادة وWebView.","कनेक्शन विफल। पता, प्रमाणपत्र और WebView जाँचें।","رابطہ ناکام۔ پتہ، سرٹیفکیٹ اور WebView دیکھیں۔"},
    {"仅支持 .wnx、.wnpart 和 .wnmanifest 文件。其他导出、录音或打印请用浏览器。","Only .wnx, .wnpart and .wnmanifest files. Use a browser for other exports, recording or printing.","Solo .wnx, .wnpart y .wnmanifest. Para otras exportaciones, grabación o impresión, usa un navegador.","Fichiers .wnx, .wnpart et .wnmanifest uniquement. Utilisez un navigateur pour les autres exports, l’enregistrement ou l’impression.","Только .wnx, .wnpart и .wnmanifest. Для других форматов, записи звука или печати используйте браузер.","ملفات ‎.wnx و‎.wnpart و‎.wnmanifest فقط. استخدم المتصفح للتصدير الآخر أو التسجيل أو الطباعة.","केवल .wnx, .wnpart और .wnmanifest। अन्य निर्यात, रिकॉर्डिंग या प्रिंट के लिए ब्राउज़र खोलें।","صرف .wnx، .wnpart اور .wnmanifest۔ دیگر برآمدات، ریکارڈنگ یا پرنٹ کے لیے براؤزر استعمال کریں۔"},
    {"未核验文件。请检查目录，残缺文件不能用于恢复。","File not verified. Check for partial files. Do not restore from them.","Archivo sin verificar. No restaures desde archivos incompletos.","Fichier non vérifié. Ne restaurez pas de fichiers incomplets.","Файл не проверен. Не восстанавливайте из неполных файлов.","لم يتم التحقق من الملف. لا تستعد البيانات من ملفات ناقصة.","फ़ाइल सत्यापित नहीं है। अधूरी फ़ाइल से पुनर्स्थापन न करें।","فائل کی تصدیق نہیں ہوئی۔ نامکمل فائل سے بحال نہ کریں۔"},
    {"请先完成文件操作。","Finish the file operation first.","Termina la operación de archivo.","Terminez l’opération de fichier.","Завершите операцию с файлом.","أكمل عملية الملف أولًا.","पहले फ़ाइल का कार्य पूरा करें।","پہلے فائل کا عمل پورا کریں۔"},
    {"将所选文件交给此站点的网页处理？","Allow this site to read the selected files?","¿Permitir al sitio leer los archivos elegidos?","Autoriser ce site à lire les fichiers sélectionnés ?","Разрешить сайту прочитать выбранные файлы?","هل تسمح للموقع بقراءة الملفات المحددة؟","साइट को चुनी फ़ाइलें पढ़ने दें?","سائٹ کو منتخب فائلیں پڑھنے دیں؟"},
    {"继续","Continue","Continuar","Continuer","Продолжить","متابعة","जारी रखें","جاری رکھیں"}
  };
  int index=1;
  Copy(){String lang=Locale.getDefault().getLanguage();for(int i=0;i<codes.length;i++)if(lang.equals(codes[i]))index=i;}
  String t(int id){return strings[id][index];}
  int direction(){return index==5||index==7?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR;}
}
