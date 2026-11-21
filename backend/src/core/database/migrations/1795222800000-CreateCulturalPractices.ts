import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cultural characteristics of a village (course spec, section 4: traditional crafts, foods, agricultural
 * practices, customs). The team schema had no table for them.
 *
 * Same shape as the other content tables: the village owns its rows (ON DELETE CASCADE, but the API refuses
 * to delete a village that still has content), a cited source is kept as SET NULL, and the category is
 * checked by the database as well as by the API (CHECK constraints are enforced since MySQL 8.0.16).
 * Safe to run on a database that already has the table.
 */
export class CreateCulturalPractices1795222800000 implements MigrationInterface {
  name = 'CreateCulturalPractices1795222800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`cultural_practices\` (
        \`id\` int unsigned NOT NULL AUTO_INCREMENT,
        \`village_id\` int unsigned NOT NULL,
        \`category\` varchar(40) NOT NULL,
        \`name_ar\` varchar(255) NOT NULL,
        \`name_eng\` varchar(255) DEFAULT NULL,
        \`description_ar\` text,
        \`description_eng\` text,
        \`source_id\` int unsigned DEFAULT NULL,
        \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        KEY \`idx_cp_village\` (\`village_id\`),
        KEY \`fk_cp_source\` (\`source_id\`),
        CONSTRAINT \`fk_cp_village\` FOREIGN KEY (\`village_id\`) REFERENCES \`village\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_cp_source\` FOREIGN KEY (\`source_id\`) REFERENCES \`sources\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`chk_cp_category\` CHECK (\`category\` IN ('craft', 'food', 'agricultural-practice', 'custom', 'music-dance', 'dress', 'other'))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `cultural_practices`');
  }
}
