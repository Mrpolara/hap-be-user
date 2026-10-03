// src/main.ts

import './instrumentation';
import { VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';

import type { NestFastifyApplication } from '@nestjs/platform-fastify';

async function bootstrap() {
    const app = await NestFactory.create<NestFastifyApplication>(
        AppModule,
        new FastifyAdapter(),
        { bufferLogs: true },
    );

    const configService = app.get(ConfigService);
    const appPort = configService.getOrThrow<number>('PORT');
    const appHost = configService.getOrThrow<string>('APP_HOST');

    app.useLogger(app.get(Logger));
    app.enableShutdownHooks();
    app.setGlobalPrefix('api', { exclude: ['/health', '/health/{*path}'] });
    app.enableVersioning({ type: VersioningType.URI });

    const swaggerConfig = new DocumentBuilder()
        .setVersion('1.0')
        .addBearerAuth()
        .build();
    const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);

    SwaggerModule.setup('docs', app, swaggerDocument, {
        useGlobalPrefix: true,
    });

    await app.listen(appPort, appHost);
}

void bootstrap();
