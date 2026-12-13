import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsInt, IsObject, IsOptional, IsString } from 'class-validator';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
  SkipCsrf,
} from '../../common/decorators/auth.decorators';
import { CloudinaryService } from '../../common/services/cloudinary.service';
import { SettingsService } from './settings.service';

class NewsletterDto {
  @IsEmail()
  email!: string;
}

class UpdateSettingDto {
  @IsObject()
  value!: Record<string, unknown>;
}

class BannerDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsString()
  imageUrl!: string;

  @IsOptional()
  @IsString()
  linkUrl?: string;

  @IsOptional()
  @IsString()
  ctaLabel?: string;

  @IsOptional()
  @IsString()
  placement?: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class FaqDto {
  @IsString()
  category!: string;

  @IsString()
  question!: string;

  @IsString()
  answer!: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

@ApiTags('Settings & CMS')
@Controller()
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  @Public()
  @Get('settings/storefront')
  getStorefront() {
    return this.settingsService.getStorefrontData();
  }

  @Public()
  @SkipCsrf()
  @Post('settings/newsletter')
  subscribeNewsletter(@Body() dto: NewsletterDto) {
    return this.settingsService.subscribeNewsletter(dto.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('admin/settings/:key')
  updateSetting(
    @Param('key') key: 'store_config' | 'store_policies',
    @Body() dto: UpdateSettingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settingsService.updateStoreConfig(key, dto.value, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('admin/settings/banners')
  listBanners() {
    return this.settingsService.listAllBanners();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Post('admin/settings/banners')
  createBanner(@Body() dto: BannerDto, @CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.createBanner(dto, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('admin/settings/banners/:id')
  updateBanner(
    @Param('id') id: string,
    @Body() dto: Partial<BannerDto>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settingsService.updateBanner(id, dto, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Delete('admin/settings/banners/:id')
  deleteBanner(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.deleteBanner(id, user.adminId!, user.email);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Post('admin/settings/faqs')
  createFaq(@Body() dto: FaqDto) {
    return this.settingsService.createFaq(dto);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('admin/settings/faqs/:id')
  updateFaq(@Param('id') id: string, @Body() dto: Partial<FaqDto>) {
    return this.settingsService.updateFaq(id, dto);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Delete('admin/settings/faqs/:id')
  deleteFaq(@Param('id') id: string) {
    return this.settingsService.deleteFaq(id);
  }

  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @RequirePermissions(PERMISSIONS.PRODUCTS_WRITE)
  @Post('admin/media/upload')
  @UseInterceptors(FileInterceptor('file'))
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    return this.cloudinary.uploadImage(file, 'qsh-store/media');
  }
}
