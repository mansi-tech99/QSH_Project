import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserStatus } from '@prisma/client';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AdminService } from './admin.service';

class UpdateCustomerStatusDto {
  @IsEnum(UserStatus)
  status!: UserStatus;
}

class CreateAdminUserDto {
  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  roleId!: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  employeeCode?: string;
}

class UpdateAdminUserDto {
  @IsOptional()
  @IsString()
  roleId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  department?: string;
}

@ApiTags('Admin Console')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  @Get('dashboard')
  dashboard() {
    return this.adminService.getDashboardOverview();
  }

  @RequirePermissions(PERMISSIONS.CUSTOMERS_READ)
  @Get('customers')
  listCustomers(@Query() query: PaginationQueryDto, @Query('search') search?: string) {
    return this.adminService.listCustomers(query.page, query.limit, search);
  }

  @RequirePermissions(PERMISSIONS.CUSTOMERS_READ)
  @Get('customers/:id')
  getCustomer(@Param('id') id: string) {
    return this.adminService.getCustomerDetail(id);
  }

  @RequirePermissions(PERMISSIONS.CUSTOMERS_MANAGE)
  @Patch('customers/:id/status')
  updateCustomerStatus(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.updateCustomerStatus(id, dto.status, user.adminId!, user.email);
  }

  @RequirePermissions(PERMISSIONS.ADMIN_USERS_MANAGE)
  @Get('users')
  listAdminUsers() {
    return this.adminService.listAdminUsers();
  }

  @RequirePermissions(PERMISSIONS.ADMIN_USERS_MANAGE)
  @Post('users')
  createAdminUser(@Body() dto: CreateAdminUserDto, @CurrentUser() user: AuthenticatedUser) {
    return this.adminService.createAdminUser(dto, user.adminId!, user.email);
  }

  @RequirePermissions(PERMISSIONS.ADMIN_USERS_MANAGE)
  @Patch('users/:id')
  updateAdminUser(
    @Param('id') id: string,
    @Body() dto: UpdateAdminUserDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.updateAdminUser(id, dto, user.adminId!, user.email);
  }
}
