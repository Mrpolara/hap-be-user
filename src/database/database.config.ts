// src/database/database.config.ts

import { registerAs } from '@nestjs/config';

export const databaseConfig = registerAs('database', () => {
    const url = process.env.DATABASE_URL;

    if (!url) {
        throw new Error('DATABASE_URL is not configured');
    }

    return {
        url,
    };
});
