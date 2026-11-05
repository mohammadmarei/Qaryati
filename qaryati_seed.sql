SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

INSERT INTO `sources` (`id`, `title`, `author`, `organization`, `url`, `source_type`, `publication_date`, `accessed_at`, `notes_ar`, `notes_eng`, `related_villages`, `reference`) VALUES
  (1, 'Palestinian Population, Housing and Establishments Census 2017', 'PCBS', 'Palestinian Central Bureau of Statistics', 'https://www.pcbs.gov.ps', 'census', '2018-02-01', '2026-09-20 10:00:00', 'بيانات تجريبية: استبدل الأرقام ببيانات رسمية قبل النشر.', 'Demo entry: replace figures with official data before publishing.', 'Sinjil, Deir Istiya, Battir, Artas, Beita, Aqraba, Jifna, Bidya', 'PCBS Census 2017'),
  (2, 'Palestine: Land of Olives and Vines - Cultural Landscape of Southern Jerusalem, Battir', 'UNESCO World Heritage Centre', 'UNESCO', 'https://whc.unesco.org/en/list/1492', 'website', '2014-06-20', '2026-09-20 10:30:00', 'صفحة تسجيل بتير على قائمة التراث العالمي.', 'World Heritage listing page for Battir.', 'Battir', 'UNESCO WHC 1492'),
  (3, 'Village locality profiles', 'ARIJ research team', 'Applied Research Institute - Jerusalem', 'https://vprofile.arij.org', 'report', '2012-01-01', '2026-09-21 09:00:00', 'ملفات تعريفية للتجمعات السكانية (مثال تجريبي).', 'Locality profile series (demo reference).', 'Sinjil, Deir Istiya, Artas, Beita, Aqraba, Jifna, Bidya', 'ARIJ locality profiles'),
  (4, 'Historical Geography of Palestine, Transjordan and Southern Syria in the Late 16th Century', 'Wolf-Dieter Hutteroth; Kamal Abdulfattah', NULL, NULL, 'book', '1977-01-01', NULL, 'مرجع للسجلات الضريبية العثمانية.', 'Reference for Ottoman tax registers.', 'Battir, Beita, Aqraba, Jifna', 'Hutteroth and Abdulfattah 1977'),
  (5, 'Oral history interviews - village elders (demo)', 'Qaryati field team', 'Qaryati Project', NULL, 'interview', '2026-08-15', '2026-08-16 12:00:00', 'مقابلات شفوية مع كبار السن (بيانات تجريبية).', 'Oral history interviews with village elders (demo data).', 'Sinjil, Deir Istiya, Artas, Bidya', 'Qaryati interviews 2026'),
  (6, 'Municipality website - services directory (demo)', NULL, 'Local municipality', 'https://example.org/municipality', 'website', '2026-05-01', '2026-09-25 14:00:00', 'دليل الخدمات العامة (مثال تجريبي).', 'Public services directory (demo).', 'Beita, Aqraba, Jifna', 'Municipality services directory'),
  (7, 'Traditional agriculture in the West Bank highlands (demo)', 'Qaryati research team', 'Qaryati Project', NULL, 'article', '2026-06-10', '2026-09-26 11:00:00', 'مقال تجريبي عن الزراعة التقليدية.', 'Demo article on traditional agriculture.', 'Battir, Artas, Deir Istiya, Bidya', 'Qaryati agriculture note'),
  (8, 'Cultural heritage sites survey (demo)', 'Qaryati field team', 'Qaryati Project', NULL, 'survey', '2026-07-20', '2026-09-27 16:00:00', 'مسح تجريبي للمواقع التراثية.', 'Demo heritage sites survey.', 'Sinjil, Artas, Jifna, Beita', 'Qaryati heritage survey');

-- Demo accounts (local and test use only; change or remove them before any real deployment):
--   admin@qaryati.test        admin-demo-2026
--   editor@qaryati.test       editor-demo-2026
--   reviewer@qaryati.test     reviewer-demo-2026
--   contributor@qaryati.test  contributor-demo-2026
INSERT INTO `users` (`id`, `email`, `full_name`, `password_hash`, `is_enabled`) VALUES
  (1, 'admin@qaryati.test', 'Lina Haddad', '$2b$10$at3rJ.ijFJHp306xIfuosuAioHBEXV1SJNyP9Escr0euem.397V3W', 1),
  (2, 'editor@qaryati.test', 'Omar Khalil', '$2b$10$ou8ktsnXnHX4uW97X8AVQuUF8aRnA57i.NYRTfOdqOYZAzIB1zPL6', 1),
  (3, 'reviewer@qaryati.test', 'Sara Nasser', '$2b$10$6ebxWdNjZmFTAZx.mGCjNeeXMUy0A.SKhcLL6Izt1CwpHSO.ewRQm', 1),
  (4, 'contributor@qaryati.test', 'Yousef Amer', '$2b$10$qV7xlksAJ2BcZcQ7T6Xxqeac/EPVI/ETHDQkuHIK77UUxrKZeHOra', 1);
  
INSERT INTO `user_roles` (`users_id`, `roles_id`) VALUES
  (1, 1),
  (2, 2),
  (3, 3),
  (4, 4),
  (5, 4);

INSERT INTO `village` (`id`, `current_name`, `name_origin_ar`, `name_origin_eng`, `english_name`, `eng_description`, `arabic_description`, `historical_overview_ar`, `historical_overview_eng`, `latitude`, `longitude`, `governorate_id`, `administrative_area`, `elevation_meters`, `land_area_dunums`, `record_status`, `image`, `alt_image`, `light`, `feature_to_homepage`) VALUES
  (1, 'سنجل', 'يُقال إن الاسم مأخوذ من اسم القديس سان جيل في العصر الصليبي.', 'Commonly said to derive from Saint-Gilles during the Crusader period.', 'Sinjil', 'A town north of Ramallah surrounded by olive groves.', 'بلدة تقع شمال رام الله وتحيط بها بساتين الزيتون.', 'ارتبط اسم البلدة بالفترة الصليبية، وظلت عبر القرون مركزاً زراعياً في المنطقة.', 'The town''s name is linked to the Crusader period, and it remained an agricultural centre in the area over the centuries.', 32.0333, 35.2667, 7, 'Sinjil Municipality', 640, 15500, 'published', '/uploads/villages/sinjil.jpg', 'Landscape view of Sinjil', NULL, 'yes'),
  (2, 'دير استيا', 'كلمة دير تشير إلى دير قديم كان في المنطقة.', 'The word deir refers to an old monastery that once stood in the area.', 'Deir Istiya', 'A village in Salfit governorate known for olives and stone fruit.', 'قرية في محافظة سلفيت تشتهر بالزيتون واللوزيات.', 'ذُكرت القرية في المصادر التاريخية مرتبطة بدير قديم، واعتمد أهلها على الزراعة البعلية.', 'The village appears in historical sources in connection with an old monastery, and its people relied on rain-fed farming.', 32.1431, 35.1136, 6, 'Deir Istiya Municipality', 350, 19000, 'published', '/uploads/villages/deir-istiya.jpg', 'Landscape view of Deir Istiya', NULL, 'yes'),
  (3, 'بتير', 'يُرجّح أن الاسم مرتبط بموقع بيتار القديم.', 'The name is thought to be connected to the ancient site of Betar.', 'Battir', 'A village famous for its agricultural terraces, traditional irrigation system and Battiri eggplant.', 'قرية مشهورة بمدرجاتها الزراعية ونظام الري التقليدي وبالباذنجان البتيري.', 'تسجلت بتير على قائمة التراث العالمي عام 2014 بوصفها منظراً ثقافياً للزيتون والكروم.', 'Battir was inscribed on the World Heritage List in 2014 as a cultural landscape of olives and vines.', 31.7261, 35.1292, 10, 'Battir Village Council', 640, 7000, 'published', '/uploads/villages/battir.jpg', 'Landscape view of Battir', NULL, 'yes'),
  (4, 'أرطاس', 'يُقال إن الاسم مشتق من الكلمة اللاتينية hortus أي البستان.', 'Often said to derive from the Latin hortus, meaning garden.', 'Artas', 'A village near Bethlehem and Solomon''s Pools known for springs and gardens.', 'قرية قرب بيت لحم وبرك سليمان تشتهر بالينابيع والبساتين.', 'اعتمدت القرية تاريخياً على الينابيع في الزراعة، وأُنجز الدير المحلي عام 1901.', 'The village relied on its springs for farming, and the local convent was completed in 1901.', 31.6769, 35.1839, 10, 'Artas Village Council', 780, 6500, 'published', '/uploads/villages/artas.jpg', 'Landscape view of Artas', NULL, 'no'),
  (5, 'بيتا', NULL, NULL, 'Beita', 'A large town south of Nablus known for olive farming.', 'بلدة جنوب نابلس كبيرة المساحة ومعروفة بزراعة الزيتون.', 'ورد اسمها في السجلات العثمانية قرية زراعية، ونمت لاحقاً لتصبح بلدة كبيرة.', 'It appears in Ottoman records as a farming village and later grew into a large town.', 32.15, 35.29, 4, 'Beita Municipality', 590, 26000, 'published', '/uploads/villages/beita.jpg', 'Landscape view of Beita', NULL, 'no'),
  (6, 'عقربا', NULL, NULL, 'Aqraba', 'One of the largest towns in Nablus governorate by area, spread over wide farmland.', 'من أكبر بلدات محافظة نابلس مساحة وتمتد على أراضٍ زراعية واسعة.', 'ذُكرت البلدة في السجلات الضريبية العثمانية وعُرفت بزراعة الحبوب والزيتون.', 'The town is mentioned in Ottoman tax registers and was known for grain and olive farming.', 32.1319, 35.35, 4, 'Aqraba Municipality', 550, 80000, 'draft', '/uploads/villages/aqraba.jpg', 'Landscape view of Aqraba', NULL, 'no'),
  (7, 'جفنا', 'يُعتقد أن الاسم مرتبط بجوفنا القديمة (Gophna).', 'The name is believed to be linked to ancient Gophna.', 'Jifna', 'A village north of Ramallah with a heritage character and old stone buildings.', 'قرية شمال رام الله ذات طابع تراثي وأبنية حجرية قديمة.', 'عُرفت المنطقة منذ العصور القديمة، وما زالت تحتفظ بعدد من المباني التراثية.', 'The area has been known since antiquity and still keeps a number of heritage buildings.', 31.9636, 35.2167, 7, 'Jifna Village Council', 780, 3500, 'pending_review', '/uploads/villages/jifna.jpg', 'Landscape view of Jifna', NULL, 'no'),
  (8, 'بديا', NULL, NULL, 'Bidya', 'A town in Salfit governorate near the coastal plain, known for farming.', 'بلدة في محافظة سلفيت قرب السهل الساحلي تشتهر بالزراعة.', 'اعتمدت البلدة على الزراعة وتجارة المحاصيل مع المدن المجاورة.', 'The town depended on farming and crop trade with neighbouring cities.', 32.1167, 35.0833, 6, 'Bidya Municipality', 230, 35000, 'draft', '/uploads/villages/bidya.jpg', 'Landscape view of Bidya', NULL, 'no');

INSERT INTO `village_name` (`id`, `village_id`, `ar_name`, `eng_name`, `name_type`, `is_preferred`, `meaning`, `source_id`) VALUES
  (1, 1, 'سنجل', 'Sinjil', 'current', 1, 'الاسم المعتمد حالياً.', 3),
  (2, 1, 'سان جيل', 'Saint-Gilles', 'historical', 0, 'الاسم المرتبط بالفترة الصليبية.', 5),
  (3, 2, 'دير استيا', 'Deir Istiya', 'current', 1, 'الاسم المعتمد حالياً.', 3),
  (4, 2, 'دير استيّا', 'Deir Istiyya', 'alternative', 0, 'تهجئة بديلة شائعة.', NULL),
  (5, 3, 'بتير', 'Battir', 'current', 1, 'الاسم المعتمد حالياً.', 2),
  (6, 3, 'بيتار', 'Betar', 'historical', 0, 'الاسم القديم للموقع المجاور.', 4),
  (7, 4, 'أرطاس', 'Artas', 'current', 1, 'الاسم المعتمد حالياً.', 3),
  (8, 4, 'أرتاس', 'Urtas', 'alternative', 0, 'تهجئة بديلة.', NULL),
  (9, 5, 'بيتا', 'Beita', 'current', 1, 'الاسم المعتمد حالياً.', 3),
  (10, 6, 'عقربا', 'Aqraba', 'current', 1, 'الاسم المعتمد حالياً.', 3),
  (11, 6, 'عقربة', 'Aqrabah', 'alternative', 0, 'تهجئة بديلة.', NULL),
  (12, 7, 'جفنا', 'Jifna', 'current', 1, 'الاسم المعتمد حالياً.', 3),
  (13, 7, 'جوفنا', 'Gophna', 'historical', 0, 'الاسم القديم المرجح.', 8),
  (14, 8, 'بديا', 'Bidya', 'current', 1, 'الاسم المعتمد حالياً.', 3),
  (15, 8, 'بدّيا', 'Bidiya', 'alternative', 0, 'تهجئة بديلة.', NULL);

INSERT INTO `population_records` (`id`, `village_id`, `reference_year`, `population`, `notes`, `type_of_figure`, `source_id`) VALUES
  (1, 1, 1997, 4300, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (2, 1, 2007, 5250, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (3, 1, 2017, 6450, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (4, 2, 1997, 3300, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (5, 2, 2007, 4030, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (6, 2, 2017, 4950, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (7, 3, 1997, 3600, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (8, 3, 2007, 4390, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (9, 3, 2017, 5400, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (10, 4, 1997, 2700, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (11, 4, 2007, 3290, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (12, 4, 2017, 4050, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (13, 5, 1997, 8800, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (14, 5, 2007, 10740, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (15, 5, 2017, 13200, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (16, 6, 1997, 7500, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (17, 6, 2007, 9150, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (18, 6, 2017, 11250, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (19, 7, 1997, 1200, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (20, 7, 2007, 1460, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (21, 7, 2017, 1800, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (22, 8, 1997, 9000, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (23, 8, 2007, 10980, 'Demo figure for testing only - replace with official data.', 'census', 1),
  (24, 8, 2017, 13500, 'Demo figure for testing only - replace with official data.', 'census', 1);

INSERT INTO `economic_activities` (`id`, `village_id`, `name_ar`, `name_eng`, `source_id`) VALUES
  (1, 1, 'زراعة الزيتون وإنتاج الزيت', 'Olive farming and olive oil production', 3),
  (2, 1, 'الورش الحرفية الصغيرة', 'Small craft workshops', 5),
  (3, 2, 'زراعة الزيتون واللوزيات', 'Olive and almond growing', 7),
  (4, 2, 'معاصر الزيتون', 'Olive presses', 3),
  (5, 3, 'زراعة الباذنجان البتيري', 'Battiri eggplant farming', 7),
  (6, 3, 'السياحة البيئية والمشي', 'Eco-tourism and hiking', 2),
  (7, 4, 'الزراعة المروية من الينابيع', 'Spring-fed irrigated farming', 7),
  (8, 4, 'السياحة الثقافية', 'Cultural tourism', 8),
  (9, 5, 'زراعة الزيتون', 'Olive farming', 3),
  (10, 5, 'التجارة والخدمات المحلية', 'Local trade and services', 6),
  (11, 6, 'زراعة الحبوب والزيتون', 'Grain and olive farming', 3),
  (12, 6, 'تربية المواشي', 'Livestock rearing', 3),
  (13, 7, 'الحرف التراثية والمطاعم', 'Heritage crafts and restaurants', 8),
  (14, 7, 'الخدمات والتجارة', 'Services and trade', 6),
  (15, 8, 'زراعة الخضروات', 'Vegetable farming', 7),
  (16, 8, 'تجارة المحاصيل', 'Crop trading', 3);

INSERT INTO `facilities` (`id`, `village_id`, `name_ar`, `name_eng`, `type`, `count`, `source_id`) VALUES
  (1, 1, 'مدارس سنجل', 'Sinjil schools', 'school', '4', 3),
  (2, 1, 'مسجد سنجل الكبير', 'Sinjil main mosque', 'mosque', '3', 3),
  (3, 1, 'عيادة سنجل', 'Sinjil health clinic', 'clinic', '1', 3),
  (4, 2, 'مدارس دير استيا', 'Deir Istiya schools', 'school', '4', 3),
  (5, 2, 'مسجد دير استيا الكبير', 'Deir Istiya main mosque', 'mosque', '3', 3),
  (6, 2, 'عيادة دير استيا', 'Deir Istiya health clinic', 'clinic', '1', 3),
  (7, 3, 'مدارس بتير', 'Battir schools', 'school', '2', 3),
  (8, 3, 'مسجد بتير الكبير', 'Battir main mosque', 'mosque', '2', 3),
  (9, 3, 'عيادة بتير', 'Battir health clinic', 'clinic', '1', 3),
  (10, 4, 'مدارس أرطاس', 'Artas schools', 'school', '2', 3),
  (11, 4, 'مسجد أرطاس الكبير', 'Artas main mosque', 'mosque', '2', 3),
  (12, 4, 'عيادة أرطاس', 'Artas health clinic', 'clinic', '1', 3),
  (13, 5, 'مدارس بيتا', 'Beita schools', 'school', '4', 6),
  (14, 5, 'مسجد بيتا الكبير', 'Beita main mosque', 'mosque', '3', 6),
  (15, 5, 'عيادة بيتا', 'Beita health clinic', 'clinic', '1', 6),
  (16, 6, 'مدارس عقربا', 'Aqraba schools', 'school', '4', 6),
  (17, 6, 'مسجد عقربا الكبير', 'Aqraba main mosque', 'mosque', '3', 6),
  (18, 6, 'عيادة عقربا', 'Aqraba health clinic', 'clinic', '1', 6),
  (19, 7, 'مدارس جفنا', 'Jifna schools', 'school', '2', 6),
  (20, 7, 'مسجد جفنا الكبير', 'Jifna main mosque', 'mosque', '2', 6),
  (21, 7, 'عيادة جفنا', 'Jifna health clinic', 'clinic', '1', 6),
  (22, 8, 'مدارس بديا', 'Bidya schools', 'school', '4', 6),
  (23, 8, 'مسجد بديا الكبير', 'Bidya main mosque', 'mosque', '3', 6),
  (24, 8, 'عيادة بديا', 'Bidya health clinic', 'clinic', '1', 6);

INSERT INTO `landmarks` (`id`, `village_id`, `name_ar`, `name_eng`, `type`, `description_ar`, `description_eng`, `images`, `source_id`) VALUES
  (1, 3, 'المدرجات الزراعية والري التقليدي', 'Agricultural terraces and traditional irrigation', 'natural_heritage', 'مدرجات حجرية قديمة تُروى بنظام مياه تقليدي مشترك بين العائلات.', 'Ancient stone terraces watered by a traditional irrigation system shared among families.', '/uploads/landmarks/battir-terraces.jpg', 2),
  (2, 3, 'محطة قطار بتير', 'Battir railway station', 'historic_building', 'محطة على خط سكة الحديد القديم تعود إلى أواخر القرن التاسع عشر.', 'A station on the old railway line dating to the late 19th century.', '/uploads/landmarks/battir-station.jpg', 2),
  (3, 4, 'دير الحبيبة (الحديقة المغلقة)', 'Hortus Conclusus convent', 'religious_site', 'دير قرب القرية أُنجز عام 1901.', 'A convent near the village, completed in 1901.', '/uploads/landmarks/artas-convent.jpg', 8),
  (4, 4, 'برك سليمان', 'Solomon''s Pools', 'archaeological_site', 'ثلاث برك مائية قديمة قرب القرية.', 'Three ancient reservoirs near the village.', '/uploads/landmarks/solomons-pools.jpg', 8),
  (5, 1, 'المركز القديم لسنجل', 'Sinjil old centre', 'historic_building', 'أزقة وبيوت حجرية قديمة في قلب البلدة.', 'Old lanes and stone houses in the heart of the town.', '/uploads/landmarks/sinjil-old-centre.jpg', 8),
  (6, 2, 'خربة الدير', 'Khirbet al-Deir', 'archaeological_site', 'موقع أثري يضم بقايا مبانٍ قديمة (مثال تجريبي).', 'An archaeological site with remains of old buildings (demo example).', '/uploads/landmarks/deir-istiya-khirbet.jpg', 5),
  (7, 5, 'عين بيتا', 'Beita spring', 'natural_heritage', 'نبع مياه يستخدمه الأهالي منذ القدم (مثال تجريبي).', 'A water spring used by residents since early times (demo example).', '/uploads/landmarks/beita-spring.jpg', 8),
  (8, 7, 'كنيسة جفنا القديمة', 'Old church of Jifna', 'religious_site', 'كنيسة قديمة في وسط القرية (مثال تجريبي).', 'An old church in the village centre (demo example).', '/uploads/landmarks/jifna-church.jpg', 8);

INSERT INTO `historical_events` (`id`, `village_id`, `title_ar`, `title_eng`, `description_ar`, `description_eng`, `event_date`, `source_id`) VALUES
  (1, 3, 'إدراج بتير في قائمة التراث العالمي', 'Battir inscribed on the World Heritage List', 'سُجلت بتير ضمن موقع أرض الزيتون والكروم.', 'Battir was inscribed as part of the Land of Olives and Vines site.', '2014-06-20', 2),
  (2, 3, 'بناء محطة القطار', 'Railway station built', 'أُنشئت المحطة على الخط الحديدي القديم في أواخر القرن التاسع عشر.', 'The station was built on the old railway line in the late 19th century.', NULL, 2),
  (3, 4, 'اكتمال بناء الدير', 'Convent completed', 'اكتمل بناء الدير المحلي قرب القرية.', 'The local convent near the village was completed.', '1901-01-01', 8),
  (4, 4, 'استخدام الينابيع للري', 'Springs used for irrigation', 'اعتمد الأهالي على ينابيع المنطقة في ري البساتين لقرون.', 'Residents relied on the area''s springs to irrigate gardens for centuries.', NULL, 7),
  (5, 1, 'الفترة الصليبية', 'Crusader period', 'ارتبط اسم البلدة بفترة الحملات الصليبية.', 'The town''s name is linked to the Crusader period.', NULL, 5),
  (6, 1, 'التوسع العمراني الحديث', 'Modern urban growth', 'شهدت البلدة توسعاً سكانياً وعمرانياً ملحوظاً.', 'The town saw notable population and urban growth.', NULL, 3),
  (7, 2, 'ذكر القرية في المصادر', 'Village mentioned in sources', 'ذُكرت القرية في المصادر المتعلقة بالدير القديم.', 'The village is mentioned in sources about the old monastery.', NULL, 5),
  (8, 2, 'تطوير معاصر الزيتون', 'Olive press development', 'شهدت القرية تطور معاصر الزيتون الحديثة.', 'The village saw the development of modern olive presses.', NULL, 3),
  (9, 5, 'السجلات الضريبية العثمانية', 'Ottoman tax registers', 'ورد اسم القرية في السجلات الضريبية العثمانية.', 'The village appears in Ottoman tax registers.', NULL, 4),
  (10, 5, 'نمو البلدة', 'Growth into a large town', 'نمت القرية لتصبح بلدة كبيرة.', 'The village grew into a large town.', NULL, 3),
  (11, 6, 'السجلات الضريبية العثمانية', 'Ottoman tax registers', 'ورد اسم القرية في السجلات الضريبية العثمانية.', 'The village appears in Ottoman tax registers.', NULL, 4),
  (12, 6, 'توسع الأراضي الزراعية', 'Expansion of farmland', 'توسعت الأراضي الزراعية حول البلدة.', 'Farmland around the town expanded.', NULL, 3),
  (13, 7, 'الجذور القديمة للمنطقة', 'Ancient roots of the area', 'ارتبطت المنطقة بجوفنا القديمة.', 'The area is linked to ancient Gophna.', NULL, 8),
  (14, 7, 'حفظ المباني التراثية', 'Preservation of heritage buildings', 'جرى توثيق عدد من المباني التراثية في القرية.', 'A number of heritage buildings in the village were documented.', NULL, 8),
  (15, 8, 'تجارة المحاصيل التاريخية', 'Historic crop trade', 'ارتبطت البلدة بتجارة المحاصيل مع المدن المجاورة.', 'The town was tied to crop trade with neighbouring cities.', NULL, 5),
  (16, 8, 'توسع البلدة', 'Town expansion', 'شهدت البلدة توسعاً عمرانياً.', 'The town expanded.', NULL, 3);

INSERT INTO `agricultural_products` (`id`, `name_ar`, `description_ar`, `name_eng`, `description_eng`) VALUES
  (1, 'الزيتون', 'زيتون مزروع على نطاق واسع ويُستخدم لإنتاج الزيت.', 'Olives', 'Widely grown and used for olive oil.'),
  (2, 'العنب', 'يُزرع في المناطق الجبلية ويُؤكل طازجاً أو يُجفف.', 'Grapes', 'Grown in hilly areas and eaten fresh or dried.'),
  (3, 'اللوز', 'أشجار لوز تزهر في أواخر الشتاء.', 'Almonds', 'Almond trees that bloom in late winter.'),
  (4, 'التين', 'يُزرع في البساتين وعلى المدرجات.', 'Figs', 'Grown in orchards and on terraces.'),
  (5, 'الباذنجان', 'محصول صيفي معروف في بعض القرى.', 'Eggplant', 'A summer crop well known in some villages.'),
  (6, 'القمح', 'محصول حبوب بعلي.', 'Wheat', 'A rain-fed grain crop.'),
  (7, 'الخضروات', 'خضروات موسمية مروية.', 'Seasonal vegetables', 'Seasonal irrigated vegetables.'),
  (8, 'الزعتر', 'نبات عطري يُجمع من البراري ويُزرع أيضاً.', 'Thyme', 'An aromatic herb gathered wild and also cultivated.');

INSERT INTO `village_agricultural_products` (`village_id`, `product_id`, `source_id`) VALUES
  (1, 1, 3),
  (1, 4, 5),
  (2, 1, 7),
  (2, 3, 7),
  (2, 4, 7),
  (3, 1, 7),
  (3, 2, 7),
  (3, 5, 7),
  (3, 4, 7),
  (4, 2, 7),
  (4, 4, 7),
  (4, 7, 7),
  (5, 1, 3),
  (5, 6, 3),
  (6, 1, 3),
  (6, 6, 3),
  (7, 1, 3),
  (7, 2, 3),
  (8, 7, 3),
  (8, 1, 3),
  (8, 8, 7);

INSERT INTO `village_relations` (`id`, `village_id`, `related_village_id`, `distance_km`, `description`, `source_id`) VALUES
  (1, 3, 4, 7.53, 'Straight-line distance (calculated from approximate coordinates). Neighbouring villages south-west of Bethlehem.', 3),
  (2, 1, 7, 9.07, 'Straight-line distance (calculated from approximate coordinates). Neighbouring villages north of Ramallah.', 3),
  (3, 2, 8, 4.09, 'Straight-line distance (calculated from approximate coordinates). Neighbouring villages in Salfit governorate.', 3),
  (4, 5, 6, 6.0, 'Straight-line distance (calculated from approximate coordinates). Neighbouring towns near Nablus.', 3),
  (5, 1, 5, 13.16, 'Straight-line distance (calculated from approximate coordinates). Towns on the road between Ramallah and Nablus.', 3),
  (6, 2, 1, 18.9, 'Straight-line distance (calculated from approximate coordinates). Villages in the central West Bank.', 3),
  (7, 7, 5, 21.85, 'Straight-line distance (calculated from approximate coordinates). Villages in the central-northern West Bank.', 3),
  (8, 4, 3, 7.53, 'Straight-line distance (calculated from approximate coordinates). Villages sharing similar spring and terrace landscapes.', 3);

INSERT INTO `verification` (`id`, `entity_type`, `entity_id`, `status`, `notes`, `verified_by`, `verified_at`) VALUES
  (1, 'village', 3, 'verified', 'Checked against UNESCO listing.', 3, '2026-09-28 10:00:00'),
  (2, 'village', 1, 'verified', 'Names and coordinates reviewed.', 3, '2026-09-28 10:20:00'),
  (3, 'village', 2, 'verified', 'Reviewed by the team.', 3, '2026-09-29 09:00:00'),
  (4, 'village', 4, 'verified', 'Reviewed by the team.', 3, '2026-09-29 09:30:00'),
  (5, 'village', 5, 'verified', 'Reviewed by the team.', 3, '2026-09-30 11:00:00'),
  (6, 'village', 7, 'pending', 'Waiting for reviewer.', NULL, NULL),
  (7, 'village', 6, 'rejected', 'Missing sources for population figures.', 3, '2026-10-01 12:00:00'),
  (8, 'landmark', 3, 'verified', 'Convent details confirmed.', 3, '2026-10-02 13:00:00'),
  (9, 'historical-event', 1, 'verified', 'Date matches the UNESCO page.', 3, '2026-10-02 13:15:00'),
  (10, 'population-record', 1, 'pending', 'Needs an official figure.', NULL, NULL);

INSERT INTO `audit_logs` (`id`, `users_id`, `entity_type`, `entity_id`, `action`, `old_value`, `new_value`) VALUES
  (1, 1, 'village', 1, 'create', NULL, '{"current_name": "سنجل", "record_status": "draft"}'),
  (2, 2, 'village', 3, 'create', NULL, '{"current_name": "بتير", "record_status": "draft"}'),
  (3, 2, 'village', 3, 'update', '{"record_status": "draft"}', '{"record_status": "published"}'),
  (4, 1, 'village', 1, 'update', '{"record_status": "draft"}', '{"record_status": "published"}'),
  (5, 2, 'landmark', 3, 'create', NULL, '{"name_eng": "Hortus Conclusus convent"}'),
  (6, 3, 'village', 3, 'verify', '{"status": "pending"}', '{"status": "verified"}'),
  (7, 1, 'user', 4, 'create', NULL, '{"email": "contributor@qaryati.test"}'),
  (8, 1, 'village', 6, 'update', '{"record_status": "published"}', '{"record_status": "draft"}');

-- Every seeded record without a review entry gets one as `pending`, so reviewers can verify or reject
-- it through the API like any other record (entity types are the resource names of the permission policy).
INSERT INTO `verification` (`entity_type`, `entity_id`, `status`, `notes`)
SELECT t.entity_type, t.entity_id, 'pending', 'Loaded from the seed; not reviewed yet.'
  FROM (
    SELECT 'source' AS entity_type, id AS entity_id FROM `sources`
    UNION ALL SELECT 'village', id FROM `village`
    UNION ALL SELECT 'population-record', id FROM `population_records`
    UNION ALL SELECT 'historical-event', id FROM `historical_events`
    UNION ALL SELECT 'landmark', id FROM `landmarks`
    UNION ALL SELECT 'economic-activity', id FROM `economic_activities`
    UNION ALL SELECT 'facility', id FROM `facilities`
    UNION ALL SELECT 'agricultural-product', id FROM `agricultural_products`
    UNION ALL SELECT 'village-relation', id FROM `village_relations`
  ) t
 WHERE NOT EXISTS (SELECT 1 FROM `verification` v WHERE v.entity_type = t.entity_type AND v.entity_id = t.entity_id);

COMMIT;
SET FOREIGN_KEY_CHECKS = 1;
