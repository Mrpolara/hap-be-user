import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

console.log('database url ---->', process.env.DATABASE_URL);

export default defineConfig({
    dialect: 'postgresql',
    schema: './src/database/schema/index.ts',
    out: './drizzle',
    dbCredentials: { url: process.env.DATABASE_URL! },
});
