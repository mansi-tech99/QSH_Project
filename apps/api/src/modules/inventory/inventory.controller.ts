import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AdjustInventoryDto } from './inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Admin - Inventory')
@ApiBearerAuth()
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  list(
    @Query() query: PaginationQueryDto,
    @Query('search') search?: string,
    @Query('filter') filter?: 'all' | 'low_stock' | 'out_of_stock',
  ) {
    return this.inventoryService.listInventory({
      page: query.page,
      limit: query.limit,
      search,
      filter,
    });
  }

  @Get('alerts')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  alerts() {
    return this.inventoryService.getAlertsSummary();
  }

  @Get(':id/transactions')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  transactions(@Param('id') id: string, @Query() query: PaginationQueryDto) {
    return this.inventoryService.getTransactions(id, query.page, query.limit);
  }

  @Patch(':id/adjust')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  adjust(
    @Param('id') id: string,
    @Body() dto: AdjustInventoryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.inventoryService.adjustStock(id, dto, user.adminId!, user.email);
  }
}
