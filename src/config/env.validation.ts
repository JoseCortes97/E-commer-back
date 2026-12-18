const WEAK_SECRETS = ['cambia-este-secreto-de-acceso', 'cambia-este-secreto-de-refresh'];

/** Falla al arrancar si falta configuración crítica (y en producción, si los secretos son los de ejemplo). */
export function validateEnv(env: Record<string, unknown>) {
  const required = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
  const missing = required.filter((k) => !env[k]);
  if (missing.length) {
    throw new Error(`Faltan variables de entorno: ${missing.join(', ')}`);
  }
  if (env.NODE_ENV === 'production') {
    for (const k of required) {
      const v = String(env[k]);
      if (WEAK_SECRETS.includes(v) || v.length < 32) {
        throw new Error(`${k} debe ser un secreto propio de al menos 32 caracteres en producción`);
      }
    }
  }
  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET y JWT_REFRESH_SECRET deben ser distintos');
  }
  return env;
}
