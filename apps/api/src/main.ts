import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const cfg = app.get(ConfigService);

  app.setGlobalPrefix('api/v1');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.enableCors({ origin: cfg.get<string[]>('corsOrigins'), credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.enableShutdownHooks();

  const doc = new DocumentBuilder()
    .setTitle('CONDOMINIO 360 API')
    .setDescription('API central de CONDOMINIO 360 y del módulo SMART CHARGE. Enviá X-Condominium-Id para elegir el condominio activo.')
    .setVersion('1.0.0')
    .addBearerAuth()
    .addGlobalParameters({ name: 'X-Condominium-Id', in: 'header', required: false })
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));

  const port = cfg.get<number>('port') ?? 3000;
  // '::' escucha en IPv4 e IPv6 (la red privada de Railway usa IPv6).
  await app.listen(port, process.env.HOST ?? '::');
  Logger.log(`API lista en http://localhost:${port}/api/v1 · documentación en /docs`, 'Bootstrap');
}

void bootstrap();
