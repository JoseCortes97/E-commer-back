import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { uniqueSlug } from '../common/utils/slug';
import { Product } from '../products/product.entity';
import { Category } from './category.entity';
import { CategoryResponse, CreateCategoryDto, UpdateCategoryDto } from './dto/categories.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
  ) {}

  /** Lista categorías con el conteo de productos (disponibles o todos, según el caso). */
  async list(onlyAvailableCount = true, filter?: { slug?: string; id?: string }): Promise<CategoryResponse[]> {
    const qb = this.categories
      .createQueryBuilder('c')
      .leftJoin('c.products', 'p', onlyAvailableCount ? 'p.isAvailable = true' : '1=1')
      .select(['c.id AS id', 'c.name AS name', 'c.slug AS slug', 'c.description AS description'])
      .addSelect('COUNT(p.id)::int', 'productCount')
      .groupBy('c.id')
      .orderBy('c.name', 'ASC');
    if (filter?.slug) qb.where('c.slug = :slug', { slug: filter.slug });
    if (filter?.id) qb.where('c.id = :id', { id: filter.id });
    return qb.getRawMany();
  }

  async findBySlug(slug: string): Promise<CategoryResponse> {
    const [found] = await this.list(true, { slug });
    if (!found) throw new NotFoundException('Categoría no encontrada');
    return found;
  }

  private async findById(id: string): Promise<CategoryResponse> {
    const [found] = await this.list(false, { id });
    if (!found) throw new NotFoundException('Categoría no encontrada');
    return found;
  }

  async create(dto: CreateCategoryDto): Promise<CategoryResponse> {
    const slug = await this.resolveSlug(dto.slug, dto.name);
    const saved = await this.categories.save(
      this.categories.create({ name: dto.name, slug, description: dto.description ?? null }),
    );
    return this.findById(saved.id);
  }

  /** El slug NO cambia al renombrar (para no romper URLs compartidas); solo si se envía explícitamente. */
  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryResponse> {
    const cat = await this.categories.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('Categoría no encontrada');
    if (dto.slug && dto.slug !== cat.slug) cat.slug = await this.resolveSlug(dto.slug, dto.slug, id);
    if (dto.name !== undefined) cat.name = dto.name;
    if (dto.description !== undefined) cat.description = dto.description ?? null;
    await this.categories.save(cat);
    return this.findById(id);
  }

  async remove(id: string): Promise<void> {
    const cat = await this.categories.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('Categoría no encontrada');
    const count = await this.products.count({ where: { categoryId: id } });
    if (count > 0) {
      throw new ConflictException(
        `La categoría tiene ${count} producto(s). Muévelos a otra categoría antes de eliminarla`,
      );
    }
    await this.categories.delete(id);
  }

  private async resolveSlug(requested: string | undefined, name: string, selfId?: string) {
    if (requested) {
      const taken = await this.categories.findOne({ where: { slug: requested } });
      if (taken && taken.id !== selfId) throw new ConflictException('Ese slug ya está en uso');
      return requested;
    }
    return uniqueSlug(name, (s) => this.categories.exists({ where: { slug: s } }));
  }
}
