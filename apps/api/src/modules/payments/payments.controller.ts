import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PaymentMethod, PaymentStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { Request } from 'express';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
  SkipCsrf,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PaymentsService } from './payments.service';

class CreatePaymentOrderDto {
  @IsString()
  orderId!: string;

  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

class VerifyPaymentDto {
  @IsString()
  orderId!: string;

  @IsString()
  razorpayOrderId!: string;

  @IsString()
  razorpayPaymentId!: string;

  @IsString()
  razorpaySignature!: string;
}

class FailPaymentDto {
  @IsString()
  orderId!: string;

  @IsString()
  reason!: string;
}

@ApiTags('Payments')
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @ApiBearerAuth()
  @Post('payments/create-order')
  createOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePaymentOrderDto,
    @Headers('idempotency-key') headerKey?: string,
  ) {
    const idempotencyKey =
      dto.idempotencyKey || headerKey || `pay_${dto.orderId}_${user.userId}`;
    return this.paymentsService.createPaymentOrder({
      orderId: dto.orderId,
      userId: user.userId,
      method: dto.method,
      idempotencyKey,
    });
  }

  @ApiBearerAuth()
  @Post('payments/verify')
  verify(@CurrentUser() user: AuthenticatedUser, @Body() dto: VerifyPaymentDto) {
    return this.paymentsService.verifyRazorpayPayment(user.userId, dto);
  }

  @ApiBearerAuth()
  @Post('payments/fail')
  markFailed(@CurrentUser() user: AuthenticatedUser, @Body() dto: FailPaymentDto) {
    return this.paymentsService.markPaymentFailed(user.userId, dto.orderId, dto.reason);
  }

  @ApiBearerAuth()
  @Post('payments/sandbox-simulate-sign')
  sandboxSign(@Body() body: { razorpayOrderId: string; razorpayPaymentId: string }) {
    return {
      signature: this.paymentsService.generateSandboxSignature(
        body.razorpayOrderId,
        body.razorpayPaymentId,
      ),
    };
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('payments/webhook/razorpay')
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature: string,
    @Body() body: Record<string, unknown>,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    return this.paymentsService.handleRazorpayWebhook(rawBody, signature, body);
  }

  @ApiBearerAuth()
  @Get('payments/me')
  myPayments(@CurrentUser() user: AuthenticatedUser) {
    return this.paymentsService.getMyPaymentHistory(user.userId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  @Get('admin/payments')
  listAdmin(
    @Query() query: PaginationQueryDto,
    @Query('status') status?: PaymentStatus,
    @Query('method') method?: PaymentMethod,
  ) {
    return this.paymentsService.listAdminPayments({
      page: query.page,
      limit: query.limit,
      status,
      method,
    });
  }
}
