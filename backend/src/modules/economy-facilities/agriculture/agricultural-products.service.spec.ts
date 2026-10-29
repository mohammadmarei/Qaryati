import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError } from '../../../common';
import type { AuditLogService } from '../../audit-log';
import type { VerificationService } from '../../sources-provenance';
import type { AgriculturalProduct } from '../entities/agricultural-product.entity';
import type { AgriculturalProductsRepository } from './agricultural-products.repository';
import { AgriculturalProductsService } from './agricultural-products.service';

function product(fields: Partial<AgriculturalProduct> = {}): AgriculturalProduct {
  return {
    id: 1,
    name_ar: 'الزيتون',
    name_eng: 'Olives',
    description_ar: null,
    description_eng: null,
    ...fields,
  } as AgriculturalProduct;
}

describe('AgriculturalProductsService', () => {
  let repo: jest.Mocked<AgriculturalProductsRepository>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: AgriculturalProductsService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => product({ id })),
      findPage: jest.fn(),
      findByNameAr: jest.fn(async () => null),
      countVillages: jest.fn(async () => 0),
      create: jest.fn((fields: Partial<AgriculturalProduct>) => ({ ...fields }) as AgriculturalProduct),
      save: jest.fn(async (p: AgriculturalProduct) => ({ ...p, id: p.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<AgriculturalProductsRepository>;
    verification = {
      request: jest.fn(),
      markChanged: jest.fn(),
      remove: jest.fn(),
      summaryFor: jest.fn(async () => ({ status: 'pending', verifiedAt: null })),
      summariesFor: jest.fn(async () => new Map()),
    } as unknown as jest.Mocked<VerificationService>;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    const dataSource = {
      transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)),
    } as unknown as DataSource;
    service = new AgriculturalProductsService(dataSource, repo, verification, audit);
  });

  describe('create', () => {
    it('saves the product, queues it for review and audits it', async () => {
      await service.create({ nameAr: ' التين ', descriptionAr: '  ' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ name_ar: 'التين', description_ar: null }),
        manager,
      );
      expect(verification.request).toHaveBeenCalledWith('agricultural-product', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'agricultural-product', action: 'create' }),
        manager,
      );
    });

    it('is 409 when the name is already in the catalogue', async () => {
      repo.findByNameAr.mockResolvedValue(product({ id: 9 }));
      await expect(service.create({ nameAr: 'الزيتون' })).rejects.toMatchObject({
        code: 'AGRICULTURAL_PRODUCT_DUPLICATE',
      });
      await expect(service.create({ nameAr: 'الزيتون' })).rejects.toBeInstanceOf(ConflictError);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('does not count the product itself as a duplicate', async () => {
      await service.update(1, { nameEng: 'Olive' });
      expect(repo.findByNameAr).toHaveBeenCalledWith('الزيتون', 1);
      expect(verification.markChanged).toHaveBeenCalledWith('agricultural-product', 1, manager);
    });
  });

  describe('remove', () => {
    it('refuses to delete a product that villages still grow', async () => {
      repo.countVillages.mockResolvedValue(3);
      await expect(service.remove(1)).rejects.toMatchObject({
        code: 'AGRICULTURAL_PRODUCT_IN_USE',
      });
      await expect(service.remove(1)).rejects.toBeInstanceOf(ConflictError);
      expect(repo.delete).not.toHaveBeenCalled();
    });

    it('deletes an unused product with its review entry', async () => {
      await service.remove(1);
      expect(verification.remove).toHaveBeenCalledWith('agricultural-product', 1, manager);
      expect(repo.delete).toHaveBeenCalledWith(1, manager);
    });

    it('is 404 for an unknown product', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
