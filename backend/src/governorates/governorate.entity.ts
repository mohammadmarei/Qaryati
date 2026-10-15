
import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('governorate')
export class Governorate {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  name_eng: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}
