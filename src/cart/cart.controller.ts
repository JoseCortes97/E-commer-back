import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/dto/common.dto';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { CartService } from './cart.service';
import { AddCartItemDto, CartResponse, UpdateCartItemDto } from './dto/cart.dto';

/** Todas las operaciones devuelven el carrito completo y recalculado. */
@ApiTags('Carrito')
@ApiBearerAuth()
@ApiErrors(400, 401, 404, 409)
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  /** Carrito con precios, promociones aplicadas y estado de cada línea. */
  @Get()
  get(@CurrentUser('id') userId: string): Promise<CartResponse> {
    return this.cart.getCart(userId);
  }

  /** Agrega un producto (si ya existe, suma la cantidad). */
  @Post('items')
  add(@CurrentUser('id') userId: string, @Body() dto: AddCartItemDto): Promise<CartResponse> {
    return this.cart.addItem(userId, dto);
  }

  /** Cambia la cantidad de una línea. */
  @Patch('items/:productId')
  update(
    @CurrentUser('id') userId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: UpdateCartItemDto,
  ): Promise<CartResponse> {
    return this.cart.updateItem(userId, productId, dto.quantity);
  }

  /** Quita un producto del carrito. */
  @Delete('items/:productId')
  remove(
    @CurrentUser('id') userId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ): Promise<CartResponse> {
    return this.cart.removeItem(userId, productId);
  }

  /** Quita las líneas no disponibles o agotadas y ajusta cantidades al stock actual. */
  @Post('sync')
  sync(@CurrentUser('id') userId: string): Promise<CartResponse> {
    return this.cart.sync(userId);
  }

  /** Vacía el carrito. */
  @Delete()
  clear(@CurrentUser('id') userId: string): Promise<CartResponse> {
    return this.cart.clear(userId);
  }
}
