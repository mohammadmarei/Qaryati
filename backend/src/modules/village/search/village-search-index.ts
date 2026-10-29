import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { sqlNormalizeForSearch } from './search-normalization';

/** All names of a village in one normalised text: current, English, and every row of `village_name`. */
const SEARCH_TEXT = sqlNormalizeForSearch(
  "CONCAT_WS(' ', v.current_name, v.english_name, n.names)",
);

/**
 * Keeps `village.search_text` (the column behind the FULLTEXT search index) in step with the names.
 *
 * - On startup, every village whose `search_text` is still NULL is filled, so villages added by the seed
 *   script or by hand in SQL become searchable without a manual step.
 * - `refresh(villageId)` rebuilds one village; whoever writes village names calls it after the change
 *   is saved.
 *
 * One UPDATE ... JOIN over a grouped subquery fills any number of villages in a single statement (raw SQL,
 * ADR-0003); the normalisation is the same character map the search term uses.
 */
@Injectable()
export class VillageSearchIndex implements OnApplicationBootstrap {
  private readonly logger = new Logger(VillageSearchIndex.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    const filled = await this.rebuild('v.search_text IS NULL', []);
    if (filled > 0) this.logger.log({ msg: 'Village search text filled', villages: filled });
  }

  /** Rebuilds the search text of one village. */
  async refresh(villageId: number): Promise<void> {
    await this.rebuild('v.id = ?', [villageId]);
  }

  /** Rebuilds every village, e.g. after the normalisation rules change. Returns the number of rows changed. */
  rebuildAll(): Promise<number> {
    return this.rebuild('1 = 1', []);
  }

  private async rebuild(where: string, params: unknown[]): Promise<number> {
    const runner = this.dataSource.createQueryRunner();
    try {
      // GROUP_CONCAT stops at 1 KB by default; a village with many names needs more.
      await runner.query('SET SESSION group_concat_max_len = 65535');
      const result: { affectedRows?: number } = await runner.query(
        `UPDATE village v
           LEFT JOIN (SELECT village_id,
                             GROUP_CONCAT(CONCAT_WS(' ', ar_name, eng_name) SEPARATOR ' ') AS names
                        FROM village_name
                       GROUP BY village_id) n
             ON n.village_id = v.id
            SET v.search_text = ${SEARCH_TEXT}
          WHERE ${where}`,
        params,
      );
      return result.affectedRows ?? 0;
    } finally {
      await runner.release();
    }
  }
}
