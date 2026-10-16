import { performance } from 'node:perf_hooks';
import { Test } from '@nestjs/testing';
import {
    FastifyAdapter,
    NestFastifyApplication,
} from '@nestjs/platform-fastify';

import { AppModule } from '@/app.module';
import { configureApp } from '@/app.setup';
import { FIREBASE_STORAGE } from '@/integrations/firebase/firebase.constants';
import { TWILIO_CLIENT } from '@/integrations/twilio/twilio.constants';

const REQUESTS = 20;

async function main() {
    process.env.LOG_LEVEL = 'silent';
    const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(FIREBASE_STORAGE)
        .useValue({ file: () => undefined })
        .overrideProvider(TWILIO_CLIENT)
        .useValue({ verify: { v2: { services: () => undefined } } })
        .compile();
    const app = module.createNestApplication<NestFastifyApplication>(
        new FastifyAdapter({ trustProxy: false }),
    );
    try {
        await configureApp(app);
        await app.init();
        await app.getHttpAdapter().getInstance().ready();
        const timings: number[] = [];
        for (let index = 0; index < REQUESTS; index += 1) {
            const start = performance.now();
            const response = await app.inject({
                method: 'GET',
                url: '/api/v1/vehicles?lat=23.0225&lng=72.5714&radiusKm=25&sort=distance_asc&limit=20',
            });
            if (response.statusCode !== 200)
                throw new Error(`Unexpected HTTP ${response.statusCode}`);
            timings.push(performance.now() - start);
        }
        timings.sort((left, right) => left - right);
        const p95 = timings[Math.ceil(timings.length * 0.95) - 1];
        process.stdout.write(
            JSON.stringify({
                requests: REQUESTS,
                p95Ms: Number(p95.toFixed(2)),
                maxMs: Number(timings.at(-1)!.toFixed(2)),
            }) + '\n',
        );
    } finally {
        await app.close();
    }
}

void main();
