import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

/** Traduce errores de PostgreSQL a respuestas HTTP entendibles para el frontend. */
@Catch(QueryFailedError)
export class DatabaseExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseExceptionFilter.name);

  catch(exception: QueryFailedError & { code?: string; detail?: string }, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const code = (exception as any).driverError?.code ?? exception.code;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Error interno del servidor';

    if (code === '23505') {
      status = HttpStatus.CONFLICT;
      message = 'Ya existe un registro con esos datos';
    } else if (code === '23503') {
      status = HttpStatus.CONFLICT;
      message = 'El recurso está en uso o hace referencia a un registro inexistente';
    } else if (code === '22P02') {
      status = HttpStatus.BAD_REQUEST;
      message = 'Formato de identificador inválido';
    } else {
      this.logger.error(exception.message, exception.stack);
    }

    res.status(status).json({ statusCode: status, message });
  }
}
