
import {
  Entity, PrimaryColumn, Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Role } from '../roles/role.entity';

@Entity('user_roles')
@Index('fk_user_roles_role', ['roles_id'])
export class UserRole {
  @PrimaryColumn({ type: 'int', unsigned: true })
  users_id: number;

  @PrimaryColumn({ type: 'int', unsigned: true })
  roles_id: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'users_id' })
  user: User;

  @ManyToOne(() => Role, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roles_id' })
  role: Role;
}
