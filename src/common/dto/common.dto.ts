import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

export class PaginationMeta {
  /** @example 1 */
  page: number;
  /** @example 20 */
  limit: number;
  /** Total de registros que cumplen el filtro. @example 57 */
  total: number;
  /** @example 3 */
  totalPages: number;
}

/** Formato de todos los errores de la API */
export class ErrorResponse {
  /** @example 400 */
  statusCode: number;
  /** Mensaje o lista de mensajes de validación. @example ["Email inválido"] */
  message: string | string[];
  /** @example Bad Request */
  error?: string;
}

export class HealthResponse {
  /** @example ok */
  status: string;
  time: string;
}

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'Datos inválidos (validación) o regla de negocio incumplida',
  401: 'Sin token, token expirado o credenciales inválidas',
  403: 'El usuario no tiene el rol requerido',
  404: 'Recurso no encontrado',
  409: 'Conflicto: duplicado, producto no disponible o recurso en uso',
  429: 'Demasiadas peticiones',
};

/** Documenta en Swagger las respuestas de error de un controlador o endpoint. */
export const ApiErrors = (...codes: number[]) =>
  applyDecorators(
    ...codes.map((status) =>
      ApiResponse({ status, description: ERROR_DESCRIPTIONS[status], type: ErrorResponse }),
    ),
  );
