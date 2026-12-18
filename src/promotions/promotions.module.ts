import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '../products/product.entity';
import { Promotion } from './promotion.entity';
import { AdminPromotionsController } from './promotions.controller';
import { PromotionsService } from './promotions.service';

@Module({
  imports: [TypeOrmModule.forFeature([Promotion, Product])],
  controllers: [AdminPromotionsController],
  providers: [PromotionsService],
})
export class PromotionsModule {}
