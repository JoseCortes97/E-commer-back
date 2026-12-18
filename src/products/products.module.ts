import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from '../categories/category.entity';
import { Product } from './product.entity';
import { ProductMapper } from './product.mapper';
import { AdminProductsController, ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [TypeOrmModule.forFeature([Product, Category])],
  controllers: [ProductsController, AdminProductsController],
  providers: [ProductsService, ProductMapper],
  exports: [ProductMapper],
})
export class ProductsModule {}
