import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { ProductCategoryRef, PromotionSummaryDto } from '../../products/dto/products.dto';

export const MAX_QTY_PER_ITEM = 99;

export class AddCartItemDto {
  @IsUUID()
  productId: string;

  /** Unidades a sumar (si el producto ya está en el carrito, se acumulan). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_QTY_PER_ITEM)
  quantity: number = 1;
}

export class UpdateCartItemDto {
  /** Cantidad final de la línea */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_QTY_PER_ITEM)
  quantity: number;
}

export enum CartItemStatus {
  /** Se puede comprar */
  OK = 'OK',
  /** El admin marcó el producto como no disponible */
  UNAVAILABLE = 'UNAVAILABLE',
  /** Stock en cero */
  OUT_OF_STOCK = 'OUT_OF_STOCK',
  /** Hay stock, pero menos de lo que pide la línea */
  INSUFFICIENT_STOCK = 'INSUFFICIENT_STOCK',
}

export class CartItemResponse {
  productId: string;
  name: string;
  slug: string;
  image: string | null;
  category: ProductCategoryRef | null;
  quantity: number;
  status: CartItemStatus;
  /** Solo las líneas purchasable suman al total */
  purchasable: boolean;
  /** Stock disponible actual (para ajustar la cantidad en el front) */
  availableStock: number;
  unitPrice: number;
  subtotal: number;
  discount: number;
  total: number;
  appliedPromotion: PromotionSummaryDto | null;
  shareUrl: string;
}

export class CartSummary {
  /** Unidades que sí se pueden comprar */
  itemsCount: number;
  subtotal: number;
  discount: number;
  total: number;
  /** true si alguna línea no es comprable (no disponible o sin stock suficiente) */
  hasIssues: boolean;
}

export class CartResponse {
  id: string;
  items: CartItemResponse[];
  summary: CartSummary;
  updatedAt: Date;
}
