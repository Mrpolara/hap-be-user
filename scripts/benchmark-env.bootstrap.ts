/*
 * Fills only missing env vars so local load harnesses can boot without a full
 * deployment file. Never weakens production validation; run these scripts with
 * explicit disposable DATABASE_URL and a populated .env when possible.
 */
const defaults: Record<string, string> = {
    NODE_ENV: 'development',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    DOCUMENT_ENCRYPTION_KEY: 'd'.repeat(64),
    AUTH_RATE_LIMIT_SECRET: 'c'.repeat(32),
    FIREBASE_CLIENT_EMAIL: 'bench@example.com',
    FIREBASE_PROJECT_ID: 'bench',
    FIREBASE_STORAGE_BUCKET: 'hap-bench',
    FIREBASE_PRIVATE_KEY: 'bench',
    TWILIO_ACCOUNT_SID: 'bench',
    TWILIO_VERIFY_SERVICE_SID: 'bench',
    TWILIO_API_KEY: 'bench',
    TWILIO_API_SECRET: 'bench',
    RAZORPAY_KEY_ID: 'rzp_test_benchkey',
    RAZORPAY_KEY_SECRET: 'bench-secret',
    RAZORPAY_WEBHOOK_SECRET: 'bench-webhook',
};

for (const [key, value] of Object.entries(defaults)) {
    if (!process.env[key]) process.env[key] = value;
}