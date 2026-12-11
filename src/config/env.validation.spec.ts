import { ConfigModule } from '@nestjs/config';
import { envSchema, validateEnvironment } from './env.validation';

const valid = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://localhost/test',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    DOCUMENT_ENCRYPTION_KEY: 'd'.repeat(64),
    AUTH_RATE_LIMIT_SECRET: 'c'.repeat(32),
    FIREBASE_CLIENT_EMAIL: 'test@example.com',
    FIREBASE_PROJECT_ID: 'test',
    FIREBASE_STORAGE_BUCKET: 'test-private-bucket',
    FIREBASE_PRIVATE_KEY: 'test',
    TWILIO_ACCOUNT_SID: 'test',
    TWILIO_VERIFY_SERVICE_SID: 'test',
    TWILIO_API_KEY: 'test',
    TWILIO_API_SECRET: 'test',
    RAZORPAY_KEY_ID: 'rzp_test_phase5key',
    RAZORPAY_KEY_SECRET: 'phase5-key-secret',
    RAZORPAY_WEBHOOK_SECRET: 'phase5-webhook-secret',
    STATIC_OTP_ENABLED: 'false',
};

describe('HAP-002/HAP-005 environment validation', () => {
    it('rejects static OTP in production at the Nest boot configuration seam', async () => {
        await expect(
            ConfigModule.forRoot({
                ignoreEnvFile: true,
                validate: () =>
                    validateEnvironment({
                        ...valid,
                        STATIC_OTP_ENABLED: 'true',
                    }),
            }),
        ).rejects.toThrow('STATIC_OTP_ENABLED');
    });
    it('accepts production with static mode off and defaults off', () => {
        expect(envSchema.parse(valid).PROMETHEUS_ENABLED).toBe(false);
        expect(envSchema.parse(valid).STATIC_OTP_ENABLED).toBe(false);
        expect(
            envSchema.parse({ ...valid, STATIC_OTP_ENABLED: 'false' })
                .STATIC_OTP_ENABLED,
        ).toBe(false);
    });
    it.each(['TRUE', '1', 'yes', '', true])(
        'rejects nonliteral static setting %s',
        (value) => {
            expect(
                envSchema.safeParse({
                    ...valid,
                    NODE_ENV: 'test',
                    STATIC_OTP_ENABLED: value,
                }).success,
            ).toBe(false);
        },
    );
    it.each([
        'JWT_ACCESS_SECRET',
        'JWT_REFRESH_SECRET',
        'AUTH_RATE_LIMIT_SECRET',
    ])('rejects short %s without logging its value', (key) => {
        expect(() =>
            validateEnvironment({ ...valid, [key]: 'private-value' }),
        ).toThrow(`Invalid environment settings: ${key}`);
    });
    it.each(['', 'gs://hap', 'https://storage.example/hap', 'hap/path'])(
        'rejects invalid storage bucket %s',
        (bucket) => {
            expect(() =>
                validateEnvironment({
                    ...valid,
                    FIREBASE_STORAGE_BUCKET: bucket,
                }),
            ).toThrow('FIREBASE_STORAGE_BUCKET');
        },
    );
    it('rejects a short Razorpay secret without echoing the value', () => {
        expect(() =>
            validateEnvironment({
                ...valid,
                RAZORPAY_WEBHOOK_SECRET: 'short',
            }),
        ).toThrow(
            /^Invalid environment settings: RAZORPAY_WEBHOOK_SECRET\b/,
        );
    });
    it('rejects wildcard origins and trust-all proxies', () => {
        expect(
            envSchema.safeParse({ ...valid, CORS_ORIGINS: '*' }).success,
        ).toBe(false);
        expect(
            envSchema.safeParse({ ...valid, TRUST_PROXY: 'true' }).success,
        ).toBe(false);
    });
});
