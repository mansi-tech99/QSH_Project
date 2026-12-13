import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StockMovementType } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class AdjustInventoryDto {
  @ApiProperty({ enum: [StockMovementType.STOCK_IN, StockMovementType.STOCK_OUT, StockMovementType.ADJUSTMENT] })
  @IsEnum(StockMovementType)
  movementType!: StockMovementType;

  @ApiProperty({ description: 'Positive quantity for stock-in/out, or target/delta for adjustment' })
  @IsInt()
  @Min(0)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;
}
