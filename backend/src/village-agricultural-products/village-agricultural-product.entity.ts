
import {
  Entity, PrimaryColumn, Index,
  ManyToOne, JoinColumn, Column,
} from 'typeorm';
import { Village } from '../villages/village.entity';
import { AgriculturalProduct } from '../agricultural-products/agricultural-product.entity';
import { Source } from '../sources/source.entity';

@Entity('village_agricultural_products')
@Index('fk_vap_product', ['product_id'])
@Index('fk_vap_source', ['source_id'])
export class VillageAgriculturalProduct {
  @PrimaryColumn({ type: 'int', unsigned: true })
  village_id: number;

  @PrimaryColumn({ type: 'int', unsigned: true })
  product_id: number;

  @Column({ type: 'int', unsigned: true, nullable: true })
  source_id: number | null;

  @ManyToOne(() => Village, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'village_id' })
  village: Village;

  @ManyToOne(() => AgriculturalProduct, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: AgriculturalProduct;

  @ManyToOne(() => Source, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'source_id' })
  source: Source | null;
}
