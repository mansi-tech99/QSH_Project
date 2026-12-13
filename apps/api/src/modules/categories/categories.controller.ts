import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto';
import { CategoriesService } from './categories.service';

@ApiTags('Categories')
@Controller()
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get('categories')
  listPublicTree() {
    return this.categoriesService.listPublicTree();
  }

  @Public()
  @Get('categories/:slug')
  getBySlug(@Param('slug') slug: string) {
    return this.categoriesService.getBySlug(slug);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @Get('admin/categories')
  listAdmin() {
    return this.categoriesService.listAdmin();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @Post('admin/categories')
  create(@Body() dto: CreateCategoryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.categoriesService.create(dto, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @Patch('admin/categories/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.categoriesService.update(id, dto, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @Delete('admin/categories/:id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.categoriesService.remove(id, user.adminId!, user.email);
  }
}
