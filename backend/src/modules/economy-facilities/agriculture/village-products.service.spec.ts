import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../../common';
import type { AuditLogService } from '../../audit-log';
import type { AgriculturalProduct } from '../entities/agricultural-product.entity';
import type { VillageAgriculturalProduct } from '../entities/village-agricultural-product.entity';
import type { SourceReference } from '../support/source-reference';
import type { VillageLookup } from '../support/village-lookup';
import type { AgriculturalProductsService } from './agricultural-products.service';
import type { VillageProductsRepository } from './village-products.repository';
import { VillageProductsService } from './village-products.service';

const olives = { id: 1, name_ar: 'الزيتون', name_eng: 'Olives' } as AgriculturalProduct;

function link(fields: Partial<VillageAgriculturalProduct> = {}): VillageAgriculturalProduct {
  return { village_id: 12, product_id: 1, source_id: 3, product: olives, ...fields } as VillageAgriculturalProduct;
}

describe('VillageProductsService', () => {
  let repo: jest.Mocked<VillageProductsRepository>;
  let products: jest.Mocked<AgriculturalProductsService>;
  let villages: jest.Mocked<VillageLookup>;
  let sources: jest.Mocked<SourceReference>;
  let audit: jest.Mocked<AuditLogService>;
  let service: VillageProductsService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findLink: jest.fn(async () => null),
      findPage: jest.fn(),
      create: jest.fn((fields: Partial<VillageAgriculturalProduct>) => ({ ...fields }) as VillageAgriculturalProduct),
      save: jest.fn(async (l: VillageAgriculturalProduct) => l),
      delete: jest.fn(),
    } as unknown as jest.Mocked<VillageProductsRepository>;
    products = { assertExists: jest.fn(async () => olives) } as unknown as jest.Mocked<AgriculturalProductsService>;
    villages = { exists: jest.fn(async () => true) } as unknown as jest.Mocked<VillageLookup>;
    sources = { assertExists: jest.fn(async () => undefined) } as unknown as jest.Mocked<SourceReference>;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    const dataSource = {
      transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)),
    } as unknown as DataSource;
    service = new VillageProductsService(dataSource, repo, products, villages, sources, audit);
  });

  describe('link', () => {
    it('links the product with its source and audits it under the product', async () => {
      const result = await service.link(12, { productId: 1, sourceId: 3 });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ village_id: 12, product_id: 1, source_id: 3 }),
        manager,
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'agricultural-product',
          entityId: 1,
          action: 'create',
          after: { village_id: 12, product_id: 1, source_id: 3 },
        }),
        manager,
      );
      expect(result).toMatchObject({ villageId: 12, productId: 1, nameAr: 'الزيتون', sourceId: 3 });
    });

    it('is 404 when the village does not exist', async () => {
      villages.exists.mockResolvedValue(false);
      await expect(service.link(99, { productId: 1 })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('is 400 on productId when the catalogue has no such product', async () => {
      products.assertExists.mockRejectedValue(new NotFoundError('Agricultural product', 9));
      await expect(service.link(12, { productId: 9 })).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 409 when the village already lists the product', async () => {
      repo.findLink.mockResolvedValue(link());
      await expect(service.link(12, { productId: 1 })).rejects.toMatchObject({
        code: 'VILLAGE_PRODUCT_DUPLICATE',
      });
      await expect(service.link(99, { productId: 1 })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('is 400 on productId when the catalogue has no such product', async () => {
      products.assertExists.mockRejectedValue(new NotFoundError('Agricultural product', 9));
      await expect(service.link(12, { productId: 9 })).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 409 when the village already lists the product', async () => {
      repo.findLink.mockResolvedValue(link());
      await expect(service.link(12, { productId: 1 })).rejects.toBeInstanceOf(ConflictError);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('updateSource', () => {
    it('changes the source and records old and new values', async () => {
      repo.findLink.mockResolvedValue(link());
      await service.updateSource(12, 1, { sourceId: 5 });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'update',
          before: { village_id: 12, product_id: 1, source_id: 3 },
          after: { village_id: 12, product_id: 1, source_id: 5 },
        }),
        manager,
      );
    });

    it('is 404 when the village does not list the product', async () => {
      await expect(service.updateSource(12, 1, { sourceId: 5 })).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('unlink', () => {
    it('removes the link and audits the last version', async () => {
      repo.findLink.mockResolvedValue(link());
      await service.unlink(12, 1);
      expect(repo.delete).toHaveBeenCalledWith(12, 1, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'delete', before: { village_id: 12, product_id: 1, source_id: 3 } }),
        manager,
      );
    });
  });
});
