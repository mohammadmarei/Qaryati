import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import type { VillageName } from '../../../village-names/village-name.entity';
import { RequirePermission } from '../../sources-provenance';
import { CreateVillageNameDto } from './dto/create-village-name.dto';
import { UpdateVillageNameDto } from './dto/update-village-name.dto';
import { VillageNamesService } from './village-names.service';

/**
 * Names of a village. Listing stays `GET /villages/:id/names`; a name is added under its village and then
 * addressed by its own id. Reading is public; writing follows the permission policy (`village-name`):
 * contributors/editors/admins add, editors/admins edit, admins delete.
 */
@Controller()
export class VillageNamesController {
  constructor(private readonly names: VillageNamesService) {}

  @Post('villages/:villageId/names')
  @RequirePermission('village-name', 'create')
  create(@Param('villageId', ParseIntPipe) villageId: number, @Body() dto: CreateVillageNameDto): Promise<VillageName> {
    return this.names.create(villageId, dto);
  }

  @Get('village-names/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<VillageName> {
    return this.names.get(id);
  }

  @Patch('village-names/:id')
  @RequirePermission('village-name', 'update')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateVillageNameDto): Promise<VillageName> {
    return this.names.update(id, dto);
  }

  @Delete('village-names/:id')
  @RequirePermission('village-name', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.names.remove(id);
  }
}
