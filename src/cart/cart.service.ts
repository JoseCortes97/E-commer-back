import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../products/product.entity';
import { ProductMapper } from '../products/product.mapper';
import { computeLinePricing, fromCents, toCents } from '../promotions/pricing';
import { Cart, CartItem } from './cart.entity';
import {
  AddCartItemDto,
  CartItemResponse,
  CartItemStatus,
  CartResponse,
  MAX_QTY_PER_ITEM,
} from './dto/cart.dto';

const ACTIVE_PROMO = 'promo.isActive = true AND promo.startsAt <= :now AND promo.endsAt >= :now';

function statusOf(item: CartItem): CartItemStatus {
  const p = item.product;
  if (!p.isAvailable) return CartItemStatus.UNAVAILABLE;
  if (p.stock <= 0) return CartItemStatus.OUT_OF_STOCK;
  if (item.quantity > p.stock) return CartItemStatus.INSUFFICIENT_STOCK;
  return CartItemStatus.OK;
}

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart) private readonly carts: Repository<Cart>,
    @InjectRepository(CartItem) private readonly items: Repository<CartItem>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly mapper: ProductMapper,
  ) {}

  private async getOrCreateCart(userId: string): Promise<Cart> {
    const existing = await this.carts.findOne({ where: { userId } });
    if (existing) return existing;
    // ON CONFLICT evita duplicados si llegan dos peticiones simultáneas del mismo usuario
    await this.carts
      .createQueryBuilder()
      .insert()
      .into(Cart)
      .values({ userId })
      .orIgnore()
      .execute();
    return this.carts.findOneOrFail({ where: { userId } });
  }

  /** Marca el carrito como modificado (el updatedAt sirve al front para sincronizar). */
  private touch(cartId: string) {
    return this.carts.update(cartId, { updatedAt: new Date() });
  }

  async getCart(userId: string): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId);
    const now = new Date();
    const items = await this.items
      .createQueryBuilder('i')
      .innerJoinAndSelect('i.product', 'p')
      .leftJoinAndSelect('p.category', 'c')
      .leftJoinAndSelect('p.promotions', 'promo', ACTIVE_PROMO, { now })
      .where('i.cartId = :cartId', { cartId: cart.id })
      .orderBy('i.createdAt', 'ASC')
      .getMany();

    let units = 0;
    let subtotalCents = 0;
    let totalCents = 0;
    let hasIssues = false;

    const lines: CartItemResponse[] = items.map((item) => {
      const p = item.product;
      const status = statusOf(item);
      const purchasable = status === CartItemStatus.OK;
      const pricing = computeLinePricing(p.price, item.quantity, p.promotions ?? [], now);

      if (purchasable) {
        units += item.quantity;
        subtotalCents += toCents(pricing.subtotal);
        totalCents += toCents(pricing.total);
      } else {
        hasIssues = true;
      }

      return {
        productId: p.id,
        name: p.name,
        slug: p.slug,
        image: p.images?.[0] ?? null,
        category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : null,
        quantity: item.quantity,
        status,
        purchasable,
        availableStock: p.isAvailable ? p.stock : 0,
        unitPrice: pricing.unitPrice,
        subtotal: pricing.subtotal,
        discount: pricing.discount,
        total: pricing.total,
        appliedPromotion: pricing.appliedPromotion,
        shareUrl: this.mapper.shareUrl(p.slug),
      };
    });

    return {
      id: cart.id,
      items: lines,
      summary: {
        itemsCount: units,
        subtotal: fromCents(subtotalCents),
        discount: fromCents(subtotalCents - totalCents),
        total: fromCents(totalCents),
        hasIssues,
      },
      updatedAt: cart.updatedAt,
    };
  }

  async addItem(userId: string, dto: AddCartItemDto): Promise<CartResponse> {
    const product = await this.products.findOne({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException('Producto no encontrado');
    if (!product.isAvailable) throw new ConflictException('El producto no está disponible');

    const cart = await this.getOrCreateCart(userId);
    const existing = await this.items.findOne({ where: { cartId: cart.id, productId: product.id } });
    const newQty = (existing?.quantity ?? 0) + dto.quantity;

    if (newQty > MAX_QTY_PER_ITEM) {
      throw new BadRequestException(`Máximo ${MAX_QTY_PER_ITEM} unidades por producto`);
    }
    this.assertStock(product, newQty);

    if (existing) {
      existing.quantity = newQty;
      await this.items.save(existing);
    } else {
      await this.items.save(this.items.create({ cartId: cart.id, productId: product.id, quantity: newQty }));
    }
    await this.touch(cart.id);
    return this.getCart(userId);
  }

  async updateItem(userId: string, productId: string, quantity: number): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.items.findOne({
      where: { cartId: cart.id, productId },
      relations: { product: true },
    });
    if (!item) throw new NotFoundException('El producto no está en el carrito');
    if (!item.product.isAvailable) {
      throw new ConflictException('El producto ya no está disponible; quítalo del carrito');
    }
    this.assertStock(item.product, quantity);

    item.quantity = quantity;
    delete (item as Partial<CartItem>).product;
    await this.items.save(item);
    await this.touch(cart.id);
    return this.getCart(userId);
  }

  async removeItem(userId: string, productId: string): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId);
    const result = await this.items.delete({ cartId: cart.id, productId });
    if (!result.affected) throw new NotFoundException('El producto no está en el carrito');
    await this.touch(cart.id);
    return this.getCart(userId);
  }

  async clear(userId: string): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId);
    await this.items.delete({ cartId: cart.id });
    await this.touch(cart.id);
    return this.getCart(userId);
  }

  /**
   * Deja el carrito listo para comprar: quita las líneas no disponibles o sin stock
   * y baja al stock actual las que piden más de lo que hay.
   */
  async sync(userId: string): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId);
    const items = await this.items.find({ where: { cartId: cart.id }, relations: { product: true } });

    for (const item of items) {
      const status = statusOf(item);
      if (status === CartItemStatus.UNAVAILABLE || status === CartItemStatus.OUT_OF_STOCK) {
        await this.items.delete(item.id);
      } else if (status === CartItemStatus.INSUFFICIENT_STOCK) {
        await this.items.update(item.id, { quantity: item.product.stock });
      }
    }
    await this.touch(cart.id);
    return this.getCart(userId);
  }

  private assertStock(product: Product, quantity: number) {
    if (product.stock <= 0) throw new ConflictException('Producto agotado');
    if (quantity > product.stock) {
      throw new BadRequestException(`Stock insuficiente: solo hay ${product.stock} unidad(es)`);
    }
  }
}
