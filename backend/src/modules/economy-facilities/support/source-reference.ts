import { Injectable } from '@nestjs/common';
import { NotFoundError, ValidationFailedError } from '../../../common';
import { SourcesService } from '../../sources-provenance';

/**
 * Checks that a `sourceId` in a request body points to a real source.
 * A body that points to a missing source is a bad payload (400 on `sourceId`), not a missing URL (404).
 */
@Injectable()
export class SourceReference {
  constructor(private readonly sources: SourcesService) {}

  async assertExists(sourceId: number): Promise<void> {
    try {
      await this.sources.assertExists(sourceId);
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw new ValidationFailedError([
          {
            field: 'sourceId',
            messages: [`Source ${sourceId} does not exist`],
          },
        ]);
      }
      throw error;
    }
  }
}
