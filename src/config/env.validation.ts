// src/config/env.validation.ts

import { isIP } from 'node:net';
import { z } from 'zod';

export const envSchema = z
    .object({
        // ? INFO: APP CONFIG
        NODE_ENV: z
            .enum(['development', 'production', 'test'])
            .default('development'),
        PORT: z.coerce.number().int().min(1).max(65535).default(3000),
        APP_HOST: z.string().min(1).default('0.0.0.0'),
        LOG_LEVEL: z
            .enum([
                'fatal',
                'error',
                'warn',
                'info',
                'debug',
                'trace',
                'silent',
            ])
            .default('info'),

        CORS_ORIGINS: z
            .string()
            .default('')
            .transform((value) =>
                value
                    .split(',')
                    .map((origin) => origin.trim())
                    .filter(Boolean),
            )
            .refine(
                (origins) =>
                    origins.every((origin) => {
                        try {
                            const url = new URL(origin);
                            return (
                                ['http:', 'https:'].includes(url.protocol) &&
                                url.origin === origin
                            );
                        } catch {
                            return false;
                        }
                    }),
                'CORS_ORIGINS must contain exact HTTP origins, without wildcards',
            ),
        TRUST_PROXY: z
            .string()
            .default('false')
            .transform((value) =>
                value === 'false'
                    ? (false as const)
                    : value.split(',').map((proxy) => proxy.trim()),
            )
            .refine(
                (value) =>
                    value === false ||
                    value.every((proxy) => {
                        const [address, prefix, extra] = proxy.split('/');
                        const version = isIP(address);
                        return (
                            version !== 0 &&
                            extra === undefined &&
                            (prefix === undefined ||
                                (/^\d+$/.test(prefix) &&
                                    Number(prefix) > 0 &&
                                    Number(prefix) <=
                                        (version === 4 ? 32 : 128)))
                        );
                    }),
                'TRUST_PROXY must be false or an explicit proxy address list',
            ),

        // ? INFO: DATABASE CONFIG
        DATABASE_URL: z.string().min(1),

        // ? INFO: TOKEN CONFIG
        DOCUMENT_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/),
        AUTH_RATE_LIMIT_SECRET: z.string().trim().min(32),
        JWT_ACCESS_SECRET: z.string().trim().min(32),
        JWT_REFRESH_SECRET: z.string().trim().min(32),
        JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
        JWT_REFRESH_TTL_SECONDS: z.coerce
            .number()
            .int()
            .positive()
            .default(2_592_000),
        DISCOVERY_DEFAULT_RADIUS_KM: z.coerce
            .number()
            .positive()
            .max(100)
            .default(25),
        DISCOVERY_MAX_RADIUS_KM: z.coerce
            .number()
            .positive()
            .max(500)
            .default(100),
        DISCOVERY_MAX_AVAILABILITY_DAYS: z.coerce
            .number()
            .int()
            .positive()
            .max(365)
            .default(31),

        // ? INFO: FIREBASE CONFIG
        FIREBASE_CLIENT_EMAIL: z.email(),
        FIREBASE_PROJECT_ID: z.string().min(1),
        FIREBASE_STORAGE_BUCKET: z
            .string()
            .regex(/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/),
        FIREBASE_PRIVATE_KEY: z.string().min(1),

        // ? INFO: RAZORPAY CONFIG
        RAZORPAY_KEY_ID: z.string().regex(/^rzp_(test|live)_[A-Za-z0-9]+$/),
        RAZORPAY_KEY_SECRET: z.string().min(8),
        RAZORPAY_WEBHOOK_SECRET: z.string().min(8),

        // ? INFO: TWILIO CONFIG
        TWILIO_ACCOUNT_SID: z.string().min(1),
        TWILIO_VERIFY_SERVICE_SID: z.string().min(1),
        TWILIO_API_KEY: z.string().min(1),
        TWILIO_API_SECRET: z.string().min(1),
        STATIC_OTP_ENABLED: z
            .enum(['true', 'false'])
            .default('false')
            .transform((value) => value === 'true'),
        PROMETHEUS_ENABLED: z
            .enum(['true', 'false'])
            .default('false')
            .transform((value) => value === 'true'),
        PROMETHEUS_PORT: z.coerce
            .number()
            .int()
            .min(1)
            .max(65535)
            .default(9464),
        // TWILIO_AUTH_TOKEN: z.string().min(1),

        // ? INFO: META CONFIG
        // META_APP_ID: z.string().min(1),
        // META_APP_SECRET: z.string().min(1),
        // META_ACCESS_TOKEN: z.string().min(1),
        // META_PHONE_NUMBER_ID: z.string().min(1),
        // META_WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().min(1),
    })
    .superRefine((env, context) => {
        // if (env.STATIC_OTP_ENABLED && env.NODE_ENV === 'production') {
        //     context.addIssue({
        //         code: 'custom',
        //         path: ['STATIC_OTP_ENABLED'],
        //         message: 'STATIC_OTP_ENABLED cannot be true in production',
        //     });
        // }
        if (env.DISCOVERY_DEFAULT_RADIUS_KM > env.DISCOVERY_MAX_RADIUS_KM) {
            context.addIssue({
                code: 'custom',
                path: ['DISCOVERY_DEFAULT_RADIUS_KM'],
                message:
                    'DISCOVERY_DEFAULT_RADIUS_KM cannot exceed DISCOVERY_MAX_RADIUS_KM',
            });
        }
    });

// src/config/env.validation.ts

export function validateEnvironment(config: Record<string, unknown>) {
    const result = envSchema.safeParse(config);

    if (!result.success) {
        result.error.issues.forEach((issue) => {
            const path = issue.path.join('.');

            console.error(
                path ? `${path} --> ${issue.message}` : issue.message,
            );
        });

        const firstIssue = result.error.issues[0];
        const path = firstIssue?.path.join('.') ?? '';

        throw new Error(
            `Invalid environment settings: ${path} ${firstIssue?.message ?? ''}`.trim(),
        );
    }
    return result.data;
}
