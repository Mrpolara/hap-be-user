// Isolated fixture database only; no production credentials or external provider calls.
process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://vaidik@localhost/hap_phase0_test?host=/tmp&port=55432';
const testUrl = new URL(process.env.DATABASE_URL);
if (
    testUrl.pathname !== '/hap_phase0_test' ||
    !['localhost', '127.0.0.1'].includes(testUrl.hostname) ||
    (testUrl.searchParams.has('host') &&
        testUrl.searchParams.get('host') !== '/tmp')
) {
    throw new Error(
        'E2E requires the dedicated local hap_phase0_test database',
    );
}
Object.assign(process.env, {
    NODE_ENV: 'test',
    STATIC_OTP_ENABLED: 'true',
    LOG_LEVEL: 'silent',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    DOCUMENT_ENCRYPTION_KEY: 'd'.repeat(64),
    AUTH_RATE_LIMIT_SECRET: 'c'.repeat(32),
    JWT_ACCESS_TTL_SECONDS: '900',
    JWT_REFRESH_TTL_SECONDS: '2592000',
    CORS_ORIGINS: 'https://app.example.com',
    TRUST_PROXY: 'false',
    FIREBASE_CLIENT_EMAIL: 'test@example.com',
    FIREBASE_PROJECT_ID: 'test',
    FIREBASE_STORAGE_BUCKET: 'hap-test',
    FIREBASE_PRIVATE_KEY: 'test',
    TWILIO_ACCOUNT_SID: 'test',
    TWILIO_VERIFY_SERVICE_SID: 'test',
    TWILIO_API_KEY: 'test',
    TWILIO_API_SECRET: 'test',
    RAZORPAY_KEY_ID: 'rzp_test_phase5key',
    RAZORPAY_KEY_SECRET: 'phase5-key-secret',
    RAZORPAY_WEBHOOK_SECRET: 'phase5-webhook-secret',
});
