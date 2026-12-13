import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReturnStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { RefundsService } from './refunds.service';

class RequestReturnDto {
  @IsString()
  orderId!: string;

  @IsOptional()
  @IsString()
  orderItemId?: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  evidenceImages?: string[];
}

class UpdateReturnDto {
  @IsEnum(ReturnStatus)
  status!: ReturnStatus;

  @IsOptional()
  @IsString()
  adminNotes?: string;

  @IsOptional()
  @IsBoolean()
  restoreStock?: boolean;
}

class ProcessRefundDto {
  @IsString()
  orderId!: string;

  @IsOptional()
  @IsString()
  returnRequestId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  amount?: number;

  @IsString()
  reason!: string;
}

@ApiTags('Returns & Refunds')
@ApiBearerAuth()
@Controller()
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Post('returns')
  requestReturn(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestReturnDto) {
    return this.refundsService.requestReturn(user.userId, dto);
  }

  @Get('returns/me')
  myReturnsAndRefunds(@CurrentUser() user: AuthenticatedUser) {
    return this.refundsService.listCustomerReturnsAndRefunds(user.userId);
  }

  @RequirePermissions(PERMISSIONS.REFUNDS_MANAGE)
  @Get('admin/returns')
  listAdminReturns(@Query() query: PaginationQueryDto, @Query('status') status?: ReturnStatus) {
    return this.refundsService.listAdminReturns(query.page, query.limit, status);
  }

  @RequirePermissions(PERMISSIONS.REFUNDS_MANAGE)
  @Patch('admin/returns/:id')
  updateReturn(
    @Param('id') id: string,
    @Body() dto: UpdateReturnDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.refundsService.updateReturnStatus(id, dto, user.adminId!, user.email);
  }

  @RequirePermissions(PERMISSIONS.REFUNDS_MANAGE)
  @Get('admin/refunds')
  listAdminRefunds(@Query() query: PaginationQueryDto) {
    return this.refundsService.listAdminRefunds(query.page, query.limit);
  }

  @RequirePermissions(PERMISSIONS.REFUNDS_MANAGE)
  @Post('admin/refunds')
  processRefund(@Body() dto: ProcessRefundDto, @CurrentUser() user: AuthenticatedUser) {
    return this.refundsService.processRefund(dto, user.adminId!, user.email);
  }
}
