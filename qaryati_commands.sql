-- ============================================================
-- Qaryati - useful SQL commands (MySQL 8.0)
-- Run them one section at a time. Lines starting with -- are comments.
-- ============================================================
USE qaryati;
SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 1. QUICK CHECKS
-- ------------------------------------------------------------

-- 1.1 Row count of every table
SELECT 'agricultural_products' AS tbl, COUNT(*) AS n FROM agricultural_products
UNION ALL SELECT 'audit_logs', COUNT(*) FROM audit_logs
UNION ALL SELECT 'economic_activities', COUNT(*) FROM economic_activities
UNION ALL SELECT 'facilities', COUNT(*) FROM facilities
UNION ALL SELECT 'governorate', COUNT(*) FROM governorate
UNION ALL SELECT 'historical_events', COUNT(*) FROM historical_events
UNION ALL SELECT 'landmarks', COUNT(*) FROM landmarks
UNION ALL SELECT 'population_records', COUNT(*) FROM population_records
UNION ALL SELECT 'roles', COUNT(*) FROM roles
UNION ALL SELECT 'sources', COUNT(*) FROM sources
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'verification', COUNT(*) FROM verification
UNION ALL SELECT 'village', COUNT(*) FROM village
UNION ALL SELECT 'village_name', COUNT(*) FROM village_name
UNION ALL SELECT 'village_relations', COUNT(*) FROM village_relations;

-- 1.2 Villages with their governorate
SELECT v.id, v.current_name, v.english_name, g.name_eng AS governorate, v.record_status
FROM village v
LEFT JOIN governorate g ON g.id = v.governorate_id
ORDER BY g.name_eng, v.english_name;

-- ------------------------------------------------------------
-- 2. SEARCH
-- ------------------------------------------------------------

-- 2.1 Search by any name (current, English, or alternative / historical spelling)
SET @term = 'Battir';   -- try 'بتير' or 'Betar'
SELECT DISTINCT v.id, v.current_name, v.english_name
FROM village v
LEFT JOIN village_name n ON n.village_id = v.id
WHERE v.current_name LIKE CONCAT('%', @term, '%')
   OR v.english_name LIKE CONCAT('%', @term, '%')
   OR n.ar_name      LIKE CONCAT('%', @term, '%')
   OR n.eng_name     LIKE CONCAT('%', @term, '%');

-- 2.2 Only published villages featured on the home page
SELECT id, current_name, english_name, image
FROM village
WHERE record_status = 'published' AND feature_to_homepage = 'yes';

-- ------------------------------------------------------------
-- 3. FULL VILLAGE PROFILE
-- ------------------------------------------------------------

-- 3.1 Basic profile of one village
SET @vid = 3;
SELECT v.*, g.name AS governorate_ar, g.name_eng AS governorate_en
FROM village v
LEFT JOIN governorate g ON g.id = v.governorate_id
WHERE v.id = @vid;

-- 3.2 All names of one village
SELECT ar_name, eng_name, name_type, is_preferred, meaning
FROM village_name WHERE village_id = @vid
ORDER BY is_preferred DESC, name_type;

-- 3.3 Population history of one village
SELECT reference_year, population, type_of_figure, notes
FROM population_records WHERE village_id = @vid
ORDER BY reference_year;