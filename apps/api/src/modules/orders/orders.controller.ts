import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { OrderStatus, ShipmentPartner } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { OrdersService } from './orders.service';

class CancelOrderDto {
  @IsString()
  reason!: string;
}

class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  @IsOptional()
  @IsString()
  note?: string;
}

class AssignShippingDto {
  @IsOptional()
  @IsEnum(ShipmentPartner)
  partner?: ShipmentPartner;

  @IsOptional()
  @IsString()
  courierName?: string;

  @IsOptional()
  @IsString()
  trackingNumber?: string;

  @IsOptional()
  @IsString()
  estimatedDeliveryDate?: string;
}

@ApiTags('Orders')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('orders/me')
  listMine(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.ordersService.listCustomerOrders(user.userId, query.page, query.limit);
  }

  @Get('orders/:idOrNumber')
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('idOrNumber') idOrNumber: string) {
    return this.ordersService.getOrderDetail(
      idOrNumber,
      user.userType === 'ADMIN' ? undefined : user.userId,
    );
  }

  @Post('orders/:id/cancel')
  cancelMine(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.ordersService.cancelCustomerOrder(user.userId, id, dto.reason);
  }

  @RequirePermissions(PERMISSIONS.ORDERS_READ)
  @Get('admin/orders')
  listAdmin(
    @Query() query: PaginationQueryDto,
    @Query('search') search?: string,
    @Query('status') status?: OrderStatus,
  ) {
    return this.ordersService.listAdminOrders({
      page: query.page,
      limit: query.limit,
      search,
      status,
    });
  }

  @RequirePermissions(PERMISSIONS.ORDERS_READ)
  @Get('admin/orders/:id')
  getAdminOne(@Param('id') id: string) {
    return this.ordersService.getOrderDetail(id);
  }

  @RequirePermissions(PERMISSIONS.ORDERS_MANAGE)
  @Patch('admin/orders/:id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.updateOrderStatus(
      id,
      dto.status,
      dto.note,
      user.adminId!,
      user.email,
    );
  }

  @RequirePermissions(PERMISSIONS.ORDERS_MANAGE)
  @Post('admin/orders/:id/shipping')
  assignShipping(
    @Param('id') id: string,
    @Body() dto: AssignShippingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.assignShipping(id, dto, user.adminId!, user.email);
  }
}
