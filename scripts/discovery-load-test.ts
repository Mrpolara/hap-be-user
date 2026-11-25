import './benchmark-env.bootstrap';

/*
 * Local discovery latency harness. Boots one Nest instance and fires concurrent
 * anonymous GET /api/v1/vehicles requests through inject(). Records p95/max and
 * compares p95 to DISCOVERY_LOAD_P95_SLO_MS. This does not prove production
 * capacity. Pair with seed:discovery-perf on a disposable database when you
 * need a full catalog.
 */
import { performance } from 'node:perf_hooks';
import { Test } from '@nestjs/testing';
import {
    FastifyAdapter,
    NestFastifyApplication,
} from '@nestjs/platform-fastify';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { FIREBASE_STORAGE } from '../src/integrations/firebase/firebase.constants';
import { TWILIO_CLIENT } from '../src/integrations/twilio/twilio.constants';

const REQUESTS = Number(process.env.DISCOVERY_LOAD_REQUESTS ?? 40);
const CONCURRENCY = Number(process.env.DISCOVERY_LOAD_CONCURRENCY ?? 20);
const P95_SLO_MS = Number(process.env.DISCOVERY_LOAD_P95_SLO_MS ?? 750);

const discoveryUrl =
    '/api/v1/vehicles?lat=23.0225&lng=72.5714&radiusKm=25&sort=distance_asc&limit=20';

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
        for (let offset = 0; offset < REQUESTS; offset += CONCURRENCY) {
            const batch = Math.min(CONCURRENCY, REQUESTS - offset);
            const batchTimings = await Promise.all(
                Array.from({ length: batch }, async () => {
                    const start = performance.now();
                    const response = await app.inject({
                        method: 'GET',
                        url: discoveryUrl,
                    });
                    if (response.statusCode !== 200) {
                        throw new Error(`Unexpected HTTP ${response.statusCode}`);
                    }
                    return performance.now() - start;
                }),
            );
            timings.push(...batchTimings);
        }

        timings.sort((left, right) => left - right);
        const p95 = timings[Math.ceil(timings.length * 0.95) - 1]!;
        const summary = {
            requests: REQUESTS,
            concurrency: CONCURRENCY,
            p95Ms: Number(p95.toFixed(2)),
            maxMs: Number(timings.at(-1)!.toFixed(2)),
            p95SloMs: P95_SLO_MS,
            sloMet: p95 <= P95_SLO_MS,
        };
        process.stdout.write(JSON.stringify(summary) + '\n');
        if (!summary.sloMet) process.exitCode = 1;
    } finally {
        await app.close();
    }
}

void main();