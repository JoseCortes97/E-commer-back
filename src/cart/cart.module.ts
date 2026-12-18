import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '../products/product.entity';
import { ProductsModule } from '../products/products.module';
import { CartController } from './cart.controller';
import { Cart, CartItem } from './cart.entity';
import { CartService } from './cart.service';

@Module({
  imports: [TypeOrmModule.forFeature([Cart, CartItem, Product]), ProductsModule],
  controllers: [CartController],
  providers: [CartService],
})
export class CartModule {}
