-- Large synthetic dataset for load testing (feature/performance). NOT real data.
--
-- Adds 20,000 villages with ids from 100001, and for each: 3 alternative names, 8 population records,
-- 3 historical events and 1 landmark (about 320,000 rows). Names are built from fixed syllables, so
-- search terms such as "بيت", "دير", "kafr" match many villages, like real Palestinian place names do.
--
-- Run against the dev database only:
--   docker compose exec -T db sh -c 'mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < perf/seed/seed-large.sql
-- Remove it again with perf/seed/cleanup-large.sql. Every row hangs off a village with id > 100000,
-- and the foreign keys cascade.

SET SESSION cte_max_recursion_depth = 1000000;
SET @villages = 20000;

-- Villages ------------------------------------------------------------------------------------------
INSERT INTO village (id, current_name, english_name, arabic_description, eng_description,
                     latitude, longitude, governorate_id, administrative_area, record_status)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < @villages)
SELECT 100000 + n,
       CONCAT(ELT(1 + n % 8, 'بيت', 'دير', 'كفر', 'عين', 'خربة', 'تل', 'برقة', 'جبع'), ' ',
              ELT(1 + (n DIV 8) % 25, 'الزيتون', 'ساحور', 'عنان', 'لحم', 'نبالا', 'ياسين', 'قاسم',
                  'سوسية', 'الروس', 'جمال', 'طوبا', 'الصفا', 'دقو', 'نوبا', 'عور', 'سيرا', 'رافات',
                  'نقوبا', 'إكسا', 'عجول', 'مالك', 'حجلة', 'الديك', 'لقيا', 'فجار'),
              ' ', n),
       CONCAT(ELT(1 + n % 8, 'Beit', 'Deir', 'Kafr', 'Ein', 'Khirbet', 'Tell', 'Burqa', 'Jaba'), ' ',
              ELT(1 + (n DIV 8) % 25, 'al-Zaytun', 'Sahur', 'Anan', 'Lahm', 'Nabala', 'Yasin', 'Qasim',
                  'Susiya', 'al-Russ', 'Jamal', 'Tuba', 'al-Safa', 'Duqqu', 'Nuba', 'Ur', 'Sira', 'Rafat',
                  'Naquba', 'Iksa', 'Ajjul', 'Malik', 'Hajla', 'al-Dik', 'Luqya', 'Fajjar'),
              ' ', n),
       'وصف تجريبي لاختبار الأداء.',
       'Synthetic description for load testing.',
       31.3 + (n % 1000) / 1000 * 1.2,
       34.9 + (n DIV 1000 % 100) / 100 * 0.6,
       1 + n % 17,
       CONCAT('Area ', 1 + n % 40),
       'perf-seed'
  FROM seq;

-- Alternative names: historical, Arabic variant with diacritics, English variant ----------------------
INSERT INTO village_name (village_id, ar_name, eng_name, name_type, is_preferred, source_id)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < @villages)
SELECT 100000 + n, CONCAT('خربة ', ELT(1 + n % 6, 'القصر', 'البرج', 'الطاحونة', 'المغارة', 'السوق', 'العين'), ' ', n),
       CONCAT('Khirbet ', ELT(1 + n % 6, 'al-Qasr', 'al-Burj', 'al-Tahuna', 'al-Mughara', 'al-Suq', 'al-Ein'), ' ', n),
       'historical', 0, 1 + n % 8
  FROM seq
UNION ALL
SELECT 100000 + n, CONCAT(ELT(1 + n % 8, 'بَيْت', 'دَيْر', 'كَفْر', 'عَيْن', 'خِرْبَة', 'تَلّ', 'بُرْقَة', 'جَبَع'), ' ', n),
       NULL, 'variant', 0, 1 + n % 8
  FROM seq
UNION ALL
SELECT 100000 + n, CONCAT('قرية ', n), CONCAT('Village ', n), 'current', 1, 1 + n % 8
  FROM seq;

-- Population: 8 census/estimate figures per village between 1922 and 2017 ---------------------------
INSERT INTO population_records (village_id, reference_year, population, type_of_figure, source_id)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < @villages),
     years (y, kind) AS (SELECT 1922, 'census' UNION ALL SELECT 1931, 'census' UNION ALL SELECT 1945, 'estimate'
                         UNION ALL SELECT 1961, 'census' UNION ALL SELECT 1967, 'census' UNION ALL SELECT 1997, 'census'
                         UNION ALL SELECT 2007, 'census' UNION ALL SELECT 2017, 'census')
SELECT 100000 + n, y, 200 + (n * 37 + y) % 9000, kind, 1 + n % 8
  FROM seq CROSS JOIN years;

-- Historical events: two dated, one undated ----------------------------------------------------------
INSERT INTO historical_events (village_id, title_ar, title_eng, description_ar, event_date, source_id)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < @villages)
SELECT 100000 + n, 'تأسيس المدرسة', 'School founded', 'حدث تجريبي.', DATE_ADD('1900-01-01', INTERVAL n % 40000 DAY), 1 + n % 8 FROM seq
UNION ALL
SELECT 100000 + n, 'بناء المسجد', 'Mosque built', 'حدث تجريبي.', DATE_ADD('1850-01-01', INTERVAL n % 30000 DAY), 1 + n % 8 FROM seq
UNION ALL
SELECT 100000 + n, 'استخدام الينابيع للري', 'Springs used for irrigation', 'حدث تجريبي.', NULL, NULL FROM seq;

-- Landmarks ----------------------------------------------------------------------------------------
INSERT INTO landmarks (village_id, name_ar, name_eng, type, description_ar, source_id)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < @villages)
SELECT 100000 + n, CONCAT('مقام ', n), CONCAT('Shrine ', n), 'religious_site', 'معلم تجريبي.', 1 + n % 8 FROM seq;

ANALYZE TABLE village, village_name, population_records, historical_events, landmarks;

SELECT (SELECT COUNT(*) FROM village) AS villages,
       (SELECT COUNT(*) FROM village_name) AS names,
       (SELECT COUNT(*) FROM population_records) AS population_records,
       (SELECT COUNT(*) FROM historical_events) AS events,
       (SELECT COUNT(*) FROM landmarks) AS landmarks;
