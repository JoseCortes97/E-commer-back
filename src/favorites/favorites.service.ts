import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../products/product.entity';
import { ProductMapper } from '../products/product.mapper';
import { ProductResponse } from '../products/dto/products.dto';
import { Favorite } from './favorite.entity';

const ACTIVE_PROMO = 'promo.isActive = true AND promo.startsAt <= :now AND promo.endsAt >= :now';

@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(Favorite) private readonly favorites: Repository<Favorite>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly mapper: ProductMapper,
  ) {}

  /** Favoritos con datos completos del producto (incluye los no disponibles, para que el usuario lo vea). */
  async list(userId: string): Promise<ProductResponse[]> {
    const now = new Date();
    const rows = await this.favorites
      .createQueryBuilder('f')
      .innerJoinAndSelect('f.product', 'p')
      .leftJoinAndSelect('p.category', 'c')
      .leftJoinAndSelect('p.promotions', 'promo', ACTIVE_PROMO, { now })
      .where('f.userId = :userId', { userId })
      .orderBy('f.createdAt', 'DESC')
      .getMany();
    return rows.map((f) => this.mapper.toResponse(f.product, now));
  }

  /** Solo los ids, para pintar el corazón en el catálogo sin pedir todo. */
  async ids(userId: string): Promise<string[]> {
    const rows = await this.favorites.find({ where: { userId }, select: { productId: true } });
    return rows.map((r) => r.productId);
  }

  /** Idempotente: agregar dos veces no da error. */
  async add(userId: string, productId: string): Promise<{ productId: string; isFavorite: true }> {
    if (!(await this.products.exists({ where: { id: productId } }))) {
      throw new NotFoundException('Producto no encontrado');
    }
    await this.favorites
      .createQueryBuilder()
      .insert()
      .into(Favorite)
      .values({ userId, productId })
      .orIgnore()
      .execute();
    return { productId, isFavorite: true };
  }

  /** Idempotente: quitar uno que no está tampoco da error. */
  async remove(userId: string, productId: string): Promise<void> {
    await this.favorites.delete({ userId, productId });
  }
}
