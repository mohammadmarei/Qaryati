import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role } from './entities/role.entity';
import { User } from './entities/user.entity';
import { UserRole } from './entities/user-role.entity';
import { InitialAdminBootstrap } from './initial-admin.bootstrap';
import { PasswordHasher } from './password-hasher';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

/** Accounts, roles and their assignment. The auth module signs users in through `UsersService`. */
@Module({
  imports: [TypeOrmModule.forFeature([User, Role, UserRole])],
  controllers: [UsersController],
  providers: [UsersRepository, UsersService, PasswordHasher, InitialAdminBootstrap],
  exports: [UsersService, PasswordHasher],
})
export class UsersModule {}
