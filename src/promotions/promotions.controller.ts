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
import { Roles } from '../common/decorators/auth.decorators';
import { Role } from '../users/user.entity';
import {
  CreatePromotionDto,
  PaginatedPromotionsResponse,
  PromotionQueryDto,
  PromotionResponse,
  UpdatePromotionDto,
} from './dto/promotions.dto';
import { PromotionsService } from './promotions.service';

@ApiTags('Admin · Promociones')
@ApiBearerAuth()
@ApiErrors(400, 401, 403, 404)
@Roles(Role.ADMIN)
@Controller('admin/promotions')
export class AdminPromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  /** Lista promociones; filtra por estado (active, scheduled, expired, disabled), tipo o producto. */
  @Get()
  list(@Query() query: PromotionQueryDto): Promise<PaginatedPromotionsResponse> {
    return this.promotions.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<PromotionResponse> {
    return this.promotions.findOne(id);
  }

  /** Crea una promoción por porcentaje, monto fijo o "lleva X paga Y" sobre uno o más productos. */
  @Post()
  create(@Body() dto: CreatePromotionDto): Promise<PromotionResponse> {
    return this.promotions.create(dto);
  }

  /** Edita la promoción. Si envías productIds, reemplaza la lista completa de productos. */
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePromotionDto): Promise<PromotionResponse> {
    return this.promotions.update(id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.promotions.remove(id);
  }
}
