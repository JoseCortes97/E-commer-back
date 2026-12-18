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
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/dto/common.dto';
import { Public, Roles } from '../common/decorators/auth.decorators';
import { Role } from '../users/user.entity';
import { CategoriesService } from './categories.service';
import { CategoryResponse, CreateCategoryDto, UpdateCategoryDto } from './dto/categories.dto';

@ApiTags('Catálogo')
@ApiErrors(404)
@Public()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  /** Lista de categorías con número de productos disponibles. */
  @Get()
  list(): Promise<CategoryResponse[]> {
    return this.categories.list();
  }

  /** Detalle de una categoría por slug. */
  @Get(':slug')
  get(@Param('slug') slug: string): Promise<CategoryResponse> {
    return this.categories.findBySlug(slug);
  }
}

@ApiTags('Admin · Categorías')
@ApiBearerAuth()
@ApiErrors(400, 401, 403, 404, 409)
@Roles(Role.ADMIN)
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  /** Lista de categorías con el total de productos (incluye no disponibles). */
  @Get()
  list(): Promise<CategoryResponse[]> {
    return this.categories.list(false);
  }

  @Post()
  create(@Body() dto: CreateCategoryDto): Promise<CategoryResponse> {
    return this.categories.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto): Promise<CategoryResponse> {
    return this.categories.update(id, dto);
  }

  /** Solo se puede eliminar si no tiene productos. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.categories.remove(id);
  }
}
