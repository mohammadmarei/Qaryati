import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Village name search (ADR-0003): a normalised `search_text` column on `village`, covered by a
 * FULLTEXT index with the `ngram` parser so partial Arabic words are found through the index
 * (`لفت` → `لفتا`), which `LIKE '%…%'` cannot do.
 *
 * The column holds the current, English and every alternative name of the village, normalised
 * (diacritics and tatweel removed, alef forms unified). The application fills it: rows that are
 * still NULL are filled when the app starts, and a village's row is refreshed when its names change.
 *
 * Stopwords are switched off while the index is built. With the ngram parser, MySQL drops every
 * 2-character token that contains a stopword, so English names like "Sinjil" ("in") would lose tokens.
 *
 * Safe on a database already created from the team schema: the column and the index are only added
 * if they do not exist yet.
 */
export class AddVillageSearchIndex1793232000000 implements MigrationInterface {
  name = 'AddVillageSearchIndex1793232000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await this.hasColumn(queryRunner))) {
      await queryRunner.query('ALTER TABLE `village` ADD COLUMN `search_text` TEXT NULL');
    }
    if (!(await this.hasIndex(queryRunner))) {
      await queryRunner.query('SET SESSION innodb_ft_enable_stopword = OFF');
      try {
        await queryRunner.query(
          'ALTER TABLE `village` ADD FULLTEXT INDEX `ft_village_search` (`search_text`) WITH PARSER ngram',
        );
      } finally {
        await queryRunner.query('SET SESSION innodb_ft_enable_stopword = ON');
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await this.hasIndex(queryRunner)) {
      await queryRunner.query('ALTER TABLE `village` DROP INDEX `ft_village_search`');
    }
    if (await this.hasColumn(queryRunner)) {
      await queryRunner.query('ALTER TABLE `village` DROP COLUMN `search_text`');
    }
  }

  private async hasColumn(queryRunner: QueryRunner): Promise<boolean> {
    const rows: unknown[] = await queryRunner.query(
      `SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'village' AND COLUMN_NAME = 'search_text'`,
    );
    return rows.length > 0;
  }

  private async hasIndex(queryRunner: QueryRunner): Promise<boolean> {
    const rows: unknown[] = await queryRunner.query(
      `SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'village' AND INDEX_NAME = 'ft_village_search'`,
    );
    return rows.length > 0;
  }
}
