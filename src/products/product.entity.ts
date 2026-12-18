import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Category } from '../categories/category.entity';
import { Promotion } from '../promotions/promotion.entity';
import { decimalTransformer } from '../common/transformers/decimal.transformer';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Identificador legible y estable para URLs compartibles */
  @Column({ type: 'varchar', length: 140, unique: true })
  slug: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'numeric', precision: 10, scale: 2, transformer: decimalTransformer })
  price: number;

  @Column({ type: 'int', default: 0 })
  stock: number;

  /** El admin puede marcar el producto como no disponible sin borrarlo */
  @Column({ type: 'boolean', default: true })
  isAvailable: boolean;

  /** URLs externas de imágenes; la primera es la principal */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  images: string[];

  @Index()
  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (c) => c.products, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @ManyToMany(() => Promotion, (p) => p.products, { onDelete: 'CASCADE' })
  promotions: Promotion[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
