/**
 * Pruebas de punta a punta contra una base PostgreSQL real.
 * Usa la base indicada en DB_NAME_TEST (por defecto ecommerce_test) y la BORRA al empezar.
 * Las variables de entorno de prueba se fijan en test/setup-env.ts.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { buildDataSourceOptions } from '../src/database/typeorm.config';
import { Role, User } from '../src/users/user.entity';

const API = '/api/v1';

describe('E-commerce API (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let customer: { accessToken: string; refreshToken: string; id: string };
  let categoryId: string;
  let runnerId: string;
  let shirtId: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    // Base limpia + admin
    const ds = new DataSource({ ...buildDataSourceOptions(), migrationsRun: false });
    await ds.initialize();
    await ds.dropDatabase();
    await ds.runMigrations();
    await ds.getRepository(User).save({
      email: 'admin@test.com',
      passwordHash: await bcrypt.hash('Admin12345', 10),
      firstName: 'Ad',
      lastName: 'Min',
      role: Role.ADMIN,
    });
    await ds.destroy();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  // ---------- Auth y perfil ----------
  it('health', async () => {
    await request(app.getHttpServer()).get(`${API}/health`).expect(200);
  });

  it('registro: valida datos, crea cuenta y rechaza email duplicado', async () => {
    await request(app.getHttpServer())
      .post(`${API}/auth/register`)
      .send({ email: 'malo', password: '123', firstName: '', lastName: 'X' })
      .expect(400);

    const res = await request(app.getHttpServer())
      .post(`${API}/auth/register`)
      .send({ email: 'Ana@Correo.com ', password: 'Secreta123', firstName: 'Ana', lastName: 'López' })
      .expect(201);
    expect(res.body.user).toMatchObject({ email: 'ana@correo.com', role: 'CUSTOMER' });
    expect(res.body.user.passwordHash).toBeUndefined();
    customer = { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken, id: res.body.user.id };

    await request(app.getHttpServer())
      .post(`${API}/auth/register`)
      .send({ email: 'ana@correo.com', password: 'Secreta123', firstName: 'Ana', lastName: 'L' })
      .expect(409);
  });

  it('login: credenciales correctas e incorrectas', async () => {
    await request(app.getHttpServer())
      .post(`${API}/auth/login`)
      .send({ email: 'admin@test.com', password: 'mal' })
      .expect(401);
    const res = await request(app.getHttpServer())
      .post(`${API}/auth/login`)
      .send({ email: 'ADMIN@test.com', password: 'Admin12345' })
      .expect(200);
    adminToken = res.body.accessToken;
  });

  it('perfil: ver y editar', async () => {
    const me = await request(app.getHttpServer()).get(`${API}/me`).set(auth(customer.accessToken)).expect(200);
    expect(me.body).toMatchObject({ firstName: 'Ana', phone: null });

    const upd = await request(app.getHttpServer())
      .patch(`${API}/me`)
      .set(auth(customer.accessToken))
      .send({ phone: '+52 55 1234 5678', lastName: 'López Díaz' })
      .expect(200);
    expect(upd.body).toMatchObject({ phone: '+52 55 1234 5678', lastName: 'López Díaz' });

    // No puede auto-asignarse campos no permitidos
    await request(app.getHttpServer()).patch(`${API}/me`).set(auth(customer.accessToken)).send({ role: 'ADMIN' }).expect(400);
  });

  it('seguridad: sin token 401, cliente en rutas admin 403', async () => {
    await request(app.getHttpServer()).get(`${API}/me`).expect(401);
    await request(app.getHttpServer()).get(`${API}/admin/products`).set(auth(customer.accessToken)).expect(403);
  });

  // ---------- Admin catálogo ----------
  it('admin: crea categoría y productos con slug automático único', async () => {
    const cat = await request(app.getHttpServer())
      .post(`${API}/admin/categories`)
      .set(auth(adminToken))
      .send({ name: 'Calzado Deportivo' })
      .expect(201);
    expect(cat.body.slug).toBe('calzado-deportivo');
    categoryId = cat.body.id;

    const p1 = await request(app.getHttpServer())
      .post(`${API}/admin/products`)
      .set(auth(adminToken))
      .send({ name: 'Tenis Runner Azul', description: 'Malla transpirable', price: 1000, stock: 5, categoryId, images: ['https://cdn.x.com/a.jpg'] })
      .expect(201);
    expect(p1.body).toMatchObject({ slug: 'tenis-runner-azul', shareUrl: 'https://mitienda.com/p/tenis-runner-azul', finalPrice: 1000 });
    runnerId = p1.body.id;

    const dup = await request(app.getHttpServer())
      .post(`${API}/admin/products`)
      .set(auth(adminToken))
      .send({ name: 'Tenis Runner Azul', price: 1100, stock: 1, categoryId })
      .expect(201);
    expect(dup.body.slug).toBe('tenis-runner-azul-2');

    const shirt = await request(app.getHttpServer())
      .post(`${API}/admin/products`)
      .set(auth(adminToken))
      .send({ name: 'Calceta técnica', description: 'Algodón peinado', price: 50, stock: 20, categoryId })
      .expect(201);
    shirtId = shirt.body.id;

    await request(app.getHttpServer())
      .post(`${API}/admin/products`)
      .set(auth(adminToken))
      .send({ name: 'X', price: -1, categoryId, images: ['no-es-url'] })
      .expect(400);
  });

  it('admin: renombrar no cambia el slug (los links compartidos siguen funcionando)', async () => {
    const res = await request(app.getHttpServer())
      .patch(`${API}/admin/products/${runnerId}`)
      .set(auth(adminToken))
      .send({ name: 'Tenis Runner Azul Marino' })
      .expect(200);
    expect(res.body).toMatchObject({ name: 'Tenis Runner Azul Marino', slug: 'tenis-runner-azul' });
  });

  it('catálogo público: búsqueda en descripción, filtro por categoría y detalle por slug', async () => {
    const byDesc = await request(app.getHttpServer()).get(`${API}/products?q=transpirable`).expect(200);
    expect(byDesc.body.data.map((p: any) => p.id)).toEqual([runnerId]);

    const byCat = await request(app.getHttpServer())
      .get(`${API}/products?category=calzado-deportivo&sort=price_asc&limit=2`)
      .expect(200);
    expect(byCat.body.meta).toMatchObject({ total: 3, totalPages: 2, page: 1 });
    expect(byCat.body.data[0].price).toBe(50);

    await request(app.getHttpServer()).get(`${API}/products?q=%25`).expect(200); // comodín escapado
    const detail = await request(app.getHttpServer()).get(`${API}/products/tenis-runner-azul`).expect(200);
    expect(detail.body.id).toBe(runnerId);
    await request(app.getHttpServer()).get(`${API}/products/no-existe`).expect(404);
  });

  // ---------- Promociones ----------
  it('promociones: valida y aplica % y 3x2', async () => {
    const now = Date.now();
    const window = { startsAt: new Date(now - 3600_000).toISOString(), endsAt: new Date(now + 86400_000).toISOString() };

    await request(app.getHttpServer())
      .post(`${API}/admin/promotions`)
      .set(auth(adminToken))
      .send({ name: 'Mala', type: 'PERCENTAGE', value: 150, productIds: [runnerId], ...window })
      .expect(400);
    await request(app.getHttpServer())
      .post(`${API}/admin/promotions`)
      .set(auth(adminToken))
      .send({ name: 'Mala 3x2', type: 'BUY_X_PAY_Y', buyQuantity: 2, payQuantity: 3, productIds: [shirtId], ...window })
      .expect(400);

    const pct = await request(app.getHttpServer())
      .post(`${API}/admin/promotions`)
      .set(auth(adminToken))
      .send({ name: '20% Runner', type: 'PERCENTAGE', value: 20, productIds: [runnerId], ...window })
      .expect(201);
    expect(pct.body).toMatchObject({ status: 'active', label: '20% OFF' });

    await request(app.getHttpServer())
      .post(`${API}/admin/promotions`)
      .set(auth(adminToken))
      .send({ name: '3x2 calcetas', type: 'BUY_X_PAY_Y', buyQuantity: 3, payQuantity: 2, productIds: [shirtId], ...window })
      .expect(201);

    // Programada (futura): no aplica todavía
    await request(app.getHttpServer())
      .post(`${API}/admin/promotions`)
      .set(auth(adminToken))
      .send({ name: 'Futura', type: 'PERCENTAGE', value: 90, productIds: [runnerId], startsAt: new Date(now + 86400_000).toISOString(), endsAt: new Date(now + 2 * 86400_000).toISOString() })
      .expect(201);

    const detail = await request(app.getHttpServer()).get(`${API}/products/tenis-runner-azul`).expect(200);
    expect(detail.body).toMatchObject({ price: 1000, finalPrice: 800, discountPercent: 20, onSale: true });

    const onSale = await request(app.getHttpServer()).get(`${API}/products?onSale=true`).expect(200);
    expect(onSale.body.meta.total).toBe(2);

    const scheduled = await request(app.getHttpServer()).get(`${API}/admin/promotions?status=scheduled`).set(auth(adminToken)).expect(200);
    expect(scheduled.body.data.map((p: any) => p.name)).toEqual(['Futura']);
  });

  // ---------- Carrito ----------
  it('carrito: agrega, acumula, respeta stock y calcula promociones', async () => {
    const empty = await request(app.getHttpServer()).get(`${API}/cart`).set(auth(customer.accessToken)).expect(200);
    expect(empty.body.items).toEqual([]);

    await request(app.getHttpServer()).post(`${API}/cart/items`).set(auth(customer.accessToken)).send({ productId: runnerId, quantity: 2 }).expect(201);
    await request(app.getHttpServer()).post(`${API}/cart/items`).set(auth(customer.accessToken)).send({ productId: runnerId, quantity: 4 }).expect(400); // 6 > stock 5
    await request(app.getHttpServer()).post(`${API}/cart/items`).set(auth(customer.accessToken)).send({ productId: shirtId, quantity: 7 }).expect(201);

    const cart = await request(app.getHttpServer())
      .patch(`${API}/cart/items/${runnerId}`)
      .set(auth(customer.accessToken))
      .send({ quantity: 3 })
      .expect(200);

    const runner = cart.body.items.find((i: any) => i.productId === runnerId);
    const socks = cart.body.items.find((i: any) => i.productId === shirtId);
    expect(runner).toMatchObject({ quantity: 3, subtotal: 3000, total: 2400, status: 'OK' });
    expect(socks).toMatchObject({ quantity: 7, subtotal: 350, total: 250, appliedPromotion: expect.objectContaining({ label: '3x2' }) });
    expect(cart.body.summary).toMatchObject({ itemsCount: 10, subtotal: 3350, discount: 700, total: 2650, hasIssues: false });
  });

  it('no disponible: el admin lo desactiva y el carrito lo refleja', async () => {
    await request(app.getHttpServer())
      .patch(`${API}/admin/products/${runnerId}/availability`)
      .set(auth(adminToken))
      .send({ isAvailable: false })
      .expect(200);

    const cart = await request(app.getHttpServer()).get(`${API}/cart`).set(auth(customer.accessToken)).expect(200);
    const runner = cart.body.items.find((i: any) => i.productId === runnerId);
    expect(runner).toMatchObject({ status: 'UNAVAILABLE', purchasable: false });
    expect(cart.body.summary).toMatchObject({ itemsCount: 7, total: 250, hasIssues: true });

    // No aparece en el catálogo, pero el link compartido sigue respondiendo
    const list = await request(app.getHttpServer()).get(`${API}/products?category=calzado-deportivo`).expect(200);
    expect(list.body.data.some((p: any) => p.id === runnerId)).toBe(false);
    const detail = await request(app.getHttpServer()).get(`${API}/products/tenis-runner-azul`).expect(200);
    expect(detail.body).toMatchObject({ isAvailable: false, canBePurchased: false });

    await request(app.getHttpServer()).post(`${API}/cart/items`).set(auth(customer.accessToken)).send({ productId: runnerId }).expect(409);
    await request(app.getHttpServer()).patch(`${API}/cart/items/${runnerId}`).set(auth(customer.accessToken)).send({ quantity: 1 }).expect(409);

    const adminList = await request(app.getHttpServer()).get(`${API}/admin/products?available=false`).set(auth(adminToken)).expect(200);
    expect(adminList.body.data.map((p: any) => p.id)).toEqual([runnerId]);
  });

  it('carrito: sync quita no disponibles y ajusta al stock', async () => {
    await request(app.getHttpServer()).patch(`${API}/admin/products/${shirtId}`).set(auth(adminToken)).send({ stock: 4 }).expect(200);
    const before = await request(app.getHttpServer()).get(`${API}/cart`).set(auth(customer.accessToken)).expect(200);
    expect(before.body.items.find((i: any) => i.productId === shirtId).status).toBe('INSUFFICIENT_STOCK');

    const synced = await request(app.getHttpServer()).post(`${API}/cart/sync`).set(auth(customer.accessToken)).expect(201);
    expect(synced.body.items).toHaveLength(1);
    expect(synced.body.items[0]).toMatchObject({ productId: shirtId, quantity: 4, status: 'OK', total: 150 }); // 3x2 + 1
    expect(synced.body.summary.hasIssues).toBe(false);

    await request(app.getHttpServer()).delete(`${API}/cart/items/${shirtId}`).set(auth(customer.accessToken)).expect(200);
    const cleared = await request(app.getHttpServer()).delete(`${API}/cart`).set(auth(customer.accessToken)).expect(200);
    expect(cleared.body.summary.total).toBe(0);
  });

  // ---------- Favoritos ----------
  it('favoritos: agregar (idempotente), listar, ids y quitar', async () => {
    await request(app.getHttpServer()).put(`${API}/me/favorites/${shirtId}`).set(auth(customer.accessToken)).expect(200);
    await request(app.getHttpServer()).put(`${API}/me/favorites/${shirtId}`).set(auth(customer.accessToken)).expect(200);
    await request(app.getHttpServer()).put(`${API}/me/favorites/${runnerId}`).set(auth(customer.accessToken)).expect(200);
    await request(app.getHttpServer())
      .put(`${API}/me/favorites/00000000-0000-4000-8000-000000000000`)
      .set(auth(customer.accessToken))
      .expect(404);

    const list = await request(app.getHttpServer()).get(`${API}/me/favorites`).set(auth(customer.accessToken)).expect(200);
    expect(list.body).toHaveLength(2);
    expect(list.body[0]).toHaveProperty('shareUrl');

    await request(app.getHttpServer()).delete(`${API}/me/favorites/${runnerId}`).set(auth(customer.accessToken)).expect(204);
    const ids = await request(app.getHttpServer()).get(`${API}/me/favorites/ids`).set(auth(customer.accessToken)).expect(200);
    expect(ids.body).toEqual([shirtId]);
  });

  // ---------- Integridad ----------
  it('no deja borrar una categoría con productos', async () => {
    await request(app.getHttpServer()).delete(`${API}/admin/categories/${categoryId}`).set(auth(adminToken)).expect(409);
  });

  it('borrar un producto lo quita de favoritos', async () => {
    await request(app.getHttpServer()).delete(`${API}/admin/products/${shirtId}`).set(auth(adminToken)).expect(204);
    const ids = await request(app.getHttpServer()).get(`${API}/me/favorites/ids`).set(auth(customer.accessToken)).expect(200);
    expect(ids.body).toEqual([]);
  });

  // ---------- Sesión ----------
  it('refresh rota el token y el anterior queda inválido; logout lo revoca', async () => {
    const r1 = await request(app.getHttpServer()).post(`${API}/auth/refresh`).send({ refreshToken: customer.refreshToken }).expect(200);
    await request(app.getHttpServer()).post(`${API}/auth/refresh`).send({ refreshToken: customer.refreshToken }).expect(401);

    await request(app.getHttpServer()).post(`${API}/auth/logout`).set(auth(r1.body.accessToken)).expect(204);
    await request(app.getHttpServer()).post(`${API}/auth/refresh`).send({ refreshToken: r1.body.refreshToken }).expect(401);
  });

  it('cambio de contraseña', async () => {
    await request(app.getHttpServer())
      .patch(`${API}/me/password`)
      .set(auth(customer.accessToken))
      .send({ currentPassword: 'incorrecta', newPassword: 'NuevaClave456' })
      .expect(401);
    await request(app.getHttpServer())
      .patch(`${API}/me/password`)
      .set(auth(customer.accessToken))
      .send({ currentPassword: 'Secreta123', newPassword: 'NuevaClave456' })
      .expect(204);
    await request(app.getHttpServer()).post(`${API}/auth/login`).send({ email: 'ana@correo.com', password: 'NuevaClave456' }).expect(200);
  });

  it('admin: cambia rol de otro usuario pero no el propio', async () => {
    const users = await request(app.getHttpServer()).get(`${API}/admin/users?q=ana`).set(auth(adminToken)).expect(200);
    expect(users.body.meta.total).toBe(1);
    const adminMe = await request(app.getHttpServer()).get(`${API}/me`).set(auth(adminToken)).expect(200);
    await request(app.getHttpServer()).patch(`${API}/admin/users/${adminMe.body.id}/role`).set(auth(adminToken)).send({ role: 'CUSTOMER' }).expect(400);
    await request(app.getHttpServer()).patch(`${API}/admin/users/${customer.id}/role`).set(auth(adminToken)).send({ role: 'ADMIN' }).expect(200);
  });
});
