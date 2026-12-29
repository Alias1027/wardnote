// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
const strings=`when|日期|Date|Fecha|Date|Дата|التاريخ|तारीख|تاریخ
unknownTime|采样时间不详|Sampling time unknown|Hora de toma desconocida|Heure du prélèvement inconnue|Время забора неизвестно|وقت أخذ العينة غير معروف|नमूने का समय अज्ञात|نمونہ لینے کا وقت نامعلوم
empty|暂无可导入的病历内容|No eligible clinical content|Sin contenido clínico admisible|Aucun contenu clinique admissible|Нет доступных клинических записей|لا يوجد محتوى سريري مناسب|उपयुक्त नैदानिक सामग्री नहीं|کوئی موزوں طبی مواد نہیں
unknown|尚未评估|Not yet assessed|Sin evaluar|Non évalué|Не оценено|لم يُقيّم بعد|अभी आकलन नहीं हुआ|ابھی جائزہ نہیں لیا گیا
care|连续照护|Continuity of care|Continuidad asistencial|Continuité des soins|Преемственность помощи|استمرارية الرعاية|देखभाल की निरंतरता|نگہداشت کا تسلسل
link|关联既往就诊|Link a prior visit|Vincular visita anterior|Lier une consultation|Связать с прошлым визитом|ربط زيارة سابقة|पिछली मुलाकात जोड़ें|پچھلا معائنہ جوڑیں
detach|解除本次关联|Unlink this visit|Desvincular esta visita|Dissocier cette visite|Отвязать этот визит|فصل هذه الزيارة|यह मुलाकात अलग करें|یہ معائنہ الگ کریں
same|已核对两项身份信息及关联范围|I checked two identifiers and the visits to link|Verifiqué dos identificadores y las visitas|J’ai vérifié deux identifiants et les visites|Я сверил два идентификатора и визиты|تحققت من معرّفين ونطاق الربط|दो पहचान विवरण और मुलाकातें जाँचीं|دو شناختی تفصیلات اور معائنے جانچ لیے
code|本机患者码|Local patient code|Código local del paciente|Code patient local|Локальный код пациента|رمز المريض المحلي|स्थानीय रोगी कोड|مقامی مریض کوڈ
find|患者码查找|Find by code|Buscar por código|Recherche par code|Поиск по коду|بحث بالرمز|कोड से खोजें|کوڈ سے تلاش
check|请核对患者、时间及原文|Check identity, dates and source text|Verifique identidad, fechas y texto original|Vérifiez identité, dates et texte source|Сверьте пациента, даты и исходный текст|راجع الهوية والتواريخ والنص الأصلي|पहचान, तिथि और मूल पाठ जाँचें|شناخت، تاریخ اور اصل متن جانچیں
prior|既往就诊 · 仅供核对|Past visits · verify before use|Visitas previas · verifique antes de usar|Visites antérieures · à vérifier|Прошлые визиты · требуется сверка|زيارات سابقة · تحقق قبل الاستخدام|पिछली मुलाकातें · पहले जाँचें|پچھلے معائنے · پہلے جانچیں
med|用药变化|Medication changes|Cambios de medicación|Modifications du traitement|Изменения терапии|تغييرات الأدوية|दवा में बदलाव|دواؤں میں تبدیلی
drug|药名|Medication|Medicamento|Médicament|Препарат|الدواء|दवा|دوا
dose|剂量及用法|Dose and instructions|Dosis e indicaciones|Dose et modalités|Доза и режим|الجرعة وطريقة الاستخدام|खुराक और निर्देश|خوراک اور ہدایات
start|开始|Started|Inicio|Début|Назначен|بدء|शुरू|شروع
adjust|调整|Changed|Ajuste|Ajustement|Изменён|تعديل|बदलाव|تبدیلی
stop|停用|Stopped|Suspensión|Arrêt|Отменён|إيقاف|बंद|بند
review|复核|Reviewed|Revisión|Réévaluation|Пересмотр|مراجعة|समीक्षा|جائزہ
reason|原因|Reason|Motivo|Motif|Причина|السبب|कारण|وجہ
response|观察到的反应|Observed response|Respuesta observada|Réponse observée|Наблюдаемый эффект|الاستجابة الملحوظة|देखी गई प्रतिक्रिया|مشاہدہ شدہ ردعمل
trend|跨次趋势 · 仅核对过且采样时间、单位明确的结果|Trends · reviewed, timed results with units only|Tendencias · solo resultados revisados con hora y unidad|Évolution · résultats vérifiés, datés et avec unité|Динамика · проверенные результаты со временем и единицами|الاتجاهات · نتائج مراجعة بوقت ووحدة فقط|रुझान · केवल जाँचे गए परिणाम, समय और इकाई सहित|رجحان · صرف تصدیق شدہ نتائج وقت اور اکائی کے ساتھ
follow|随访日期|Follow-up date|Fecha de seguimiento|Date de suivi|Дата контроля|تاريخ المتابعة|अनुवर्ती तिथि|فالو اَپ کی تاریخ
due|随访到期|Follow-up due|Seguimiento pendiente|Suivi à effectuer|Пора на контроль|حان موعد المتابعة|अनुवर्ती जाँच देय|فالو اَپ کا وقت
done|本次随访完成|Follow-up completed|Seguimiento realizado|Suivi effectué|Контроль завершён|تمت المتابعة|अनुवर्ती जाँच पूरी|فالو اَپ مکمل
discharge|出院摘要|Discharge summary|Resumen de alta|Résumé de sortie|Выписка|ملخص الخروج|डिस्चार्ज सारांश|ڈسچارج کا خلاصہ
referral|转诊摘要|Referral summary|Resumen de derivación|Résumé d’orientation|Направление|ملخص الإحالة|रेफ़रल सारांश|ریفرل کا خلاصہ
draft|工作草稿 · 不替代正式文书或医嘱|Working draft · not an official document or order|Borrador · no sustituye documentos ni órdenes oficiales|Brouillon · ne remplace ni document officiel ni prescription|Черновик · не заменяет документы и назначения|مسودة لا تحل محل الوثائق أو الأوامر الرسمية|मसौदा · आधिकारिक दस्तावेज़ या आदेश का विकल्प नहीं|مسودہ · سرکاری دستاویز یا حکم کا متبادل نہیں
destination|转往地点、目的与紧急程度|Destination, reason and urgency|Destino, motivo y urgencia|Destination, motif et urgence|Куда, зачем и насколько срочно|الوجهة والسبب والأولوية|गंतव्य, कारण और तात्कालिकता|منزل، وجہ اور فوری ضرورت
feedback|接收情况与后续反馈|Reception and follow-up feedback|Recepción y respuesta|Réception et retour|Приём и обратная связь|الاستلام والمتابعة|प्राप्ति और प्रतिक्रिया|وصولی اور جواب
received|已接收|Received|Recibido|Reçu|Принято|تم الاستلام|प्राप्त|موصول
clarify|需澄清|Clarification needed|Requiere aclaración|À clarifier|Нужно уточнить|يلزم توضيح|स्पष्टीकरण चाहिए|وضاحت درکار
waiting|待接收|Awaiting receipt|Pendiente de recepción|En attente de réception|Ожидается приём|بانتظار الاستلام|प्राप्ति लंबित|وصولی کا انتظار
receipt|交接回执（手工记录）|Handoff response (manual log)|Acuse de entrega (manual)|Retour de transmission (manuel)|Приём смены (вручную)|رد التسليم (يدوي)|हैंडओवर प्रतिक्रिया (मैनुअल)|حوالگی کا جواب (دستی)
by|接收人|Recipient|Destinatario|Destinataire|Получатель|المستلم|प्राप्तकर्ता|وصول کنندہ
send|加密交接包|Encrypted handoff|Entrega cifrada|Transmission chiffrée|Зашифрованная передача|تسليم مشفر|एन्क्रिप्टेड हैंडओवर|رمز شدہ حوالگی
pack|本次就诊加密包|Encrypted visit package|Paquete de visita cifrado|Dossier de visite chiffré|Зашифрованный пакет визита|حزمة زيارة مشفرة|एन्क्रिप्टेड मुलाकात पैकेज|معائنے کا رمز شدہ پیکیج
inbox|接收资料 · 独立只读|Received files · read-only|Recibidos · solo lectura|Dossiers reçus · lecture seule|Полученные данные · чтение|المستلم · للقراءة فقط|प्राप्त फ़ाइलें · केवल पढ़ें|موصولہ مواد · صرف مطالعہ
import|导入加密包|Import encrypted package|Importar paquete cifrado|Importer un dossier chiffré|Импорт пакета|استيراد حزمة مشفرة|एन्क्रिप्टेड पैकेज आयात करें|رمز شدہ پیکیج درآمد کریں
pw|独立传输密码（12–200 字符，请分开传递）|Separate transfer password (12–200 characters, send separately)|Clave de transferencia (12–200, envíela por separado)|Mot de passe distinct (12–200, envoi séparé)|Отдельный пароль передачи (12–200 знаков, передать отдельно)|كلمة مرور مستقلة (12–200 حرفًا، أرسلها منفصلة)|अलग पासवर्ड (12–200 अक्षर, अलग भेजें)|الگ پاس ورڈ (12–200 حروف، الگ بھیجیں)
scope|不含录音、私密备忘、复盘及未核对的病历草稿|Excludes audio, private memos, reflections and unreviewed note drafts|Sin audio, notas privadas, reflexiones ni borradores sin revisar|Sans audio, mémos privés, réflexions ni brouillons non vérifiés|Без аудио, личных заметок, разбора и непроверенных черновиков|دون صوت أو مذكرات خاصة أو مراجعات تعليمية أو مسودات غير مدققة|ऑडियो, निजी मेमो, आत्मसमीक्षा और बिना जाँचे मसौदे शामिल नहीं|آڈیو، نجی یادداشت، تعلیمی جائزہ اور غیر تصدیق شدہ مسودے شامل نہیں
error|请检查文件、密码及内容（上限 2 MiB）|Check file, password and content (2 MiB max)|Revise archivo, clave y contenido (máx. 2 MiB)|Vérifiez fichier, mot de passe et contenu (2 Mio max.)|Проверьте файл, пароль и данные (до 2 МиБ)|راجع الملف وكلمة المرور والمحتوى (2 MiB)|फ़ाइल, पासवर्ड और सामग्री जाँचें (2 MiB)|فائل، پاس ورڈ اور مواد جانچیں (2 MiB)
old|重复、过期或存在冲突|Duplicate, outdated or conflicting|Duplicado, antiguo o en conflicto|Doublon, périmé ou en conflit|Повтор, устарело или конфликт|مكرر أو قديم أو متعارض|डुप्लिकेट, पुराना या विरोधी|نقل، پرانا یا متضاد
library|病例库 · 导出 JSON|Case library · Export JSON|Casos · Exportar JSON|Casothèque · Export JSON|База случаев · JSON|مكتبة الحالات · JSON|केस संग्रह · JSON|کیس لائبریری · JSON
plain|明文，可能含身份信息。已核对范围及授权，导出后请安全保管。|Plain text may identify the patient. I checked scope and permission and will secure the file.|Texto identificable. Verifiqué alcance y permiso y protegeré el archivo.|Texte identifiable. J’ai vérifié le périmètre et les droits et protégerai le fichier.|Возможны личные данные. Проверил объём и разрешение, сохраню файл безопасно.|قد يكشف النص هوية المريض. تحققت من الإذن والنطاق وسأحمي الملف.|पहचान संभव है। दायरा व अनुमति जाँची है और फ़ाइल सुरक्षित रखूँगा।|شناخت ممکن ہے۔ دائرہ اور اجازت جانچ لی ہے اور فائل محفوظ رکھوں گا۔
team|病区交接|Ward handoffs|Relevos de unidad|Transmissions du service|Передача смены|تسليم القسم|वार्ड हैंडओवर|وارڈ حوالگی
storage|本次记录与录音（估算）|Visit text and audio (estimated)|Texto y audio de la visita (estimación)|Texte et audio de la visite (estimation)|Текст и аудио визита (оценка)|النص والصوت للزيارة (تقديري)|मुलाकात का पाठ और ऑडियो (अनुमान)|معائنے کا متن اور آڈیو (تخمینہ)`;
export const catalog=Object.fromEntries(strings.split('\n').map(line=>{const [k,...items]=line.split('|');return [k,items]}));
export const careText=(key,lang)=>catalog[key]?.[['zh','en','es','fr','ru','ar','hi','ur'].indexOf(lang)]||catalog[key]?.[1]||key;
