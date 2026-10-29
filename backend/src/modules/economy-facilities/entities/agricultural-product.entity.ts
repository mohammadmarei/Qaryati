import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

/** The catalogue of crops and products. Which village grows what is `VillageAgriculturalProduct`. */
@Entity('agricultural_products')
export class AgriculturalProduct {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'varchar', length: 150 })
  name_ar: string;

  @Column({ type: 'text', nullable: true })
  description_ar: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  name_eng: string | null;

  @Column({ type: 'text', nullable: true })
  description_eng: string | null;
}
