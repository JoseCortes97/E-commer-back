import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './typeorm.config';

/** DataSource usado por el CLI de TypeORM (migraciones) y por el seed. */
export default new DataSource({ ...buildDataSourceOptions(), migrationsRun: false });
