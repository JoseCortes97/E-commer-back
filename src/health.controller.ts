import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { Public } from './common/decorators/auth.decorators';
import { HealthResponse } from './common/dto/common.dto';

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly db: DataSource) {}

  /** Verifica que la API y la base de datos respondan. */
  @Get()
  async check(): Promise<HealthResponse> {
    await this.db.query('SELECT 1');
    return { status: 'ok', time: new Date().toISOString() };
  }
}
