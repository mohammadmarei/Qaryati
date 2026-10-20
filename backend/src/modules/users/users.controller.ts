import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import type { Paginated } from '../../common';
import { RequirePermission } from '../sources-provenance';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserRolesDto, UpdateUserStatusDto } from './dto/update-user.dto';
import type { UserResponse } from './dto/user.response';
import { UsersService } from './users.service';

/** `/api/v1/users` — account management, admins only (permission policy: `user`). */
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission('user', 'read')
  list(@Query() query: ListUsersQueryDto): Promise<Paginated<UserResponse>> {
    return this.users.list(query);
  }

  @Get(':id')
  @RequirePermission('user', 'read')
  get(@Param('id', ParseIntPipe) id: number): Promise<UserResponse> {
    return this.users.get(id);
  }

  @Post()
  @RequirePermission('user', 'create')
  create(@Body() dto: CreateUserDto): Promise<UserResponse> {
    return this.users.create(dto);
  }

  @Patch(':id/roles')
  @RequirePermission('user', 'update')
  updateRoles(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserRolesDto): Promise<UserResponse> {
    return this.users.updateRoles(id, dto.roles);
  }

  @Patch(':id/status')
  @RequirePermission('user', 'update')
  setStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserStatusDto): Promise<UserResponse> {
    return this.users.setEnabled(id, dto.enabled);
  }
}
