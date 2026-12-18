import { ValueTransformer } from 'typeorm';

/** PostgreSQL devuelve NUMERIC como string; lo convertimos a number al leer. */
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? null : parseFloat(value),
};
