import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, MinLength } from 'class-validator';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { RolesService } from './roles.service';

class CreateRoleDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  permissionKeys!: string[];
}

class UpdateRolePermissionsDto {
  @IsArray()
  @IsString({ each: true })
  permissionKeys!: string[];
}

@ApiTags('Admin - Roles & Permissions')
@ApiBearerAuth()
@Controller('admin/roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ADMIN_USERS_MANAGE)
  listRoles() {
    return this.rolesService.listRoles();
  }

  @Get('permissions')
  @RequirePermissions(PERMISSIONS.ADMIN_USERS_MANAGE)
  listPermissions() {
    return this.rolesService.listPermissions();
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ADMIN_USERS_MANAGE)
  createRole(@Body() dto: CreateRoleDto, @CurrentUser() user: AuthenticatedUser) {
    return this.rolesService.createRole(dto, user.adminId!, user.email);
  }

  @Patch(':id/permissions')
  @RequirePermissions(PERMISSIONS.ADMIN_USERS_MANAGE)
  updatePermissions(
    @Param('id') id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rolesService.updateRolePermissions(
      id,
      dto.permissionKeys,
      user.adminId!,
      user.email,
    );
  }
}
