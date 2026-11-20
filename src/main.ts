// src/main.ts

import './instrumentation';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { validateEnvironment } from './config/env.validation';

async function bootstrap() {
    const config = validateEnvironment(process.env);
    const app = await NestFactory.create<NestFastifyApplication>(
        AppModule,
        new FastifyAdapter({ trustProxy: config.TRUST_PROXY }),
        { bufferLogs: true, rawBody: true },
    );
    await configureApp(app);
    await app.listen(config.PORT, config.APP_HOST);
}

void bootstrap();
