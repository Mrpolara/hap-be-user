import { VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import helmet from '@fastify/helmet';
import { Logger } from 'nestjs-pino';

export async function configureApp(app: NestFastifyApplication): Promise<void> {
    const config = app.get(ConfigService);
    app.useLogger(app.get(Logger));
    app.enableShutdownHooks();
    await app.register(helmet);
    app.enableCors({ origin: config.getOrThrow<string[]>('CORS_ORIGINS') });
    app.setGlobalPrefix('api', { exclude: ['/health', '/health/{*path}'] });
    app.enableVersioning({ type: VersioningType.URI });
    if (config.getOrThrow<string>('NODE_ENV') !== 'production') {
        const document = SwaggerModule.createDocument(
            app,
            new DocumentBuilder().setVersion('1.0').addBearerAuth().build(),
        );
        SwaggerModule.setup('docs', app, document, { useGlobalPrefix: true });
    }
}
