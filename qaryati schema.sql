-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: qaryati
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `agricultural_products`
--

DROP TABLE IF EXISTS `agricultural_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `agricultural_products` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name_ar` varchar(150) NOT NULL,
  `description_ar` text,
  `name_eng` varchar(80) DEFAULT NULL,
  `description_eng` text,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `agricultural_products`
--

LOCK TABLES `agricultural_products` WRITE;
/*!40000 ALTER TABLE `agricultural_products` DISABLE KEYS */;
/*!40000 ALTER TABLE `agricultural_products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `users_id` int unsigned DEFAULT NULL,
  `entity_type` varchar(100) NOT NULL,
  `entity_id` int unsigned NOT NULL,
  `action` varchar(50) NOT NULL,
  `old_value` json DEFAULT NULL,
  `new_value` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_entity` (`entity_type`,`entity_id`),
  KEY `fk_audit_user` (`users_id`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`users_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `economic_activities`
--

DROP TABLE IF EXISTS `economic_activities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `economic_activities` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `village_id` int unsigned NOT NULL,
  `name_ar` text,
  `name_eng` text,
  `source_id` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ea_village` (`village_id`),
  KEY `fk_ea_source` (`source_id`),
  CONSTRAINT `fk_ea_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ea_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `economic_activities`
--

LOCK TABLES `economic_activities` WRITE;
/*!40000 ALTER TABLE `economic_activities` DISABLE KEYS */;
/*!40000 ALTER TABLE `economic_activities` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `facilities`
--

DROP TABLE IF EXISTS `facilities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `facilities` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `village_id` int unsigned NOT NULL,
  `name_ar` varchar(255) NOT NULL,
  `name_eng` varchar(255) DEFAULT NULL,
  `type` varchar(100) DEFAULT NULL,
  `count` varchar(100) DEFAULT NULL,
  `source_id` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_fa_village` (`village_id`),
  KEY `fk_fa_source` (`source_id`),
  CONSTRAINT `fk_fa_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_fa_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `facilities`
--

LOCK TABLES `facilities` WRITE;
/*!40000 ALTER TABLE `facilities` DISABLE KEYS */;
/*!40000 ALTER TABLE `facilities` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `governorate`
--

DROP TABLE IF EXISTS `governorate`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `governorate` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_eng` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `governorate`
--

LOCK TABLES `governorate` WRITE;
/*!40000 ALTER TABLE `governorate` DISABLE KEYS */;
INSERT INTO `governorate` VALUES (1,'جنين','Jenin','Northernmost governorate of the West Bank, known for its agriculture and the Marj Ibn Amer plain.'),(2,'طوباس','Tubas','Northeastern West Bank governorate in the Jordan Valley, mainly agricultural.'),(3,'طولكرم','Tulkarm','Northwestern West Bank governorate, known for farming and light industry.'),(4,'نابلس','Nablus','Largest governorate in the northern West Bank and a major commercial and cultural center, known for olive oil soap and kunafa.'),(5,'قلقيلية','Qalqilya','Western West Bank governorate, known for fertile land and agricultural production.'),(6,'سلفيت','Salfit','Central West Bank governorate, known for olive groves and olive oil production.'),(7,'رام الله والبيرة','Ramallah and Al-Bireh','Central West Bank governorate and the administrative and political center of the Palestinian Authority.'),(8,'أريحا والأغوار','Jericho and Al-Aghwar','Located in the Jordan Valley, one of the oldest continuously inhabited cities in the world and the lowest city on Earth.'),(9,'القدس','Jerusalem','Holy city of religious significance to Islam, Christianity, and Judaism, and the capital of the State of Palestine.'),(10,'بيت لحم','Bethlehem','Southern West Bank governorate, the birthplace of Jesus Christ and home to the Church of the Nativity.'),(11,'الخليل','Hebron','Largest governorate in the West Bank by population and area, known for glass, pottery, and grape production.'),(12,'شمال غزة','North Gaza','Northernmost governorate of the Gaza Strip, including Jabalia and Beit Hanoun.'),(13,'غزة','Gaza','Central governorate of the Gaza Strip, containing Gaza City, the largest city in the Strip.'),(14,'دير البلح','Deir al-Balah','Central Gaza Strip governorate, known for its palm groves.'),(15,'خان يونس','Khan Yunis','Southern Gaza Strip governorate with a historic Mamluk-era fortress.'),(16,'رفح','Rafah','Southernmost governorate of the Gaza Strip, bordering Egypt.'),(17,'جنين','jenin',NULL);
/*!40000 ALTER TABLE `governorate` ENABLE KEYS */;
UNLOCK TABLES;


DROP TABLE IF EXISTS `historical_events`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `historical_events` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `village_id` int unsigned NOT NULL,
  `title_ar` varchar(500) NOT NULL,
  `title_eng` varchar(500) DEFAULT NULL,
  `description_ar` text,
  `description_eng` text,
  `event_date` date DEFAULT NULL,
  `source_id` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_he_village` (`village_id`),
  KEY `fk_he_source` (`source_id`),
  CONSTRAINT `fk_he_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_he_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `historical_events`
--

LOCK TABLES `historical_events` WRITE;
/*!40000 ALTER TABLE `historical_events` DISABLE KEYS */;
/*!40000 ALTER TABLE `historical_events` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `landmarks`
--

DROP TABLE IF EXISTS `landmarks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `landmarks` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `village_id` int unsigned NOT NULL,
  `name_ar` varchar(255) NOT NULL,
  `name_eng` text,
  `type` varchar(100) DEFAULT NULL,
  `description_ar` text,
  `description_eng` text,
  `images` varchar(255) DEFAULT NULL,
  `source_id` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_lm_village` (`village_id`),
  KEY `fk_lm_source` (`source_id`),
  CONSTRAINT `fk_lm_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lm_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `landmarks`
--

LOCK TABLES `landmarks` WRITE;
/*!40000 ALTER TABLE `landmarks` DISABLE KEYS */;
/*!40000 ALTER TABLE `landmarks` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `population_records`
--

DROP TABLE IF EXISTS `population_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `population_records` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `village_id` int unsigned NOT NULL,
  `reference_year` smallint NOT NULL,
  `population` int unsigned NOT NULL,
  `notes` text,
  `type_of_figure` varchar(100) DEFAULT NULL,
  `source_id` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pop_village` (`village_id`),
  KEY `fk_pop_source` (`source_id`),
  CONSTRAINT `fk_pop_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_pop_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `population_records`
--

LOCK TABLES `population_records` WRITE;
/*!40000 ALTER TABLE `population_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `population_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `description` text,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_roles_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'administrator','Full access'),(2,'editor','Can add and edit data'),(3,'reviewer','Read only'),(4,'contributor','Read only');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sources`
--

DROP TABLE IF EXISTS `sources`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sources` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `title` varchar(500) NOT NULL,
  `author` varchar(255) DEFAULT NULL,
  `organization` varchar(255) DEFAULT NULL,
  `url` varchar(1000) DEFAULT NULL,
  `source_type` varchar(100) DEFAULT NULL,
  `publication_date` date DEFAULT NULL,
  `accessed_at` datetime DEFAULT NULL,
  `notes_ar` text,
  `notes_eng` text,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `related_villages` text,
  `reference` text,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sources`
--

LOCK TABLES `sources` WRITE;
/*!40000 ALTER TABLE `sources` DISABLE KEYS */;
/*!40000 ALTER TABLE `sources` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `users_id` int unsigned NOT NULL,
  `roles_id` int unsigned NOT NULL,
  PRIMARY KEY (`users_id`,`roles_id`),
  KEY `fk_user_roles_role` (`roles_id`),
  CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`roles_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`users_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_roles`
--

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `full_name` varchar(255) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `is_enabled` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `verification`
--

DROP TABLE IF EXISTS `verification`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `verification` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `entity_type` varchar(100) NOT NULL,
  `entity_id` int unsigned NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'pending',
  `notes` text,
  `verified_by` int unsigned DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ver_entity` (`entity_type`,`entity_id`),
  KEY `fk_ver_user` (`verified_by`),
  CONSTRAINT `fk_ver_user` FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `verification`
--

LOCK TABLES `verification` WRITE;
/*!40000 ALTER TABLE `verification` DISABLE KEYS */;
/*!40000 ALTER TABLE `verification` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `village`
--

DROP TABLE IF EXISTS `village`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `village` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `current_name` varchar(255) NOT NULL,
  `name_origin_ar` text,
  `name_origin_eng` text,
  `english_name` varchar(255) DEFAULT NULL,
  `eng_description` text,
  `arabic_description` text,
  `historical_overview_ar` text,
  `historical_overview_eng` text,
  `latitude` decimal(9,6) DEFAULT NULL,
  `longitude` decimal(9,6) DEFAULT NULL,
  `governorate_id` int unsigned DEFAULT NULL,
  `administrative_area` varchar(255) DEFAULT NULL,
  `elevation_meters` decimal(8,2) DEFAULT NULL,
  `land_area_dunums` decimal(10,3) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `record_status` varchar(100) DEFAULT NULL,
  `image` varchar(255) DEFAULT NULL,
  `alt_image` varchar(255) DEFAULT NULL,
  `light` varchar(255) DEFAULT NULL,
  `feature_to_homepage` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_village_governorate` (`governorate_id`),
  CONSTRAINT `fk_village_governorate` FOREIGN KEY (`governorate_id`) REFERENCES `governorate` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `village`
--

LOCK TABLES `village` WRITE;
/*!40000 ALTER TABLE `village` DISABLE KEYS */;
/*!40000 ALTER TABLE `village` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `village_agricultural_products`
--

DROP TABLE IF EXISTS `village_agricultural_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `village_agricultural_products` (
  `village_id` int unsigned NOT NULL,
  `product_id` int unsigned NOT NULL,
  `source_id` int unsigned DEFAULT NULL,
  PRIMARY KEY (`village_id`,`product_id`),
  KEY `fk_vap_product` (`product_id`),
  KEY `fk_vap_source` (`source_id`),
  CONSTRAINT `fk_vap_product` FOREIGN KEY (`product_id`) REFERENCES `agricultural_products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_vap_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_vap_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `village_agricultural_products`
--

LOCK TABLES `village_agricultural_products` WRITE;
/*!40000 ALTER TABLE `village_agricultural_products` DISABLE KEYS */;
/*!40000 ALTER TABLE `village_agricultural_products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `village_name`
--

DROP TABLE IF EXISTS `village_name`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `village_name` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `village_id` int unsigned NOT NULL,
  `ar_name` varchar(255) NOT NULL,
  `eng_name` varchar(255) DEFAULT NULL,
  `name_type` varchar(100) DEFAULT NULL,
  `is_preferred` tinyint(1) NOT NULL DEFAULT '0',
  `meaning` text,
  `source_id` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_vn_village` (`village_id`),
  KEY `fk_vn_source` (`source_id`),
  CONSTRAINT `fk_vn_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_vn_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `village_name`
--

LOCK TABLES `village_name` WRITE;
/*!40000 ALTER TABLE `village_name` DISABLE KEYS */;
/*!40000 ALTER TABLE `village_name` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `village_relations`
--

DROP TABLE IF EXISTS `village_relations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `village_relations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `village_id` int unsigned NOT NULL,
  `related_village_id` int unsigned NOT NULL,
  `distance_km` decimal(8,2) DEFAULT NULL,
  `description` text,
  `source_id` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_vr_village` (`village_id`),
  KEY `idx_vr_related` (`related_village_id`),
  KEY `fk_vr_source` (`source_id`),
  CONSTRAINT `fk_vr_related` FOREIGN KEY (`related_village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_vr_source` FOREIGN KEY (`source_id`) REFERENCES `sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_vr_village` FOREIGN KEY (`village_id`) REFERENCES `village` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `village_relations`
--

LOCK TABLES `village_relations` WRITE;
/*!40000 ALTER TABLE `village_relations` DISABLE KEYS */;
/*!40000 ALTER TABLE `village_relations` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-12 14:53:43
