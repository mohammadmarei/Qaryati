import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { Paginated } from '../../../common';
import { RequirePermission } from '../../sources-provenance';
import { AgriculturalProductsService } from './agricultural-products.service';
import type { AgriculturalProductResponse } from './dto/agricultural-product.response';
import { CreateAgriculturalProductDto } from './dto/create-agricultural-product.dto';
import { ListAgriculturalProductsQueryDto } from './dto/list-agricultural-products-query.dto';
import { UpdateAgriculturalProductDto } from './dto/update-agricultural-product.dto';

/**
 * The crop catalogue. Reading is public; writing follows the permission policy:
 * contributors/editors/admins create, editors/admins update, admins delete.
 */
@Controller('agricultural-products')
export class AgriculturalProductsController {
  constructor(private readonly products: AgriculturalProductsService) {}

  @Get()
  list(
    @Query() query: ListAgriculturalProductsQueryDto,
  ): Promise<Paginated<AgriculturalProductResponse>> {
    return this.products.list(query);
  }

  @Post()
  @RequirePermission('agricultural-product', 'create')
  create(@Body() dto: CreateAgriculturalProductDto): Promise<AgriculturalProductResponse> {
    return this.products.create(dto);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<AgriculturalProductResponse> {
    return this.products.get(id);
  }

  @Patch(':id')
  @RequirePermission('agricultural-product', 'update')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAgriculturalProductDto,
  ): Promise<AgriculturalProductResponse> {
    return this.products.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('agricultural-product', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.products.remove(id);
  }
}
