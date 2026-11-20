// src/config/logger.config.ts

import { ConfigService } from '@nestjs/config';
import { Params } from 'nestjs-pino';

export const loggerConfig = (config: ConfigService): Params => {
    const isDevelopment =
        config.getOrThrow<string>('NODE_ENV') === 'development';
    return {
        pinoHttp: {
            level: config.get<string>('LOG_LEVEL') ?? 'info',

            ...(isDevelopment && {
                transport: {
                    targets: [
                        {
                            target: 'pino-pretty',
                            level: 'info',
                            options: { colorize: true },
                        },
                    ],
                },
            }),

            serializers: {
                req: (request: { method: string }) => ({
                    method: request.method,
                }),
            },
            redact: {
                paths: [
                    'req.body',
                    'req.query',
                    'req.url',
                    'err',
                    'phoneNumber',
                    'phoneE164',
                    'code',
                    'accessToken',
                    'refreshToken',
                    'idToken',
                    'sessionId',
                    'databaseUrl',
                    'req.headers.authorization',
                    'req.headers["x-razorpay-signature"]',
                    'razorpayKeySecret',
                    'razorpayWebhookSecret',
                    'req.headers.cookie',
                    'req.headers["x-api-key"]',
                    'req.headers["postman-token"]',
                    'res.headers["set-cookie"]',
                ],
                censor: '[REDACTED]',
            },
        },
    };
};
