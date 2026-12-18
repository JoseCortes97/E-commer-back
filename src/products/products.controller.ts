import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/dto/common.dto';
import { Public, Roles } from '../common/decorators/auth.decorators';
import { Role } from '../users/user.entity';
import {
  AdminProductQueryDto,
  CreateProductDto,
  PaginatedProductsResponse,
  ProductQueryDto,
  ProductResponse,
  SetAvailabilityDto,
  UpdateProductDto,
} from './dto/products.dto';
import { ProductsService } from './products.service';

@ApiTags('Catálogo')
@ApiErrors(400, 404, 429)
@Public()
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  /**
   * Listado paginado con búsqueda (nombre y descripción), filtro por categoría, rango de precio,
   * promociones y orden. Ej: /products?category=calzado&q=azul&sort=price_asc&page=1
   */
  @Get()
  list(@Query() query: ProductQueryDto): Promise<PaginatedProductsResponse> {
    return this.products.search(query);
  }

  /** Detalle por slug: es el endpoint que usa la URL compartible del frontend. */
  @Get(':slug')
  get(@Param('slug') slug: string): Promise<ProductResponse> {
    return this.products.findBySlug(slug);
  }
}

@ApiTags('Admin · Productos')
@ApiBearerAuth()
@ApiErrors(400, 401, 403, 404, 409)
@Roles(Role.ADMIN)
@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly products: ProductsService) {}

  /** Listado para el panel: incluye no disponibles; filtra con ?available=true|false. */
  @Get()
  list(@Query() query: AdminProductQueryDto): Promise<PaginatedProductsResponse> {
    return this.products.search(query, true);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<ProductResponse> {
    return this.products.findById(id);
  }

  @Post()
  create(@Body() dto: CreateProductDto): Promise<ProductResponse> {
    return this.products.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto): Promise<ProductResponse> {
    return this.products.update(id, dto);
  }

  /** Marca el producto como disponible / no disponible. Los carritos lo reflejan al instante. */
  @Patch(':id/availability')
  setAvailability(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetAvailabilityDto,
  ): Promise<ProductResponse> {
    return this.products.setAvailability(id, dto.isAvailable);
  }

  /** Borrado definitivo. Para retirarlo temporalmente usa /availability. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.products.remove(id);
  }
}
