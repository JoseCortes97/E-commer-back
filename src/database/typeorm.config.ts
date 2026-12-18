import { join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { User } from '../users/user.entity';
import { Category } from '../categories/category.entity';
import { Product } from '../products/product.entity';
import { Promotion } from '../promotions/promotion.entity';
import { Cart, CartItem } from '../cart/cart.entity';
import { Favorite } from '../favorites/favorite.entity';

export const ENTITIES = [User, Category, Product, Promotion, Cart, CartItem, Favorite];

/** Opciones compartidas por la app y por el CLI de migraciones. */
export function buildDataSourceOptions(
  env: Record<string, string | undefined> = process.env,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.DB_HOST ?? 'localhost',
    port: parseInt(env.DB_PORT ?? '5432', 10),
    username: env.DB_USER ?? 'ecommerce',
    password: env.DB_PASSWORD ?? 'ecommerce',
    database: env.DB_NAME ?? 'ecommerce',
    entities: ENTITIES,
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsRun: (env.DB_MIGRATIONS_RUN ?? 'true') === 'true',
    synchronize: false,
    logging: env.DB_LOGGING === 'true',
  };
}
