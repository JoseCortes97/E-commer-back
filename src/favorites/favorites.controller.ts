import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/dto/common.dto';
import { FavoriteAddedResponse } from './favorites.dto';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { ProductResponse } from '../products/dto/products.dto';
import { FavoritesService } from './favorites.service';

@ApiTags('Favoritos')
@ApiBearerAuth()
@ApiErrors(400, 401, 404)
@Controller('me/favorites')
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  /** Productos favoritos del usuario, del más reciente al más antiguo. */
  @Get()
  list(@CurrentUser('id') userId: string): Promise<ProductResponse[]> {
    return this.favorites.list(userId);
  }

  /** Solo los ids de los favoritos (para marcar el corazón en listados). */
  @Get('ids')
  ids(@CurrentUser('id') userId: string): Promise<string[]> {
    return this.favorites.ids(userId);
  }

  /** Marca un producto como favorito (idempotente). */
  @Put(':productId')
  add(@CurrentUser('id') userId: string, @Param('productId', ParseUUIDPipe) productId: string): Promise<FavoriteAddedResponse> {
    return this.favorites.add(userId, productId);
  }

  /** Quita un producto de favoritos (idempotente). */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':productId')
  remove(@CurrentUser('id') userId: string, @Param('productId', ParseUUIDPipe) productId: string): Promise<void> {
    return this.favorites.remove(userId, productId);
  }
}
