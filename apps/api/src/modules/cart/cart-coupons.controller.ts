import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { CouponDiscountType, PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { CartService, CouponsService } from './cart-and-coupons.service';

class AddToCartDto {
  @IsString()
  productId!: string;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;
}

class UpdateCartQtyDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity!: number;
}

class ApplyCouponDto {
  @IsString()
  code!: string;
}

class CreateCouponDto {
  @IsString()
  code!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(CouponDiscountType)
  discountType!: CouponDiscountType;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  discountValue!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxDiscount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  minOrderValue?: number;

  @IsString()
  startDate!: string;

  @IsString()
  expiryDate!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  usageLimit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  perUserLimit?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eligibleProductIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eligibleCategoryIds?: string[];
}

@ApiTags('Shopping Cart & Coupons')
@ApiBearerAuth()
@Controller()
export class CartCouponsController {
  constructor(
    private readonly cartService: CartService,
    private readonly couponsService: CouponsService,
  ) {}

  @Get('cart')
  getCart(@CurrentUser() user: AuthenticatedUser) {
    return this.cartService.getCartSummary(user.userId);
  }

  @Post('cart/items')
  addToCart(@CurrentUser() user: AuthenticatedUser, @Body() dto: AddToCartDto) {
    return this.cartService.addItem(user.userId, dto);
  }

  @Patch('cart/items/:id')
  updateQty(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCartQtyDto,
  ) {
    return this.cartService.updateItemQuantity(user.userId, id, dto.quantity);
  }

  @Delete('cart/items/:id')
  removeItem(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.cartService.removeItem(user.userId, id);
  }

  @Post('cart/coupon')
  applyCoupon(@CurrentUser() user: AuthenticatedUser, @Body() dto: ApplyCouponDto) {
    return this.cartService.applyCoupon(user.userId, dto.code);
  }

  @Delete('cart/coupon')
  removeCoupon(@CurrentUser() user: AuthenticatedUser) {
    return this.cartService.removeCoupon(user.userId);
  }

  // Admin Coupon Management
  @RequirePermissions(PERMISSIONS.COUPONS_MANAGE)
  @Get('admin/coupons')
  listCoupons() {
    return this.couponsService.listAdmin();
  }

  @RequirePermissions(PERMISSIONS.COUPONS_MANAGE)
  @Post('admin/coupons')
  createCoupon(@Body() dto: CreateCouponDto) {
    return this.couponsService.create(dto);
  }

  @RequirePermissions(PERMISSIONS.COUPONS_MANAGE)
  @Patch('admin/coupons/:id/status')
  toggleCoupon(@Param('id') id: string, @Body('isActive') isActive: boolean) {
    return this.couponsService.toggleActive(id, Boolean(isActive));
  }

  @RequirePermissions(PERMISSIONS.COUPONS_MANAGE)
  @Delete('admin/coupons/:id')
  deleteCoupon(@Param('id') id: string) {
    return this.couponsService.remove(id);
  }
}
