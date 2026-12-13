import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { ShippingService } from './shipping.service';

@ApiTags('Shipping & Tracking')
@Controller('shipping')
export class ShippingController {
  constructor(private readonly shippingService: ShippingService) {}

  @Public()
  @Get('check-pincode')
  checkPincode(
    @Query('pincode') pincode: string,
    @Query('weightGrams') weightGrams?: number,
  ) {
    return this.shippingService.checkPincodeServiceability(
      pincode,
      weightGrams ? Number(weightGrams) : 500,
    );
  }

  @ApiBearerAuth()
  @Get('track/:orderNumber')
  trackOrder(
    @Param('orderNumber') orderNumber: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.shippingService.trackOrder(
      orderNumber,
      user.userType === 'ADMIN' ? undefined : user.userId,
    );
  }
}
