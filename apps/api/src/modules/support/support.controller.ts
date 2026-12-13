import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TicketCategory, TicketPriority, TicketStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
  SkipCsrf,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { SupportService } from './support.service';

class CreateSupportDto {
  @IsOptional()
  @IsString()
  guestName?: string;

  @IsOptional()
  @IsString()
  guestEmail?: string;

  @IsOptional()
  @IsString()
  guestMobile?: string;

  @IsOptional()
  @IsString()
  orderId?: string;

  @IsOptional()
  @IsEnum(TicketCategory)
  category?: TicketCategory;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsString()
  subject!: string;

  @IsString()
  message!: string;
}

class AdminReplyDto {
  @IsString()
  message!: string;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;
}

@ApiTags('Customer Support')
@Controller()
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Public()
  @SkipCsrf()
  @Post('support/tickets')
  createTicket(@CurrentUser() user: AuthenticatedUser | undefined, @Body() dto: CreateSupportDto) {
    return this.supportService.createTicketOrEnquiry(user?.userId, dto);
  }

  @ApiBearerAuth()
  @Get('support/tickets/me')
  myTickets(@CurrentUser() user: AuthenticatedUser) {
    return this.supportService.listCustomerTickets(user.userId);
  }

  @ApiBearerAuth()
  @Post('support/tickets/:id/reply')
  replyCustomer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body('message') message: string,
  ) {
    return this.supportService.replyCustomer(user.userId, id, message);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SUPPORT_MANAGE)
  @Get('admin/support/tickets')
  listAdmin(@Query() query: PaginationQueryDto, @Query('status') status?: TicketStatus) {
    return this.supportService.listAdminTickets(query.page, query.limit, status);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SUPPORT_MANAGE)
  @Patch('admin/support/tickets/:id/reply')
  replyAdmin(
    @Param('id') id: string,
    @Body() dto: AdminReplyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.supportService.replyAdmin(id, dto, user.adminId!, user.email);
  }
}
