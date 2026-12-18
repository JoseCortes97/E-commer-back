import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Product } from '../products/product.entity';
import { decimalTransformer } from '../common/transformers/decimal.transformer';

export enum PromotionType {
  /** value = porcentaje (1-100) sobre el precio unitario */
  PERCENTAGE = 'PERCENTAGE',
  /** value = monto fijo descontado al precio unitario */
  FIXED_AMOUNT = 'FIXED_AMOUNT',
  /** Lleva `buyQuantity`, paga `payQuantity` (3x2 => buy 3, pay 2) */
  BUY_X_PAY_Y = 'BUY_X_PAY_Y',
}

@Entity('promotions')
export class Promotion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: PromotionType })
  type: PromotionType;

  @Column({
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  value: number | null;

  @Column({ type: 'int', nullable: true })
  buyQuantity: number | null;

  @Column({ type: 'int', nullable: true })
  payQuantity: number | null;

  @Column({ type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  /** Interruptor manual: una promo inactiva no aplica aunque esté en fechas */
  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ManyToMany(() => Product, (p) => p.promotions, { onDelete: 'CASCADE' })
  @JoinTable({
    name: 'promotion_products',
    joinColumn: { name: 'promotionId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'productId', referencedColumnName: 'id' },
  })
  products: Product[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
