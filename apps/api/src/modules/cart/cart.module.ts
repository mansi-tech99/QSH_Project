import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { CartCouponsController } from './cart-coupons.controller';
import { CartService, CouponsService } from './cart-and-coupons.service';

@Module({
  imports: [SettingsModule],
  controllers: [CartCouponsController],
  providers: [CartService, CouponsService],
  exports: [CartService, CouponsService],
})
export class CartModule {}
