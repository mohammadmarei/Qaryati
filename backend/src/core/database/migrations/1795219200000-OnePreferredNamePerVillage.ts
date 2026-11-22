import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * "A village has only one preferred name", enforced by the database (ADR-0003). MySQL has no partial
 * indexes, so a functional unique index on IF(is_preferred, village_id, NULL) gives the same result:
 * preferred rows index their village id and must be unique; other rows index NULL, which repeats freely.
 *
 * A village with several preferred names (possible before this index) keeps the oldest one as preferred.
 * Safe to run on a database that already has the index.
 */
export class OnePreferredNamePerVillage1795219200000 implements MigrationInterface {
  name = 'OnePreferredNamePerVillage1795219200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (await this.hasIndex(queryRunner)) return;
    await queryRunner.query(`
      UPDATE village_name vn
        JOIN (SELECT village_id, MIN(id) AS keep_id FROM village_name WHERE is_preferred = 1
               GROUP BY village_id HAVING COUNT(*) > 1) d ON d.village_id = vn.village_id
         SET vn.is_preferred = 0
       WHERE vn.is_preferred = 1 AND vn.id <> d.keep_id`);
    await queryRunner.query(
      'CREATE UNIQUE INDEX `uq_vn_one_preferred` ON `village_name` ((IF(`is_preferred`, `village_id`, NULL)))',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await this.hasIndex(queryRunner)) await queryRunner.query('DROP INDEX `uq_vn_one_preferred` ON `village_name`');
  }

  private async hasIndex(queryRunner: QueryRunner): Promise<boolean> {
    const rows: unknown[] = await queryRunner.query(
      `SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'village_name' AND INDEX_NAME = 'uq_vn_one_preferred'`,
    );
    return rows.length > 0;
  }
}
