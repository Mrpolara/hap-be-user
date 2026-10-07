// src/config/env.validation.ts

import { z } from 'zod';

export const envSchema = z.object({
    // ? INFO: APP CONFIG
    NODE_ENV: z
        .enum(['development', 'production', 'test'])
        .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_HOST: z.string().min(1).default('0.0.0.0'),
    LOG_LEVEL: z
        .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
        .default('info'),

    // ? INFO: DATABASE CONFIG
    DATABASE_URL: z.string().min(1),

    // ? INFO: TOKEN CONFIG
    JWT_ACCESS_SECRET: z.string().min(3),
    JWT_REFRESH_SECRET: z.string().min(3),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_TTL_SECONDS: z.coerce
        .number()
        .int()
        .positive()
        .default(2_592_000),

    // ? INFO: FIREBASE CONFIG
    FIREBASE_CLIENT_EMAIL: z.email(),
    FIREBASE_PROJECT_ID: z.string().min(1),
    FIREBASE_PRIVATE_KEY: z.string().min(1),

    // ? INFO: TWILIO CONFIG
    TWILIO_ACCOUNT_SID: z.string().min(1),
    TWILIO_VERIFY_SERVICE_SID: z.string().min(1),
    TWILIO_API_KEY: z.string().min(1),
    TWILIO_API_SECRET: z.string().min(1),
    TWILIO_ENV: z.string().min(1),
    TWILIO_DEV_OTP: z.string().optional(),
    // TWILIO_AUTH_TOKEN: z.string().min(1),

    // ? INFO: META CONFIG
    // META_APP_ID: z.string().min(1),
    // META_APP_SECRET: z.string().min(1),
    // META_ACCESS_TOKEN: z.string().min(1),
    // META_PHONE_NUMBER_ID: z.string().min(1),
    // META_WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().min(1),
});
