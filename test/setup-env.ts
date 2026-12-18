import 'dotenv/config';

// Se ejecuta antes de cargar los módulos de la app: fuerza la base de pruebas.
process.env.DB_NAME = process.env.DB_NAME_TEST ?? 'ecommerce_test';
process.env.DB_MIGRATIONS_RUN = 'true';
process.env.FRONTEND_URL = 'https://mitienda.com';
process.env.FRONTEND_PRODUCT_PATH = '/p';
