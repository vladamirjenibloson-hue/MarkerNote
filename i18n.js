// UI translations. Marker data, timecodes and export format tokens stay unchanged.
window.MarkerNoteI18n = (() => {
  const pairs = [
    ['Hand tool','أداة اليد','Qalabka gacanta'], ['Zoom in','تكبير','Soo dhawayn'], ['Zoom out','تصغير','Fogee'], ['Fit image','ملاءمة الصورة','Waafaji sawirka'], ['Fit','ملاءمة','Waafaji'],
    ['Drag the corner to resize','اسحب الزاوية لتغيير الحجم','Jiid geeska si aad u cabbirto'],
    ['Drawing text','نص الرسم','Qoraalka sawirka'], ['Layer note','ملاحظة الطبقة','Qoraalka lakabka'],
    ['Line','خط','Xariiq'], ['Ellipse','شكل بيضاوي','Qaab ukun'], ['Highlighter','تمييز','Muujiye'], ['Text','نص','Qoraal'], ['Number','رقم','Lambar'],
    ['Move selected layer','تحريك الطبقة المحددة','Dhaqaaji lakabka la doortay'], ['Custom color','لون مخصص','Midab gaar ah'], ['Text / number','نص / رقم','Qoraal / lambar'],
    ['Annotation layers','طبقات الرسم','Lakabyada sawirka'], ['No editable layers yet.','لا توجد طبقات قابلة للتعديل بعد.','Weli ma jiraan lakabyo la tafatiri karo.'],
    ['Earlier drawings are flattened into the frame and cannot be edited separately.','الرسومات السابقة مدمجة في الإطار ولا يمكن تعديلها بشكل منفصل.','Sawirradii hore waxay ku dhex jiraan fareemka si gaar ahna looma tafatiri karo.'],
    ['Resize annotation panels','تغيير عرض لوحتي الرسم','Beddel ballaca qaybaha sawirka'], ['Drag to resize the annotation panels','اسحب لتغيير عرض لوحتي الرسم','Jiid si aad u beddesho ballaca qaybaha sawirka'],
    ['Drawing colors','ألوان الرسم','Midabada sawirka'], ['Basic colors','الألوان الأساسية','Midabada aasaasiga ah'], ['Color shades','درجات الألوان','Hooska midabada'], ['Hex color','لون سداسي','Midab hex'], ['Apply','تطبيق','Hir geli'], ['Enter a hex color like #ff3535','أدخل لوناً سداسياً مثل #ff3535','Geli midab hex sida #ff3535'],
    ['Layer color','لون الطبقة','Midabka lakabka'], ['Apply changes','تطبيق التغييرات','Hir geli isbeddellada'], ['Delete layer','حذف الطبقة','Tirtir lakabka'],
    ['Enter a text label first','أدخل النص أولاً','Marka hore geli qoraal'],
    ['Frame annotation','الرسم على الإطار','Sawirka fareemka'],
    ['Add annotated marker','إضافة علامة مرسومة','Ku dar calaamad sawir leh'],
    ['Edit annotated marker','تعديل العلامة المرسومة','Wax ka beddel calaamadda sawirka leh'],
    ['✎ Annotate (A)','✎ رسم ملاحظة (A)','✎ Sawir qoraal (A)'],
    ['Add annotated marker (A)','إضافة علامة مرسومة (A)','Ku dar calaamad sawir leh (A)'],
    ['Drawing tool','أداة الرسم','Qalabka sawirka'], ['Arrow','سهم','Fallaar'], ['Box','مربع','Sanduuq'], ['Pen','قلم','Qalin'],
    ['Color','اللون','Midab'], ['Undo drawing','تراجع عن الرسم','Ka noqo sawirka'],
    ['Frame annotation canvas','لوحة الرسم على الإطار','Goobta sawirka fareemka'],
    ['Draw on the captured frame. The snapshot belongs to this point marker.','ارسم على الإطار الملتقط. الصورة مرتبطة بهذه العلامة.','Ku sawir fareemka la qabtay. Sawirku wuxuu la socdaa calaamaddan.'],
    ['Premiere review package (.zip)','حزمة مراجعة Premiere (.zip)','Xirmada dib u eegista Premiere (.zip)'],
    ['Wait for the video frame to load','انتظر تحميل إطار الفيديو','Sug fareemka muuqaalka'],
    ['Could not capture this video frame','تعذر التقاط إطار الفيديو','Lama qaban karo fareemkan'],
    ['Wait for the annotation image to load','انتظر تحميل صورة الملاحظة','Sug sawirka qoraalka'],
    ['Could not save the annotation image','تعذر حفظ صورة الملاحظة','Lama kaydin karo sawirka'],
    ['Review package exported','تم تصدير حزمة المراجعة','Xirmada dib u eegista waa la dhoofiyey'],
    ['Set start (B)','تحديد البداية (B)','Deji bilowga (B)'],
    ['Set end (N)','تحديد النهاية (N)','Deji dhammaadka (N)'],
    ['Set range start (B)','تحديد بداية النطاق (B)','Deji bilowga xadka (B)'],
    ['Set range end and add a note (N)','تحديد نهاية النطاق وإضافة ملاحظة (N)','Deji dhammaadka xadka oo ku dar qoraal (N)'],
    ['Clear range start','مسح بداية النطاق','Tirtir bilowga xadka'],
    ['No range start set','لم تُحدد بداية النطاق','Bilowga xadka lama dejin'],
    ['Range start:','بداية النطاق:','Bilowga xadka:'],
    ['Set a range start first','حدد بداية النطاق أولاً','Marka hore deji bilowga xadka'],
    ['Range end must be at least one frame after the start','يجب أن تكون نهاية النطاق بعد البداية بإطار واحد على الأقل','Dhammaadka xadku waa inuu bilowga ka dambeeyaa ugu yaraan hal fareem'],
    ['Enter valid timecodes within the video; range end must be after start','أدخل رموزاً زمنية صحيحة ضمن الفيديو؛ يجب أن تكون النهاية بعد البداية','Geli waqtiyo sax ah oo muuqaalka ku jira; dhammaadku waa inuu bilowga ka dambeeyaa'],
    ['Start timecode','الرمز الزمني للبداية','Waqtiga bilowga'],
    ['End timecode (optional)','الرمز الزمني للنهاية (اختياري)','Waqtiga dhammaadka (ikhtiyaari)'],
    ['Point marker','علامة نقطة','Calaamad hal dhibic'],
    ['No markers yet. Press M while watching to add a note.','لا توجد علامات بعد. اضغط M أثناء المشاهدة لإضافة ملاحظة.','Weli calaamad ma jirto. Riix M markaad daawanayso si aad qoraal u darto.'],
    ['No saved projects yet. Open a video to create one.','لا توجد مشاريع محفوظة بعد. افتح فيديو لإنشاء مشروع.','Weli mashruuc la kaydiyey ma jiro. Fur muuqaal si aad u abuurto.'],
    ['Frame','إطار','Fareem'],
    ['Playing','جارٍ التشغيل','Waa socda'], ['Paused','متوقف مؤقتاً','Waa hakad'], ['Video ended','انتهى الفيديو','Muuqaalku wuu dhammaaday'],
    ['Volume muted','الصوت مكتوم','Codku waa aamusan yahay'],
    ['Could not write the project folder:','تعذر كتابة مجلد المشروع:','Lama qori karo galka mashruuca:'],
    ['Could not delete the project:','تعذر حذف المشروع:','Lama tirtiri karo mashruuca:'],
    ['Delete this project and its markers? The video file is not affected.','حذف هذا المشروع وعلاماته؟ لن يتأثر ملف الفيديو.','Ma tirtiraysaa mashruucan iyo calaamadihiisa? Faylka muuqaalka waxba ma gaadhayaan.'],
    ['Delete all markers for this video?','حذف كل علامات هذا الفيديو؟','Ma tirtiraysaa dhammaan calaamadaha muuqaalkan?'],
    ['Replace the current markers with the imported markers?','استبدال العلامات الحالية بالعلامات المستوردة؟','Ma ku beddelaysaa calaamadaha hadda jira kuwa la soo geliyey?'],
    ['Browser storage is full or unavailable — export a JSON backup','تخزين المتصفح ممتلئ أو غير متاح — صدّر نسخة JSON احتياطية','Kaydka biraawsarka waa buuxaa ama lama heli karo — dhoofi kayd JSON'],
    ['Use timecode, H:MM:SS, M:SS or seconds','استخدم رمزاً زمنياً أو H:MM:SS أو M:SS أو الثواني','Isticmaal waqtiga H:MM:SS, M:SS ama ilbiriqsiyo'],
    ['Fullscreen is not available here','ملء الشاشة غير متاح هنا','Shaashad buuxda halkan lagama heli karo'], ['Fullscreen is not available in this browser','ملء الشاشة غير متاح في هذا المتصفح','Shaashad buuxda lagama heli karo biraawsarkan'],
    ['No markers to export yet','لا توجد علامات لتصديرها','Weli calaamado la dhoofiyo ma jiraan'], ['No markers to copy yet','لا توجد علامات لنسخها','Weli calaamado la koobbiyeeyo ma jiraan'],
    ['Premiere marker CSV exported','تم تصدير ملف علامات Premiere CSV','Premiere marker CSV waa la dhoofiyey'], ['Markerbox paste file exported','تم تصدير ملف لصق Markerbox','Faylka dhejinta Markerbox waa la dhoofiyey'], ['JSON backup exported','تم تصدير نسخة JSON الاحتياطية','Kaydka JSON waa la dhoofiyey'],
    ['Copied! Paste into Markerbox’s text area in Premiere Pro','تم النسخ! الصق في حقل Markerbox داخل Premiere Pro','Waa la koobbiyey! Ku dheji qaybta qoraalka Markerbox ee Premiere Pro'], ['Copy failed — use Export instead','فشل النسخ — استخدم التصدير بدلاً من ذلك','Koobbiintu way fashilantay — adeegso Dhoofi'], ['Could not read that JSON file','تعذرت قراءة ملف JSON','Faylka JSON lama akhrin karo'],
    ['Open a video first — a project is created automatically','افتح فيديو أولاً — سيتم إنشاء مشروع تلقائياً','Marka hore fur muuqaal — mashruuc ayaa si toos ah loo abuuri doonaa'], ['Use a timecode like 01:00:00:00','استخدم رمزاً زمنياً مثل 01:00:00:00','Isticmaal waqti sida 01:00:00:00'], ['This browser cannot play that file/codec. Try an H.264 MP4 or WebM.','لا يمكن تشغيل هذا الملف أو الترميز. جرّب H.264 MP4 أو WebM.','Faylkan ama codec-kan lama ciyaari karo. Isku day H.264 MP4 ama WebM.'],
    ['Where project folders are saved','مكان حفظ مجلدات المشاريع','Meesha lagu kaydiyo galalka mashaariicda'], ['Save project now (Ctrl/Cmd+S)','حفظ المشروع الآن (Ctrl/Cmd+S)','Hadda kaydi mashruuca (Ctrl/Cmd+S)'], ['Choose where project folders are saved','اختيار مكان حفظ المشاريع','Dooro meesha mashaariicda lagu kaydiyo'], ['Open, rename or delete saved projects','فتح المشاريع المحفوظة أو إعادة تسميتها أو حذفها','Fur, magac beddel ama tirtir mashaariicda'],
    ['Play / pause (Space or K)','تشغيل / إيقاف مؤقت (Space أو K)','Daar / jooji (Space ama K)'], ['Back (J)','رجوع (J)','Dib (J)'], ['Forward (L)','تقدم (L)','Hore (L)'], ['Previous frame (,)','الإطار السابق (,)','Fareemkii hore (,)'], ['Next frame (.)','الإطار التالي (.)','Fareemka xiga (.)'], ['Slower ([)','أبطأ ([)','Gaabi ([)'], ['Faster (])','أسرع (])','Dedeji (])'], ['Playback speed','سرعة التشغيل','Xawaaraha daawashada'], ['Pause and add a note at this frame (M)','إيقاف مؤقت وإضافة ملاحظة عند هذا الإطار (M)','Jooji oo qoraal ku dar fareemkan (M)'], ['Mute','كتم الصوت','Aamus'], ['Volume','مستوى الصوت','Codka'], ['Seek','انتقال','Bood'], ['Delete all markers','حذف جميع العلامات','Tirtir dhammaan calaamadaha'], ['Copy tab-separated markers in the order Markerbox expects','نسخ العلامات بالتنسيق المطلوب في Markerbox','Koobbi calaamadaha qaabka Markerbox'], ['Restore a JSON backup','استعادة نسخة JSON احتياطية','Soo celi kayd JSON'],
    ['video notes → Premiere markers','ملاحظات الفيديو ← علامات Premiere','Qoraallada muuqaalka → calaamadaha Premiere'],
    ['Dark','داكن','Madow'], ['Light','فاتح','Iftiin'], ['Theme','المظهر','Muuqaalka'], ['Language','اللغة','Luqadda'],
    ['Save','حفظ','Kaydi'], ['Saved','تم الحفظ','Waa la kaydiyey'], ['Saving…','جارٍ الحفظ…','Waa la kaydinayaa…'],
    ['Choose folder','اختيار مجلد','Dooro gal'], ['Change folder','تغيير المجلد','Beddel galka'], ['Reconnect folder','إعادة ربط المجلد','Dib u xidh galka'],
    ['Projects','المشاريع','Mashaariicda'], ['Open video','فتح فيديو','Fur muuqaal'], ['Open','فتح','Fur'], ['Relink','إعادة الربط','Dib u xidh'], ['Rename','إعادة تسمية','Magac beddel'], ['Delete','حذف','Tirtir'], ['Edit','تعديل','Wax ka beddel'],
    ['Open the saved video','فتح الفيديو المحفوظ','Fur muuqaalka kaydsan'],
    ['Video unavailable. Would you like to relink it now?','الفيديو غير متاح. هل تريد إعادة ربطه الآن؟','Muuqaalka lama heli karo. Ma rabtaa inaad hadda dib u xidhid?'],
    ['Could not open the video. Please choose it again.','تعذر فتح الفيديو. يرجى اختياره مرة أخرى.','Muuqaalka lama furi karo. Fadlan mar kale dooro.'],
    ['Close the dialog before opening a video.','أغلق النافذة قبل فتح فيديو.','Xir daaqadda ka hor intaadan furin muuqaal.'],
    ['Please drop one video file at a time.','يرجى إسقاط ملف فيديو واحد في كل مرة.','Fadlan hal fayl muuqaal ah mar soo jiid.'],
    ['Could not open the dropped video. Please use Open video.','تعذر فتح الفيديو المسقط. يرجى استخدام فتح فيديو.','Muuqaalka la soo jiiday lama furi karo. Adeegso Fur muuqaal.'],
    ['Use Open video to select a video in the desktop app.','استخدم فتح فيديو لاختيار فيديو في تطبيق سطح المكتب.','Adeegso Fur muuqaal si aad muuqaal ugu doorato barnaamijka.'],
    ['Open a video to start taking notes','افتح فيديو لبدء تدوين الملاحظات','Fur muuqaal si aad qoraallo u bilowdo'],
    ['Drop a file here, or click to browse.','أسقط ملفاً هنا أو انقر للتصفح.','Fayl halkan ku rid, ama guji si aad u doorato.'],
    ['Your video never leaves this computer.','الفيديو لا يغادر هذا الجهاز أبداً.','Muuqaalkaagu kama baxayo kombiyuutarkan.'],
    ['H.264 / H.265 MP4, WebM and MOV play best, depending on your browser.','تعمل ملفات MP4 بترميز H.264 / H.265 وWebM وMOV بشكل أفضل حسب المتصفح.','MP4 H.264 / H.265, WebM iyo MOV ayaa si fiican u shaqeeya, iyadoo ku xiran biraawsarka.'],
    ['▶ Play','▶ تشغيل','▶ Daar'], ['❚❚ Pause','❚❚ إيقاف مؤقت','❚❚ Jooji'], ['◀ frame','◀ إطار','◀ fareem'], ['frame ▶','إطار ▶','fareem ▶'], ['− speed','− السرعة','− xawaaraha'], ['+ speed','+ السرعة','+ xawaaraha'], ['● Add note (M)','● إضافة ملاحظة (M)','● Ku dar qoraal (M)'],
    ['Sequence frame rate (for timecode)','معدل إطارات التسلسل (للرمز الزمني)','Heerka fareemka taxanaha (waqtiga)'], ['Sequence start timecode','الرمز الزمني لبداية التسلسل','Waqtiga bilowga taxanaha'], ['Seek jump (J / L / arrows)','مقدار القفز (J / L / الأسهم)','Boodka waqtiga (J / L / fallaadhaha)'],
    ['Resume playback after saving a note','استئناف التشغيل بعد حفظ ملاحظة','Sii wad daawashada ka dib kaydinta qoraalka'], ['Resume playback after saving','استئناف التشغيل بعد الحفظ','Sii wad daawashada ka dib kaydinta'], ['Match the fps of your Premiere sequence.','طابق معدل إطارات تسلسل Premiere.','La jaanqaad fps-ka taxanaha Premiere.'],
    ['Add marker','إضافة علامة','Ku dar calaamad'], ['Edit marker','تعديل العلامة','Wax ka beddel calaamadda'], ['Title (optional)','العنوان (اختياري)','Cinwaan (ikhtiyaari)'], ['Note','ملاحظة','Qoraal'], ['Marker color','لون العلامة','Midabka calaamadda'], ['Marker type','نوع العلامة','Nooca calaamadda'], ['Green','أخضر','Cagaar'], ['Red','أحمر','Cas'], ['Purple','بنفسجي','Buluug-guduud'], ['Orange','برتقالي','Oranji'], ['Yellow','أصفر','Jaalle'], ['White','أبيض','Caddaan'], ['Blue','أزرق','Buluug'], ['Cyan','سماوي','Buluug khafiif'], ['Comment','تعليق','Faallo'], ['Chapter','فصل','Cutub'], ['Segmentation','تجزئة','Qaybin'], ['Web Link','رابط ويب','Xiriir web'],
    ['Enter saves · Shift+Enter new line · Esc cancels','Enter للحفظ · Shift+Enter لسطر جديد · Esc للإلغاء','Enter kaydi · Shift+Enter sadar cusub · Esc jooji'], ['Cancel','إلغاء','Jooji'], ['Save marker','حفظ العلامة','Kaydi calaamadda'],
    ['CSV → Markerbox paste','CSV ← لصق Markerbox','CSV → ku dheji Markerbox'], ['CSV → Markerbox paste…','CSV ← لصق Markerbox…','CSV → ku dheji Markerbox…'], ['Choose CSV file','اختيار ملف CSV','Dooro fayl CSV'], ['Convert','تحويل','Beddel'], ['CSV text (or paste it here)','نص CSV (أو الصقه هنا)','Qoraalka CSV (ama halkan ku dheji)'], ['Markerbox paste output','نص اللصق في Markerbox','Qoraalka lagu dhejinayo Markerbox'], ['Then paste into Markerbox\'s text area in Premiere Pro.','ثم الصق النص في Markerbox داخل Premiere Pro.','Kadib ku dheji qaybta qoraalka Markerbox ee Premiere Pro.'],
    ["Import a CSV exported by MarkerNote (Premiere CSV, TSV, comma CSV, UTF-8 or UTF-16) and convert it into the tab-separated order for Markerbox's Mac text area: time, end time, color, type, name, comment.",'استورد ملف CSV من MarkerNote لتحويله إلى نص مفصول بعلامات تبويب للصق في Markerbox على Mac: الوقت والمدة واللون والنوع والاسم والتعليق.','Soo geli CSV laga dhoofiyey MarkerNote si loogu beddelo qoraalka Markerbox ee Mac: waqti, muddo, midab, nooc, magac iyo faallo.'],
    ['Close','إغلاق','Xir'], ['Markers','العلامات','Calaamadaha'], ['+ Add','+ إضافة','+ Ku dar'], ['Clear','مسح','Tirtir dhammaan'], ['Export','تصدير','Dhoofi'], ['Copy for Markerbox','نسخ لـ Markerbox','U koobbi Markerbox'], ['Import JSON','استيراد JSON','Soo geli JSON'], ['JSON backup','نسخة JSON احتياطية','Kayd JSON'], ['Premiere CSV — for Markerbox re-import','Premiere CSV — لإعادة الاستيراد في Markerbox','Premiere CSV — dib ugu soo geli Markerbox'], ['import.csv — re-import, error-3 fix','import.csv — إعادة استيراد، حل الخطأ 3','import.csv — dib u soo gelin, xal khaladka 3'], ['Markerbox paste file (.tsv)','ملف لصق Markerbox (.tsv)','Faylka dhejinta Markerbox (.tsv)'],
    ['Fastest route:','الطريقة الأسرع:','Habka ugu dhaqsaha badan:'], [', then paste into Markerbox’s text area in Premiere Pro.','، ثم الصق في حقل Markerbox في Premiere Pro.',' kadibna ku dheji qaybta qoraalka Markerbox ee Premiere Pro.'],
    ['Browser storage only','التخزين في المتصفح فقط','Kaydka biraawsarka oo keliya'], ['Saving to output/','الحفظ في output/','Waxaa lagu kaydinayaa output/'], ['Saving to Documents/MarkerNote/output','الحفظ في Documents/MarkerNote/output','Waxaa lagu kaydinayaa Documents/MarkerNote/output'],
    ['No video linked','لا يوجد فيديو مرتبط','Muuqaal lama xidhin'], ['Project name:','اسم المشروع:','Magaca mashruuca:'], ['Open a video first','افتح فيديو أولاً','Marka hore fur muuqaal'], ['Wait for the video to load','انتظر حتى يتم تحميل الفيديو','Sug inta muuqaalku soo dhacayo'], ['Marker updated','تم تحديث العلامة','Calaamadda waa la cusboonaysiiyey'], ['Project saved','تم حفظ المشروع','Mashruuca waa la kaydiyey'],
    ['Short marker name','اسم مختصر للعلامة','Magac gaaban oo calaamadda ah'], ['What happens here? What needs fixing?','ماذا يحدث هنا؟ ما الذي يحتاج إلى إصلاح؟','Maxaa halkan ka dhacaya? Maxaa u baahan sixid?'], ['Converted rows will appear here','ستظهر الصفوف المحوّلة هنا','Safafka la beddelay ayaa halkan ka muuqanaya']
  ];
  const dictionary = Object.fromEntries(pairs.map(([en, ar, so]) => [en, { ar, so }]));
  const descriptions = {
    ar: 'لكل فيديو مشروع يحفظ العلامات والإعدادات. افتح المشروع لاستعادة الفيديو، أو اختر «إعادة الربط» إذا نُقل. لا تُنسخ ملفات الفيديو.',
    so: 'Muuqaal kasta wuxuu leeyahay mashruuc kaydiya calaamadaha iyo dejimaha. Fur mashruuca si aad muuqaalka u soo celiso, ama dooro Dib u xidh haddii la raray. Faylka muuqaalka lama koobbiyeeyo.'
  };
  const help = {
    ar: '<summary>اختصارات ومساعدة تصدير Markerbox</summary><h4>أثناء المشاهدة</h4><p>M لإضافة ملاحظة، A لرسم ملاحظة على إطار، B لتحديد البداية وN لتحديد النهاية وإضافة ملاحظة للنطاق، Space أو K للتشغيل والإيقاف، J وL للقفز، يحرّك السهمان الأيسر والأيمن إطاراً واحداً عند الإيقاف المؤقت، ويقفزان أثناء التشغيل (ثانية واحدة مع Shift). اضغط مطولاً للتكرار. السهمان لأعلى ولأسفل للصوت (5٪، أو 1٪ مع Shift). استخدم [ و] للسرعة والفاصلة والنقطة للتنقل إطاراً. F لملء الشاشة.</p><h4>المشاريع والتصدير</h4><p>تُحفظ العلامات والإعدادات تلقائياً. افتح المشاريع لاستعادة الفيديو أو إعادة ربطه. انقر العلامة للانتقال إليها وانقر مرتين لتعديلها.</p><p>اضبط معدل الإطارات والرمز الزمني لبداية التسلسل، ثم استخدم «نسخ لـ Markerbox» والصق في لوحة Markerbox داخل Premiere. يمكن أيضاً تصدير CSV أو نسخة JSON احتياطية. على Mac يُنصح بالنسخ واللصق إذا فشلت إعادة استيراد CSV؛ لإصلاح الخطأ 3 فعّل SETTINGS_MAC_ERROR3 في Markerbox واستخدم import.csv.</p>',
    so: '<summary>Furayaasha iyo caawinta dhoofinta Markerbox</summary><h4>Inta la daawanayo</h4><p>M ku dar qoraal, A sawir fareem, B deji bilowga N-na dhammaadka xadka oo qoraal ku dar, Space ama K daar/jooji, J iyo L bood, fallaadhaha bidix iyo midig waxay dhaqaajiyaan hal fareem marka la hakiyo, waxayna boodaan marka la ciyaarayo (Shift waa hal ilbiriqsi). Hay si aad u sii waddo. Fallaadhaha sare iyo hoose waxay beddelaan codka (5%, ama 1% marka Shift la hayo). [ iyo ] xawaaraha beddel, hakad iyo dhibicna hal fareem u gudub. F shaashad buuxda.</p><h4>Mashaariicda iyo dhoofinta</h4><p>Calaamadaha iyo dejimaha si toos ah ayaa loo kaydiyaa. Fur mashaariicda si aad muuqaalka u soo celiso ama dib ugu xidho. Guji calaamad si aad ugu booddo; laba jeer guji si aad u beddesho.</p><p>Deji fps-ka iyo waqtiga bilowga taxanaha, kadib dooro “U koobbi Markerbox” oo ku dheji Markerbox ee Premiere. Waxaad sidoo kale dhoofin kartaa CSV ama kayd JSON. Mac, isticmaal koobbi iyo dheji haddii CSV soo gelintiisu fashilanto; khaladka 3, daar SETTINGS_MAC_ERROR3 ee Markerbox oo isticmaal import.csv.</p>'
  };
  let language = 'en';
  const nodes = [], attrs = [];
  let helpElement, originalHelp, projectDescription, originalDescription;
  function t(key) { return dictionary[key]?.[language] || key; }
  function init() {
    helpElement = document.querySelector('aside details'); originalHelp = helpElement.innerHTML;
    projectDescription = document.querySelector('#projectsBackdrop .sub'); originalDescription = projectDescription.innerHTML;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement.closest('script, style, aside details, #projectsBackdrop .sub')) continue;
      const text = node.nodeValue.trim();
      if (dictionary[text] || /^\d+ seconds?$/.test(text)) nodes.push([node, node.nodeValue, text]);
    }
    for (const el of document.querySelectorAll('[title], [placeholder], [aria-label]')) for (const attr of ['title','placeholder','aria-label']) {
      const value = el.getAttribute(attr); if (value && dictionary[value]) attrs.push([el, attr, value]);
    }
  }
  function setLanguage(lang) {
    language = ['en', 'ar', 'so'].includes(lang) ? lang : 'en';
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    for (const [node, original, key] of nodes) {
      let translated = t(key);
      const seconds = /^(\d+) seconds?$/.exec(key);
      if (seconds && language !== 'en') translated = seconds[1] + (language === 'ar' ? ' ثانية' : ' ilbiriqsi');
      node.nodeValue = original.replace(key, translated);
    }
    for (const [el, attr, value] of attrs) el.setAttribute(attr, t(value));
    helpElement.innerHTML = language === 'en' ? originalHelp : help[language];
    projectDescription.innerHTML = language === 'en' ? originalDescription : descriptions[language];
  }
  return { init, setLanguage, t, getLanguage: () => language };
})();
