import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto, ToBoolean } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/common.dto';
import { SLUG_RULE } from '../../categories/dto/categories.dto';
import { PromotionType } from '../../promotions/promotion.entity';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export enum ProductSort {
  NEWEST = 'newest',
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
  NAME_ASC = 'name_asc',
}

export class ProductQueryDto extends PaginationQueryDto {
  /** Texto a buscar en nombre y descripción. @example tenis */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** Slug de la categoría. @example calzado */
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  /** Solo productos con alguna promoción vigente */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  onSale?: boolean;

  @IsOptional()
  @IsEnum(ProductSort)
  sort: ProductSort = ProductSort.NEWEST;

  /** Público: incluir productos no disponibles (por defecto false) */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  includeUnavailable?: boolean;
}

export class AdminProductQueryDto extends ProductQueryDto {
  /** Filtra por disponibilidad. Si se omite, devuelve todos. */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  available?: boolean;
}

export class CreateProductDto {
  /** @example Tenis Runner Azul */
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  /** Opcional; si no se envía se genera desde el nombre. @example tenis-runner-azul */
  @IsOptional()
  @Matches(SLUG_RULE, { message: 'Slug inválido: usa minúsculas, números y guiones' })
  @MaxLength(140)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string;

  /** Precio en moneda local con hasta 2 decimales. @example 1299.9 */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99_999_999)
  price: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  /** URLs públicas de imágenes (la primera es la principal) */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { each: true, message: 'Cada imagen debe ser una URL http(s) válida' })
  images?: string[];

  @IsUUID()
  categoryId: string;
}

export class UpdateProductDto extends PartialType(CreateProductDto) {}

export class SetAvailabilityDto {
  @IsBoolean()
  isAvailable: boolean;
}

export class PromotionSummaryDto {
  id: string;
  name: string;
  type: PromotionType;
  /** Texto listo para mostrar: "20% OFF", "-$50.00", "3x2" */
  label: string;
  endsAt: Date;
}

export class ProductCategoryRef {
  id: string;
  name: string;
  slug: string;
}

export class ProductResponse {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Precio base */
  price: number;
  /** Precio con la mejor promoción de precio vigente */
  finalPrice: number;
  discountPercent: number;
  onSale: boolean;
  promotions: PromotionSummaryDto[];
  stock: number;
  isAvailable: boolean;
  /** isAvailable && stock > 0 */
  canBePurchased: boolean;
  images: string[];
  category: ProductCategoryRef | null;
  /** URL pública del producto en el frontend, lista para compartir */
  shareUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

export class PaginatedProductsResponse {
  data: ProductResponse[];
  meta: PaginationMeta;
}
