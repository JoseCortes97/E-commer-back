import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { computeUnitPricing } from '../promotions/pricing';
import { ProductResponse } from './dto/products.dto';
import { Product } from './product.entity';

/** Convierte la entidad Product en la respuesta pública (precio final, promos y shareUrl). */
@Injectable()
export class ProductMapper {
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    const front = (config.get<string>('FRONTEND_URL') ?? 'http://localhost:5173').split(',')[0].trim();
    const path = config.get<string>('FRONTEND_PRODUCT_PATH') ?? '/productos';
    this.baseUrl = `${front.replace(/\/+$/, '')}/${path.replace(/^\/+|\/+$/g, '')}`;
  }

  shareUrl(slug: string): string {
    return `${this.baseUrl}/${encodeURIComponent(slug)}`;
  }

  toResponse(p: Product, now: Date = new Date()): ProductResponse {
    const pricing = computeUnitPricing(p.price, p.promotions ?? [], now);
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      price: pricing.basePrice,
      finalPrice: pricing.finalPrice,
      discountPercent: pricing.discountPercent,
      onSale: pricing.onSale,
      promotions: pricing.activePromotions,
      stock: p.stock,
      isAvailable: p.isAvailable,
      canBePurchased: p.isAvailable && p.stock > 0,
      images: p.images ?? [],
      category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : null,
      shareUrl: this.shareUrl(p.slug),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }
}
