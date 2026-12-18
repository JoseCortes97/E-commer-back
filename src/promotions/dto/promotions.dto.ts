import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/common.dto';
import { PromotionType } from '../promotion.entity';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class CreatePromotionDto {
  /** @example Hot Sale tenis */
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  /**
   * PERCENTAGE: `value` = % de descuento (1-100)
   * FIXED_AMOUNT: `value` = monto que se descuenta por unidad
   * BUY_X_PAY_Y: `buyQuantity` unidades por el precio de `payQuantity` (3x2 => 3 y 2)
   */
  @IsEnum(PromotionType)
  type: PromotionType;

  /** Requerido para PERCENTAGE y FIXED_AMOUNT. @example 20 */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  value?: number | null;

  /** Requerido para BUY_X_PAY_Y. @example 3 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2)
  @Max(100)
  buyQuantity?: number | null;

  /** Requerido para BUY_X_PAY_Y; debe ser menor que buyQuantity. @example 2 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  payQuantity?: number | null;

  /** ISO 8601. @example 2026-12-20T00:00:00-06:00 */
  @Type(() => Date)
  @IsDate()
  startsAt: Date;

  /** ISO 8601. @example 2026-12-31T23:59:59-06:00 */
  @Type(() => Date)
  @IsDate()
  endsAt: Date;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Productos a los que aplica la promoción */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  productIds: string[];
}

export class UpdatePromotionDto extends PartialType(CreatePromotionDto) {}

export enum PromotionStatus {
  ACTIVE = 'active',
  SCHEDULED = 'scheduled',
  EXPIRED = 'expired',
  DISABLED = 'disabled',
}

export class PromotionQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PromotionStatus)
  status?: PromotionStatus;

  @IsOptional()
  @IsEnum(PromotionType)
  type?: PromotionType;

  /** Promociones que incluyen este producto */
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class PromotionProductRef {
  id: string;
  name: string;
  slug: string;
  price: number;
}

export class PromotionResponse {
  id: string;
  name: string;
  description: string | null;
  type: PromotionType;
  value: number | null;
  buyQuantity: number | null;
  payQuantity: number | null;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
  status: PromotionStatus;
  label: string;
  products: PromotionProductRef[];
  createdAt: Date;
  updatedAt: Date;
}

export class PaginatedPromotionsResponse {
  data: PromotionResponse[];
  meta: PaginationMeta;
}
