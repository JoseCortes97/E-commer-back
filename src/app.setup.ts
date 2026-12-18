import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { DatabaseExceptionFilter } from './common/filters/database-exception.filter';

export const API_PREFIX = 'api/v1';

/** Configuración común a main.ts y a las pruebas e2e. */
export function configureApp(app: INestApplication) {
  const config = app.get(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  // Es una API JSON: la CSP no aplica y bloquearía la UI de Swagger
  app.use(helmet({ contentSecurityPolicy: false }));
  app.enableCors({
    origin: (config.get<string>('FRONTEND_URL') ?? 'http://localhost:5173')
      .split(',')
      .map((o) => o.trim()),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new DatabaseExceptionFilter());

  const doc = new DocumentBuilder()
    .setTitle('E-commerce API')
    .setDescription(
      'API para el frontend: auth, perfil, catálogo, promociones, carrito y favoritos. ' +
        'Usa POST /auth/login y pega el accessToken en "Authorize".',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc), {
    jsonDocumentUrl: 'docs/openapi.json',
    swaggerOptions: { persistAuthorization: true },
  });
}
