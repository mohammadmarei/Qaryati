import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ConflictError,
  NotFoundError,
  parseSort,
  toPaginated,
  type Paginated,
} from '../../../common';
import { AuditLogService } from '../../audit-log';
import { VerificationService } from '../../sources-provenance';
import { normalizeOptionalText, normalizeText } from '../economy-rules';
import type { AgriculturalProduct } from '../entities/agricultural-product.entity';
import { AgriculturalProductsRepository } from './agricultural-products.repository';
import type { CreateAgriculturalProductDto } from './dto/create-agricultural-product.dto';
import {
  toAgriculturalProductResponse,
  type AgriculturalProductResponse,
} from './dto/agricultural-product.response';
import {
  AGRICULTURAL_PRODUCT_SORT_FIELDS,
  type ListAgriculturalProductsQueryDto,
} from './dto/list-agricultural-products-query.dto';
import type { UpdateAgriculturalProductDto } from './dto/update-agricultural-product.dto';

/**
 * The crop catalogue (ADR-0009): one entry per crop or product, shared by all villages.
 *
 * Rules:
 * - the Arabic name is required and unique (409), compared without regard to hamza or diacritics;
 * - a product that is still linked to a village cannot be deleted (409): it would silently
 *   remove those villages' claims;
 * - every new or changed entry goes to the review queue, and every change is written to the audit log,
 *   both in the same transaction as the change.
 */
@Injectable()
export class AgriculturalProductsService {
  private readonly logger = new Logger(AgriculturalProductsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly products: AgriculturalProductsRepository,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async list(
    query: ListAgriculturalProductsQueryDto,
  ): Promise<Paginated<AgriculturalProductResponse>> {
    const sort = parseSort(query.sort, AGRICULTURAL_PRODUCT_SORT_FIELDS, [
      { field: 'nameAr', direction: 'ASC' },
    ]);
    const [rows, total] = await this.products.findPage(query.q, query, sort);
    const statuses = await this.verification.summariesFor(
      'agricultural-product',
      rows.map((r) => r.id),
    );
    return toPaginated(
      rows.map((r) => toAgriculturalProductResponse(r, statuses.get(r.id) ?? null)),
      total,
      query,
    );
  }

  async get(id: number): Promise<AgriculturalProductResponse> {
    const product = await this.findOrFail(id);
    return toAgriculturalProductResponse(
      product,
      await this.verification.summaryFor('agricultural-product', id),
    );
  }

  /** Used by the village link service before it links a product to a village. */
  async assertExists(id: number): Promise<AgriculturalProduct> {
    return this.findOrFail(id);
  }

  async create(dto: CreateAgriculturalProductDto): Promise<AgriculturalProductResponse> {
    const product = this.products.create({
      name_ar: normalizeText(dto.nameAr),
      name_eng: normalizeOptionalText(dto.nameEng),
      description_ar: normalizeOptionalText(dto.descriptionAr),
      description_eng: normalizeOptionalText(dto.descriptionEng),
    });
    await this.checkRules(product);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.products.save(product, manager);
      await this.verification.request('agricultural-product', created.id, manager);
      await this.audit.record(
        {
          entityType: 'agricultural-product',
          entityId: created.id,
          action: 'create',
          after: created,
        },
        manager,
      );
      return created;
    });

    this.logger.log({ msg: 'Agricultural product created', productId: saved.id });
    return this.get(saved.id);
  }

  async update(
    id: number,
    dto: UpdateAgriculturalProductDto,
  ): Promise<AgriculturalProductResponse> {
    const product = await this.findOrFail(id);
    const before = { ...product };

    if (dto.nameAr !== undefined) product.name_ar = normalizeText(dto.nameAr);
    if (dto.nameEng !== undefined) product.name_eng = normalizeOptionalText(dto.nameEng);
    if (dto.descriptionAr !== undefined)
      product.description_ar = normalizeOptionalText(dto.descriptionAr);
    if (dto.descriptionEng !== undefined)
      product.description_eng = normalizeOptionalText(dto.descriptionEng);
    await this.checkRules(product, id);

    await this.dataSource.transaction(async (manager) => {
      await this.products.save(product, manager);
      await this.verification.markChanged('agricultural-product', id, manager);
      await this.audit.record(
        {
          entityType: 'agricultural-product',
          entityId: id,
          action: 'update',
          before,
          after: product,
        },
        manager,
      );
    });

    this.logger.log({
      msg: 'Agricultural product updated',
      productId: id,
      fields: Object.keys(dto),
    });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const product = await this.findOrFail(id);

    await this.dataSource.transaction(async (manager) => {
      const villages = await this.products.countVillages(id, manager);
      if (villages > 0) {
        throw new ConflictError(
          `Agricultural product ${id} is still linked to ${villages} village(s); unlink it first`,
          'AGRICULTURAL_PRODUCT_IN_USE',
        );
      }
      await this.verification.remove('agricultural-product', id, manager);
      await this.products.delete(id, manager);
      await this.audit.record(
        {
          entityType: 'agricultural-product',
          entityId: id,
          action: 'delete',
          before: product,
        },
        manager,
      );
    });

    this.logger.log({ msg: 'Agricultural product deleted', productId: id });
  }

  private async findOrFail(id: number): Promise<AgriculturalProduct> {
    const product = await this.products.findById(id);
    if (!product) throw new NotFoundError('Agricultural product', id);
    return product;
  }

  private async checkRules(product: AgriculturalProduct, excludeId?: number): Promise<void> {
    const duplicate = await this.products.findByNameAr(product.name_ar, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Agricultural product ${duplicate.id} already has this name`,
        'AGRICULTURAL_PRODUCT_DUPLICATE',
      );
    }
  }
}
