import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  CreateProductDto,
  ProductImageInputDto,
  ProductQueryDto,
  ProductVariantInputDto,
  UpdateProductDto,
} from './products.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@Controller()
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get('products')
  listPublic(@Query() query: ProductQueryDto) {
    return this.productsService.listPublic(query);
  }

  @Public()
  @Get('products/homepage-sections')
  homepageSections(@CurrentUser() user?: AuthenticatedUser) {
    return this.productsService.getHomepageSections(user?.userId);
  }

  @ApiBearerAuth()
  @Get('products/me/recently-viewed')
  recentlyViewed(@CurrentUser() user: AuthenticatedUser) {
    return this.productsService.listRecentlyViewed(user.userId);
  }

  @Public()
  @Get('products/:slugOrId')
  getDetail(@Param('slugOrId') slugOrId: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.productsService.getPublicDetail(slugOrId, user?.userId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_READ)
  @Get('admin/products')
  listAdmin(@Query() query: ProductQueryDto) {
    return this.productsService.listAdmin(query);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_READ)
  @Get('admin/products/:id')
  getAdmin(@Param('id') id: string) {
    return this.productsService.getAdminById(id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_WRITE)
  @Post('admin/products')
  create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthenticatedUser) {
    return this.productsService.create(dto, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_WRITE)
  @Patch('admin/products/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.update(id, dto, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_WRITE)
  @Patch('admin/products/:id/publish')
  setPublished(
    @Param('id') id: string,
    @Body('isPublished') isPublished: boolean,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.setPublished(id, Boolean(isPublished), user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_WRITE)
  @Post('admin/products/:id/images')
  addImage(@Param('id') id: string, @Body() dto: ProductImageInputDto) {
    return this.productsService.addImage(id, dto);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_WRITE)
  @Post('admin/products/:id/variants')
  addVariant(
    @Param('id') id: string,
    @Body() dto: ProductVariantInputDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.addVariant(id, dto, user.adminId!);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PRODUCTS_DELETE)
  @Delete('admin/products/:id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.productsService.remove(id, user.adminId!, user.email);
  }
}
