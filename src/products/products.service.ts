import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository, SelectQueryBuilder } from 'typeorm';
import { paginated } from '../common/dto/pagination.dto';
import { escapeLike, uniqueSlug } from '../common/utils/slug';
import { Category } from '../categories/category.entity';
import {
  AdminProductQueryDto,
  CreateProductDto,
  ProductQueryDto,
  ProductResponse,
  ProductSort,
  UpdateProductDto,
} from './dto/products.dto';
import { Product } from './product.entity';
import { ProductMapper } from './product.mapper';

const ACTIVE_PROMO =
  'promo.isActive = true AND promo.startsAt <= :now AND promo.endsAt >= :now';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    private readonly mapper: ProductMapper,
  ) {}

  /** Consulta base: categoría + solo las promociones vigentes. */
  private baseQuery(now: Date): SelectQueryBuilder<Product> {
    return this.products
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.category', 'c')
      .leftJoinAndSelect('p.promotions', 'promo', ACTIVE_PROMO, { now });
  }

  /** Catálogo (público y admin). Los filtros viajan como query params, así que la URL del listado es compartible. */
  async search(query: ProductQueryDto | AdminProductQueryDto, admin = false) {
    const now = new Date();
    const qb = this.baseQuery(now);

    if (admin) {
      const available = (query as AdminProductQueryDto).available;
      if (available !== undefined) qb.andWhere('p.isAvailable = :available', { available });
    } else if (!query.includeUnavailable) {
      qb.andWhere('p.isAvailable = true');
    }

    if (query.q) {
      const q = `%${escapeLike(query.q)}%`;
      qb.andWhere(new Brackets((w) => w.where('p.name ILIKE :q', { q }).orWhere('p.description ILIKE :q', { q })));
    }
    if (query.category) qb.andWhere('c.slug = :category', { category: query.category });
    if (query.minPrice !== undefined) qb.andWhere('p.price >= :minPrice', { minPrice: query.minPrice });
    if (query.maxPrice !== undefined) qb.andWhere('p.price <= :maxPrice', { maxPrice: query.maxPrice });
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw new BadRequestException('minPrice no puede ser mayor que maxPrice');
    }
    if (query.onSale) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM promotion_products pp
                 JOIN promotions pr ON pr.id = pp."promotionId"
                 WHERE pp."productId" = p.id AND pr."isActive" = true
                   AND pr."startsAt" <= :now AND pr."endsAt" >= :now)`,
        { now },
      );
    }

    switch (query.sort) {
      case ProductSort.PRICE_ASC:
        qb.orderBy('p.price', 'ASC');
        break;
      case ProductSort.PRICE_DESC:
        qb.orderBy('p.price', 'DESC');
        break;
      case ProductSort.NAME_ASC:
        qb.orderBy('p.name', 'ASC');
        break;
      default:
        qb.orderBy('p.createdAt', 'DESC');
    }
    qb.addOrderBy('p.id', 'ASC'); // orden estable para la paginación

    const [rows, total] = await qb
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return paginated(rows.map((p) => this.mapper.toResponse(p, now)), total, query.page, query.limit);
  }

  /** Detalle por slug: responde aunque el producto no esté disponible, para que un link compartido no dé 404. */
  async findBySlug(slug: string): Promise<ProductResponse> {
    const now = new Date();
    const product = await this.baseQuery(now).where('p.slug = :slug', { slug }).getOne();
    if (!product) throw new NotFoundException('Producto no encontrado');
    return this.mapper.toResponse(product, now);
  }

  async findById(id: string): Promise<ProductResponse> {
    const now = new Date();
    const product = await this.baseQuery(now).where('p.id = :id', { id }).getOne();
    if (!product) throw new NotFoundException('Producto no encontrado');
    return this.mapper.toResponse(product, now);
  }

  async create(dto: CreateProductDto): Promise<ProductResponse> {
    await this.assertCategory(dto.categoryId);
    const slug = await this.resolveSlug(dto.slug, dto.name);
    const saved = await this.products.save(
      this.products.create({
        name: dto.name,
        slug,
        description: dto.description ?? '',
        price: dto.price,
        stock: dto.stock ?? 0,
        isAvailable: dto.isAvailable ?? true,
        images: dto.images ?? [],
        categoryId: dto.categoryId,
      }),
    );
    return this.findById(saved.id);
  }

  /** El slug NO cambia al renombrar: cambiarlo rompería los links ya compartidos. Solo cambia si se envía explícitamente. */
  async update(id: string, dto: UpdateProductDto): Promise<ProductResponse> {
    const product = await this.products.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Producto no encontrado');

    if (dto.categoryId && dto.categoryId !== product.categoryId) {
      await this.assertCategory(dto.categoryId);
      product.categoryId = dto.categoryId;
    }
    if (dto.slug && dto.slug !== product.slug) product.slug = await this.resolveSlug(dto.slug, dto.slug, id);
    if (dto.name !== undefined) product.name = dto.name;
    if (dto.description !== undefined) product.description = dto.description;
    if (dto.price !== undefined) product.price = dto.price;
    if (dto.stock !== undefined) product.stock = dto.stock;
    if (dto.isAvailable !== undefined) product.isAvailable = dto.isAvailable;
    if (dto.images !== undefined) product.images = dto.images;

    // Evita que TypeORM intente guardar la relación cargada con un id viejo
    delete (product as Partial<Product>).category;
    await this.products.save(product);
    return this.findById(id);
  }

  async setAvailability(id: string, isAvailable: boolean): Promise<ProductResponse> {
    const result = await this.products.update(id, { isAvailable });
    if (!result.affected) throw new NotFoundException('Producto no encontrado');
    return this.findById(id);
  }

  /** Elimina definitivamente; también lo quita de carritos, favoritos y promociones. */
  async remove(id: string): Promise<void> {
    const result = await this.products.delete(id);
    if (!result.affected) throw new NotFoundException('Producto no encontrado');
  }

  private async assertCategory(categoryId: string) {
    if (!(await this.categories.exists({ where: { id: categoryId } }))) {
      throw new BadRequestException('La categoría indicada no existe');
    }
  }

  private async resolveSlug(requested: string | undefined, name: string, selfId?: string) {
    if (requested) {
      const taken = await this.products.findOne({ where: { slug: requested } });
      if (taken && taken.id !== selfId) throw new ConflictException('Ese slug ya está en uso');
      return requested;
    }
    return uniqueSlug(name, (s) => this.products.exists({ where: { slug: s } }));
  }
}
