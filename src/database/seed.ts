import 'reflect-metadata';
import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import dataSource from './data-source';
import { Role, User } from '../users/user.entity';
import { Category } from '../categories/category.entity';
import { Product } from '../products/product.entity';
import { Promotion, PromotionType } from '../promotions/promotion.entity';

/**
 * Datos de ejemplo. Es idempotente: se puede correr varias veces sin duplicar
 * (busca por email / slug / nombre antes de crear).
 */
async function seed() {
  await dataSource.initialize();
  await dataSource.runMigrations();

  const users = dataSource.getRepository(User);
  const categories = dataSource.getRepository(Category);
  const products = dataSource.getRepository(Product);
  const promotions = dataSource.getRepository(Promotion);

  // --- Administrador ---
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@tienda.com').toLowerCase();
  if (!(await users.exists({ where: { email: adminEmail } }))) {
    await users.save(
      users.create({
        email: adminEmail,
        passwordHash: await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD ?? 'Admin12345!', 10),
        firstName: 'Admin',
        lastName: 'Tienda',
        role: Role.ADMIN,
      }),
    );
    console.log(`Admin creado: ${adminEmail}`);
  }

  // --- Categorías ---
  const catData = [
    { name: 'Calzado', slug: 'calzado', description: 'Tenis, botas y sandalias' },
    { name: 'Ropa', slug: 'ropa', description: 'Playeras, sudaderas y pantalones' },
    { name: 'Accesorios', slug: 'accesorios', description: 'Gorras, mochilas y más' },
  ];
  const cats: Record<string, Category> = {};
  for (const c of catData) {
    cats[c.slug] =
      (await categories.findOne({ where: { slug: c.slug } })) ?? (await categories.save(categories.create(c)));
  }

  // --- Productos ---
  const img = (seed: string) => `https://picsum.photos/seed/${seed}/800/800`;
  const prodData = [
    { name: 'Tenis Runner Azul', slug: 'tenis-runner-azul', price: 1299, stock: 25, cat: 'calzado', description: 'Tenis ligeros para correr, suela de espuma y malla transpirable color azul.' },
    { name: 'Bota de Piel Café', slug: 'bota-de-piel-cafe', price: 2199, stock: 10, cat: 'calzado', description: 'Bota de piel genuina con suela antiderrapante.' },
    { name: 'Sandalia Playa', slug: 'sandalia-playa', price: 349, stock: 0, cat: 'calzado', description: 'Sandalia de hule para alberca y playa.' },
    { name: 'Playera Básica Blanca', slug: 'playera-basica-blanca', price: 199, stock: 100, cat: 'ropa', description: 'Playera 100% algodón, corte regular.' },
    { name: 'Sudadera con Capucha Gris', slug: 'sudadera-capucha-gris', price: 699, stock: 40, cat: 'ropa', description: 'Sudadera afelpada con bolsa canguro.' },
    { name: 'Jeans Slim Azul', slug: 'jeans-slim-azul', price: 899, stock: 30, cat: 'ropa', description: 'Mezclilla elástica, corte slim, color azul medio.' },
    { name: 'Gorra Negra', slug: 'gorra-negra', price: 299, stock: 50, cat: 'accesorios', description: 'Gorra ajustable de algodón.' },
    { name: 'Mochila Urbana', slug: 'mochila-urbana', price: 1099, stock: 15, cat: 'accesorios', description: 'Mochila con compartimento acolchado para laptop de 15".', isAvailable: false },
  ];
  const prods: Record<string, Product> = {};
  for (const p of prodData) {
    prods[p.slug] =
      (await products.findOne({ where: { slug: p.slug } })) ??
      (await products.save(
        products.create({
          name: p.name,
          slug: p.slug,
          description: p.description,
          price: p.price,
          stock: p.stock,
          isAvailable: p.isAvailable ?? true,
          images: [img(p.slug)],
          categoryId: cats[p.cat].id,
        }),
      ));
  }

  // --- Promociones (vigentes 30 días desde hoy) ---
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
  const promoData = [
    { name: '20% en tenis Runner', type: PromotionType.PERCENTAGE, value: 20, products: ['tenis-runner-azul'] },
    { name: '$100 menos en sudaderas', type: PromotionType.FIXED_AMOUNT, value: 100, products: ['sudadera-capucha-gris'] },
    { name: '3x2 en playeras', type: PromotionType.BUY_X_PAY_Y, buyQuantity: 3, payQuantity: 2, products: ['playera-basica-blanca'] },
  ];
  for (const p of promoData) {
    if (await promotions.exists({ where: { name: p.name } })) continue;
    await promotions.save(
      promotions.create({
        name: p.name,
        type: p.type,
        value: p.value ?? null,
        buyQuantity: p.buyQuantity ?? null,
        payQuantity: p.payQuantity ?? null,
        startsAt: start,
        endsAt: end,
        isActive: true,
        products: p.products.map((slug) => prods[slug]),
      }),
    );
  }

  console.log('Seed completado');
  await dataSource.destroy();
}

seed().catch(async (err) => {
  console.error(err);
  if (dataSource.isInitialized) await dataSource.destroy();
  process.exit(1);
});
