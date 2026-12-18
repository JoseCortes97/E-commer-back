import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
export const SLUG_RULE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class CreateCategoryDto {
  /** @example Calzado */
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  /** Opcional; si no se envía se genera a partir del nombre. @example calzado */
  @IsOptional()
  @Matches(SLUG_RULE, { message: 'Slug inválido: usa minúsculas, números y guiones' })
  @MaxLength(140)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}

export class CategoryResponse {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** Productos disponibles en la categoría */
  productCount: number;
}
