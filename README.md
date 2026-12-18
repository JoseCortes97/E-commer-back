# E-commerce API

Backend REST para una tienda en línea: registro e inicio de sesión, perfil, catálogo con URLs compartibles, panel de administración (productos, categorías, promociones y usuarios), carrito y favoritos.

**Stack:** NestJS 11 · TypeScript · PostgreSQL 16 · TypeORM (con migraciones) · JWT (access + refresh con rotación) · Swagger/OpenAPI.

---

## Arranque rápido

### Opción A: Docker (recomendada)
```bash
cp .env.example .env
docker compose up -d --build
docker compose exec api node dist/database/seed.js   # datos de ejemplo + admin
```

### Opción B: local (con PostgreSQL ya instalado)
```bash
cp .env.example .env          # ajusta DB_* a tu base
npm install
npm run seed                  # crea tablas (migraciones) + datos de ejemplo
npm run start:dev
```

- API: `http://localhost:3000/api/v1`
- Documentación interactiva: `http://localhost:3000/docs`
- Especificación OpenAPI (para Postman, Insomnia o generar el cliente del front): `http://localhost:3000/docs/openapi.json` (también versionada en `docs/openapi.json`)
- Admin del seed: `admin@tienda.com` / `Admin12345!` (configurable con `SEED_ADMIN_*`)

### Pruebas
```bash
npm test             # pruebas unitarias del motor de precios
npm run test:e2e     # 18 pruebas de punta a punta; requiere una base "ecommerce_test" (SE BORRA en cada corrida)
```

---

## Endpoints

Todas las rutas llevan el prefijo `/api/v1`. 🔓 = pública · 🔑 = requiere `Authorization: Bearer <accessToken>` · 🛡️ = solo ADMIN.

### Auth
| Método | Ruta | | Descripción |
|---|---|---|---|
| POST | `/auth/register` | 🔓 | Crea cuenta de cliente y devuelve `{ accessToken, refreshToken, user }` |
| POST | `/auth/login` | 🔓 | Inicia sesión |
| POST | `/auth/refresh` | 🔓 | Cambia un refresh token por un par nuevo (el anterior queda inválido) |
| POST | `/auth/logout` | 🔑 | Revoca el refresh token |

### Perfil y favoritos
| Método | Ruta | | Descripción |
|---|---|---|---|
| GET / PATCH | `/me` | 🔑 | Ver / editar nombre, apellido, teléfono |
| PATCH | `/me/password` | 🔑 | Cambiar contraseña (cierra las demás sesiones) |
| GET | `/me/favorites` | 🔑 | Favoritos con datos completos del producto |
| GET | `/me/favorites/ids` | 🔑 | Solo ids (para pintar el ❤️ en listados) |
| PUT / DELETE | `/me/favorites/:productId` | 🔑 | Marcar / quitar favorito (idempotentes) |

### Catálogo público
| Método | Ruta | | Descripción |
|---|---|---|---|
| GET | `/categories` | 🔓 | Categorías con conteo de productos disponibles |
| GET | `/categories/:slug` | 🔓 | Detalle de categoría |
| GET | `/products` | 🔓 | Listado paginado (ver filtros abajo) |
| GET | `/products/:slug` | 🔓 | Detalle por slug: **el endpoint de la URL compartible** |

Filtros de `/products` (query params): `q` (busca en nombre **y descripción**), `category` (slug), `minPrice`, `maxPrice`, `onSale=true`, `sort=newest|price_asc|price_desc|name_asc`, `page`, `limit` (máx. 100), `includeUnavailable=true`.

### Carrito (cada respuesta devuelve el carrito completo recalculado)
| Método | Ruta | | Descripción |
|---|---|---|---|
| GET | `/cart` | 🔑 | Carrito con precios, promociones aplicadas y estado de cada línea |
| POST | `/cart/items` | 🔑 | `{ productId, quantity }`: agrega o suma |
| PATCH | `/cart/items/:productId` | 🔑 | `{ quantity }`: cambia la cantidad |
| DELETE | `/cart/items/:productId` | 🔑 | Quita la línea |
| POST | `/cart/sync` | 🔑 | Quita líneas no disponibles/agotadas y ajusta cantidades al stock |
| DELETE | `/cart` | 🔑 | Vacía el carrito |

### Administración 🛡️
| Método | Ruta | Descripción |
|---|---|---|
| GET / POST | `/admin/products` | Listar (incluye no disponibles; `?available=true\|false`) / crear |
| GET / PATCH / DELETE | `/admin/products/:id` | Ver / editar / borrar definitivamente |
| PATCH | `/admin/products/:id/availability` | `{ isAvailable }`: marcar disponible / no disponible |
| GET / POST | `/admin/categories` | Listar / crear |
| PATCH / DELETE | `/admin/categories/:id` | Editar / borrar (solo si no tiene productos) |
| GET / POST | `/admin/promotions` | Listar (`?status=active\|scheduled\|expired\|disabled`, `type`, `productId`, `q`) / crear |
| GET / PATCH / DELETE | `/admin/promotions/:id` | Ver / editar (enviar `productIds` reemplaza la lista) / borrar |
| GET | `/admin/users` | Listar usuarios (`q`, `role`) |
| PATCH | `/admin/users/:id/role` | Cambiar rol (no sobre uno mismo) |

`GET /health` 🔓 verifica API y base de datos.

---

## Reglas de negocio

**URLs compartibles.** Cada producto tiene un `slug` único y cada respuesta incluye `shareUrl` = `FRONTEND_URL + FRONTEND_PRODUCT_PATH + /slug` (ej. `https://mitienda.com/productos/tenis-runner-azul`). El front toma el slug de su ruta y llama `GET /products/:slug`. Reglas:
- El slug **no cambia al renombrar** el producto, para no romper links ya compartidos. Solo cambia si el admin envía `slug` explícitamente.
- Un producto no disponible **sigue respondiendo** por slug (con `isAvailable: false`) para que un link viejo muestre "No disponible" en vez de un 404.
- Los listados filtrados también se comparten: los filtros viajan como query params, así que el front solo tiene que reflejarlos en su propia URL.

**Disponibilidad.** La controla el admin (`/availability`). El carrito la refleja en cada línea con `status`:
`OK` · `UNAVAILABLE` (desactivado por el admin) · `OUT_OF_STOCK` · `INSUFFICIENT_STOCK` (hay menos de lo pedido; `availableStock` dice cuánto).
Solo las líneas `OK` (`purchasable: true`) suman al total; `summary.hasIssues` avisa al front que hay algo que resolver.

**Promociones** (por producto; una promo puede cubrir varios productos):
| Tipo | Campos | Efecto |
|---|---|---|
| `PERCENTAGE` | `value` 0.01–100 | Baja el precio unitario un % |
| `FIXED_AMOUNT` | `value` > 0 | Resta un monto al precio unitario (nunca queda negativo) |
| `BUY_X_PAY_Y` | `buyQuantity`, `payQuantity` (< buy) | Lleva X, paga Y: 3x2 = `3` y `2`. Aplica por grupo completo |

- Solo aplican si `isActive` y `startsAt ≤ ahora ≤ endsAt` (se pueden programar a futuro).
- **No se acumulan:** si un producto tiene varias promos vigentes, en cada línea del carrito se aplica la que deja el total más bajo.
- En el catálogo, `finalPrice` refleja la mejor promo de precio (% o monto). Las 3x2 no cambian el precio unitario: aparecen en `promotions` con su `label` ("3x2") y se aplican en el carrito.
- Los montos se calculan en centavos enteros para evitar errores de redondeo.

**Seguridad.**
- Contraseñas con bcrypt; mínimo 8 caracteres con letra y número.
- Access token de 15 min y refresh token de 7 días. El refresh **rota**: cada uso emite uno nuevo e invalida el anterior (se guarda solo su hash SHA-256). Logout y cambio de contraseña lo revocan.
- Límite de 120 peticiones por minuto por IP; 10 por minuto en login y registro.
- Validación estricta de entrada: los campos no declarados se rechazan (por ejemplo, un cliente no puede enviar `role` en su perfil).
- En `NODE_ENV=production` la API no arranca si los secretos JWT son los de ejemplo o miden menos de 32 caracteres.

---

## Migraciones
```bash
npm run migration:generate -- src/database/migrations/NombreDelCambio   # tras modificar una entidad
npm run migration:run
npm run migration:revert
```
Con `DB_MIGRATIONS_RUN=true` la API aplica las migraciones pendientes al arrancar.

## Estructura
```
src/
  auth/         registro, login, refresh, logout, estrategia JWT
  users/        perfil (/me) y administración de usuarios
  categories/   categorías públicas y admin
  products/     catálogo público, admin y mapper (precio final + shareUrl)
  promotions/   admin de promociones y motor de precios (pricing.ts, con pruebas)
  cart/         carrito
  favorites/    favoritos
  common/       guards, decoradores, filtros, utilidades
  database/     configuración TypeORM, migraciones y seed
test/           pruebas e2e
```

## Fuera de alcance en esta versión
- **Pedidos y checkout:** el carrito no se convierte en pedido. `POST /cart/sync` deja el carrito listo para cuando se agregue ese paso.
- Recuperación de contraseña por email, verificación de email y login social.
- Subida de imágenes (se guardan URLs externas).
- Reservar stock: el stock se valida al agregar y al leer el carrito, pero no se aparta.
