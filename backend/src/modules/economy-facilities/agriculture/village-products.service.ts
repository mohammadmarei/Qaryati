import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ConflictError,
  NotFoundError,
  parseSort,
  toPaginated,
  ValidationFailedError,
  type Paginated,
} from '../../../common';
import { AuditLogService } from '../../audit-log';
import type { VillageAgriculturalProduct } from '../entities/village-agricultural-product.entity';
import { SourceReference } from '../support/source-reference';
import { VillageLookup } from '../support/village-lookup';
import { AgriculturalProductsService } from './agricultural-products.service';
import {
  toVillageProductResponse,
  type VillageProductResponse,
} from './dto/agricultural-product.response';
import {
  AGRICULTURAL_PRODUCT_SORT_FIELDS,
  type ListAgriculturalProductsQueryDto,
} from './dto/list-agricultural-products-query.dto';
import type {
  LinkVillageProductDto,
  UpdateVillageProductDto,
} from './dto/link-village-product.dto';
import { VillageProductsRepository } from './village-products.repository';

/** What the audit log stores for a link: the table has no id, so the key columns identify it. */
const snapshotOf = (link: VillageAgriculturalProduct) => ({
  village_id: link.village_id,
  product_id: link.product_id,
  source_id: link.source_id,
});

/**
 * Which crops a village grows (ADR-0009): a link between a village and a catalogue product,
 * with the source of that claim.
 *
 * Rules:
 * - the village and the catalogue product must exist; the source is optional but must exist if given;
 * - a village lists a product once (409);
 * - every change is written to the audit log in the same transaction, under the product's resource
 *   name (`agricultural-product`, entity id = product id; the village is in the stored values).
 *
 * The link table has no id column, so a link cannot be put in the review queue (`verification`
 * needs an entity id). That is recorded as a known gap in ADR-0009.
 */
@Injectable()
export class VillageProductsService {
  private readonly logger = new Logger(VillageProductsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly links: VillageProductsRepository,
    private readonly products: AgriculturalProductsService,
    private readonly villages: VillageLookup,
    private readonly sources: SourceReference,
    private readonly audit: AuditLogService,
  ) {}

  async listForVillage(
    villageId: number,
    query: ListAgriculturalProductsQueryDto,
  ): Promise<Paginated<VillageProductResponse>> {
    await this.assertVillage(villageId);
    const sort = parseSort(query.sort, AGRICULTURAL_PRODUCT_SORT_FIELDS, [
      { field: 'nameAr', direction: 'ASC' },
    ]);
    const [rows, total] = await this.links.findPage(villageId, query.q, query, sort);
    return toPaginated(
      rows.map((r) => toVillageProductResponse(r, r.product)),
      total,
      query,
    );
  }

  async link(villageId: number, dto: LinkVillageProductDto): Promise<VillageProductResponse> {
    await this.assertVillage(villageId);
    // The body names the product, so a missing one is a bad payload (400 on `productId`), not a missing URL (404).
    const product = await this.products.assertExists(dto.productId).catch((error: unknown) => {
      if (error instanceof NotFoundError) {
        throw new ValidationFailedError([
          {
            field: 'productId',
            messages: [`Agricultural product ${dto.productId} does not exist`],
          },
        ]);
      }
      throw error;
    });
    if (dto.sourceId !== undefined) await this.sources.assertExists(dto.sourceId);

    if (await this.links.findLink(villageId, dto.productId)) {
      throw new ConflictError(
        `Village ${villageId} already lists agricultural product ${dto.productId}; update the link instead`,
        'VILLAGE_PRODUCT_DUPLICATE',
      );
    }

    const link = this.links.create({
      village_id: villageId,
      product_id: dto.productId,
      source_id: dto.sourceId ?? null,
    });
    await this.dataSource.transaction(async (manager) => {
      await this.links.save(link, manager);
      await this.audit.record(
        {
          entityType: 'agricultural-product',
          entityId: dto.productId,
          action: 'create',
          after: snapshotOf(link),
        },
        manager,
      );
    });

    this.logger.log({ msg: 'Product linked to village', villageId, productId: dto.productId });
    return toVillageProductResponse(link, product);
  }

  async updateSource(
    villageId: number,
    productId: number,
    dto: UpdateVillageProductDto,
  ): Promise<VillageProductResponse> {
    const link = await this.findOrFail(villageId, productId);
    const before = snapshotOf(link);

    if (dto.sourceId !== undefined && dto.sourceId !== null)
      await this.sources.assertExists(dto.sourceId);
    if (dto.sourceId !== undefined) link.source_id = dto.sourceId;

    await this.dataSource.transaction(async (manager) => {
      await this.links.save(link, manager);
      await this.audit.record(
        {
          entityType: 'agricultural-product',
          entityId: productId,
          action: 'update',
          before,
          after: snapshotOf(link),
        },
        manager,
      );
    });

    this.logger.log({ msg: 'Village product link updated', villageId, productId });
    return toVillageProductResponse(link, link.product);
  }

  async unlink(villageId: number, productId: number): Promise<void> {
    const link = await this.findOrFail(villageId, productId);

    await this.dataSource.transaction(async (manager) => {
      await this.links.delete(villageId, productId, manager);
      await this.audit.record(
        {
          entityType: 'agricultural-product',
          entityId: productId,
          action: 'delete',
          before: snapshotOf(link),
        },
        manager,
      );
    });

    this.logger.log({ msg: 'Product unlinked from village', villageId, productId });
  }

  private async findOrFail(
    villageId: number,
    productId: number,
  ): Promise<VillageAgriculturalProduct> {
    await this.assertVillage(villageId);
    const link = await this.links.findLink(villageId, productId);
    if (!link)
      throw new NotFoundError(`Agricultural product ${productId} of village`, villageId);
    return link;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.villages.exists(villageId)))
      throw new NotFoundError('Village', villageId);
  }
}
