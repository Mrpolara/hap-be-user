// src/main.ts

import { VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { Logger } from 'nestjs-pino';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

async function bootstrap() {
    const app = await NestFactory.create<NestFastifyApplication>(
        AppModule,
        new FastifyAdapter(),
        { bufferLogs: true },
    );

    const configService = app.get(ConfigService);
    const appPort = configService.getOrThrow<number>('APP_PORT');
    const appHost = configService.getOrThrow<string>('APP_HOST');

    app.useLogger(app.get(Logger));
    app.enableShutdownHooks();
    app.setGlobalPrefix('api');
    app.enableVersioning({
        type: VersioningType.URI,
        defaultVersion: '1',
    });

    await app.listen(appPort, appHost);
}

void bootstrap();
