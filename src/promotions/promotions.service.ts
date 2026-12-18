import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { paginated } from '../common/dto/pagination.dto';
import { escapeLike } from '../common/utils/slug';
import { Product } from '../products/product.entity';
import {
  CreatePromotionDto,
  PromotionQueryDto,
  PromotionResponse,
  PromotionStatus,
  UpdatePromotionDto,
} from './dto/promotions.dto';
import { promotionLabel } from './pricing';
import { Promotion, PromotionType } from './promotion.entity';

function statusOf(p: Promotion, now = new Date()): PromotionStatus {
  if (!p.isActive) return PromotionStatus.DISABLED;
  if (now < p.startsAt) return PromotionStatus.SCHEDULED;
  if (now > p.endsAt) return PromotionStatus.EXPIRED;
  return PromotionStatus.ACTIVE;
}

@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(Promotion) private readonly promotions: Repository<Promotion>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
  ) {}

  private toResponse(p: Promotion, now = new Date()): PromotionResponse {
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      type: p.type,
      value: p.value,
      buyQuantity: p.buyQuantity,
      payQuantity: p.payQuantity,
      startsAt: p.startsAt,
      endsAt: p.endsAt,
      isActive: p.isActive,
      status: statusOf(p, now),
      label: promotionLabel(p),
      products: (p.products ?? []).map((x) => ({ id: x.id, name: x.name, slug: x.slug, price: x.price })),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }

  async list(query: PromotionQueryDto) {
    const now = new Date();
    const qb = this.promotions.createQueryBuilder('pr').leftJoinAndSelect('pr.products', 'p');

    switch (query.status) {
      case PromotionStatus.ACTIVE:
        qb.andWhere('pr.isActive = true AND pr.startsAt <= :now AND pr.endsAt >= :now', { now });
        break;
      case PromotionStatus.SCHEDULED:
        qb.andWhere('pr.isActive = true AND pr.startsAt > :now', { now });
        break;
      case PromotionStatus.EXPIRED:
        qb.andWhere('pr.isActive = true AND pr.endsAt < :now', { now });
        break;
      case PromotionStatus.DISABLED:
        qb.andWhere('pr.isActive = false');
        break;
    }
    if (query.type) qb.andWhere('pr.type = :type', { type: query.type });
    if (query.q) qb.andWhere('pr.name ILIKE :q', { q: `%${escapeLike(query.q)}%` });
    if (query.productId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM promotion_products pp WHERE pp."promotionId" = pr.id AND pp."productId" = :productId)',
        { productId: query.productId },
      );
    }

    const [rows, total] = await qb
      .orderBy('pr.startsAt', 'DESC')
      .addOrderBy('pr.id', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return paginated(rows.map((r) => this.toResponse(r, now)), total, query.page, query.limit);
  }

  async findOne(id: string): Promise<PromotionResponse> {
    const promo = await this.promotions.findOne({ where: { id }, relations: { products: true } });
    if (!promo) throw new NotFoundException('Promoción no encontrada');
    return this.toResponse(promo);
  }

  async create(dto: CreatePromotionDto): Promise<PromotionResponse> {
    const promo = this.promotions.create({
      name: dto.name,
      description: dto.description ?? null,
      type: dto.type,
      value: dto.value ?? null,
      buyQuantity: dto.buyQuantity ?? null,
      payQuantity: dto.payQuantity ?? null,
      startsAt: dto.startsAt,
      endsAt: dto.endsAt,
      isActive: dto.isActive ?? true,
    });
    this.normalizeAndValidate(promo);
    promo.products = await this.loadProducts(dto.productIds);
    const saved = await this.promotions.save(promo);
    return this.findOne(saved.id);
  }

  async update(id: string, dto: UpdatePromotionDto): Promise<PromotionResponse> {
    const promo = await this.promotions.findOne({ where: { id }, relations: { products: true } });
    if (!promo) throw new NotFoundException('Promoción no encontrada');

    if (dto.name !== undefined) promo.name = dto.name;
    if (dto.description !== undefined) promo.description = dto.description ?? null;
    if (dto.type !== undefined) promo.type = dto.type;
    if (dto.value !== undefined) promo.value = dto.value;
    if (dto.buyQuantity !== undefined) promo.buyQuantity = dto.buyQuantity;
    if (dto.payQuantity !== undefined) promo.payQuantity = dto.payQuantity;
    if (dto.startsAt !== undefined) promo.startsAt = dto.startsAt;
    if (dto.endsAt !== undefined) promo.endsAt = dto.endsAt;
    if (dto.isActive !== undefined) promo.isActive = dto.isActive;
    this.normalizeAndValidate(promo);
    if (dto.productIds !== undefined) promo.products = await this.loadProducts(dto.productIds);

    await this.promotions.save(promo);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const result = await this.promotions.delete(id);
    if (!result.affected) throw new NotFoundException('Promoción no encontrada');
  }

  /** Valida la combinación tipo/campos y limpia los campos que no aplican al tipo. */
  private normalizeAndValidate(p: Promotion) {
    if (!(p.startsAt < p.endsAt)) {
      throw new BadRequestException('endsAt debe ser posterior a startsAt');
    }
    switch (p.type) {
      case PromotionType.PERCENTAGE:
        if (p.value == null || p.value <= 0 || p.value > 100) {
          throw new BadRequestException('Para PERCENTAGE, value debe estar entre 0.01 y 100');
        }
        p.buyQuantity = null;
        p.payQuantity = null;
        break;
      case PromotionType.FIXED_AMOUNT:
        if (p.value == null || p.value <= 0) {
          throw new BadRequestException('Para FIXED_AMOUNT, value debe ser mayor a 0');
        }
        p.buyQuantity = null;
        p.payQuantity = null;
        break;
      case PromotionType.BUY_X_PAY_Y:
        if (!p.buyQuantity || !p.payQuantity || p.payQuantity >= p.buyQuantity) {
          throw new BadRequestException(
            'Para BUY_X_PAY_Y, buyQuantity y payQuantity son obligatorios y payQuantity debe ser menor (ej. 3x2)',
          );
        }
        p.value = null;
        break;
    }
  }

  private async loadProducts(ids: string[]): Promise<Product[]> {
    const unique = [...new Set(ids)];
    const found = await this.products.find({ where: { id: In(unique) } });
    if (found.length !== unique.length) {
      const missing = unique.filter((id) => !found.some((p) => p.id === id));
      throw new BadRequestException(`Productos inexistentes: ${missing.join(', ')}`);
    }
    return found;
  }
}
