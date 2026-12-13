import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReviewModerationStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PERMISSIONS } from '@qsh/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ReviewsService } from './reviews.service';

class SubmitReviewDto {
  @IsString()
  productId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  title?: string;

  @IsString()
  comment!: string;
}

class ModerateReviewDto {
  @IsEnum(ReviewModerationStatus)
  status!: ReviewModerationStatus;

  @IsOptional()
  @IsString()
  note?: string;
}

@ApiTags('Reviews & Ratings')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews')
  listForProduct(
    @Param('productId') productId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.reviewsService.listForProduct(productId, query.page, query.limit);
  }

  @ApiBearerAuth()
  @Get('reviews/me')
  listMyReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.reviewsService.listMyReviews(user.userId);
  }

  @ApiBearerAuth()
  @Post('reviews')
  submitReview(@CurrentUser() user: AuthenticatedUser, @Body() dto: SubmitReviewDto) {
    return this.reviewsService.upsertVerifiedReview(user.userId, dto);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @Get('admin/reviews')
  listAdmin(
    @Query() query: PaginationQueryDto,
    @Query('status') status?: ReviewModerationStatus,
  ) {
    return this.reviewsService.listAdmin(query.page, query.limit, status);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @Patch('admin/reviews/:id/moderate')
  moderate(
    @Param('id') id: string,
    @Body() dto: ModerateReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.moderate(id, dto.status, dto.note, user.adminId!, user.email);
  }
}
