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
import type { VillageProductResponse } from './dto/agricultural-product.response';
import { LinkVillageProductDto, UpdateVillageProductDto } from './dto/link-village-product.dto';
import { ListAgriculturalProductsQueryDto } from './dto/list-agricultural-products-query.dto';
import { VillageProductsService } from './village-products.service';

/**
 * The crops of one village. Listing is public. Linking follows the `agricultural-product`
 * permissions: contributors/editors/admins link, editors/admins change the source, admins unlink.
 */
@Controller('villages/:villageId/agricultural-products')
export class VillageProductsController {
  constructor(private readonly villageProducts: VillageProductsService) {}

  @Get()
  list(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Query() query: ListAgriculturalProductsQueryDto,
  ): Promise<Paginated<VillageProductResponse>> {
    return this.villageProducts.listForVillage(villageId, query);
  }

  @Post()
  @RequirePermission('agricultural-product', 'create')
  link(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: LinkVillageProductDto,
  ): Promise<VillageProductResponse> {
    return this.villageProducts.link(villageId, dto);
  }

  @Patch(':productId')
  @RequirePermission('agricultural-product', 'update')
  updateSource(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() dto: UpdateVillageProductDto,
  ): Promise<VillageProductResponse> {
    return this.villageProducts.updateSource(villageId, productId, dto);
  }

  @Delete(':productId')
  @RequirePermission('agricultural-product', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  unlink(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Param('productId', ParseIntPipe) productId: number,
  ): Promise<void> {
    return this.villageProducts.unlink(villageId, productId);
  }
}
