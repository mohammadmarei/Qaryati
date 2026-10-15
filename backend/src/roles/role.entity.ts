
import {
  Entity, PrimaryGeneratedColumn, Column, Index,
} from 'typeorm';

@Entity('roles')
@Index('uq_roles_name', ['name'], { unique: true })
export class Role {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}
