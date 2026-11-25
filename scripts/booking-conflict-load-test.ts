import './benchmark-env.bootstrap';

/*
 * Booking overlap harness. Logs in one customer and fires concurrent POST
 * /api/v1/bookings requests for the same vehicle window. Expect exactly one
 * pending_owner_approval hold and the rest conflict. Run against a disposable
 * database. This does not call Razorpay.
 */
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { Test } from '@nestjs/testing';
import {
    FastifyAdapter,
    NestFastifyApplication,
} from '@nestjs/platform-fastify';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { FIREBASE_STORAGE } from '../src/integrations/firebase/firebase.constants';
import { TWILIO_CLIENT } from '../src/integrations/twilio/twilio.constants';

const CONCURRENCY = Number(process.env.BOOKING_CONFLICT_CONCURRENCY ?? 32);

async function main() {
    process.env.LOG_LEVEL = 'silent';
    process.env.STATIC_OTP_ENABLED = 'true';
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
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

        const phone = `+9199${String(Date.now()).slice(-8)}`;
        const phoneNumber = phone.slice(-10);
        const login = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/verify-otp',
            payload: {
                countryCode: '+91',
                phoneNumber,
                code: phoneNumber.slice(-6),
            },
        });
        if (login.statusCode !== 200) {
            throw new Error(`Login failed with HTTP ${login.statusCode}`);
        }
        const customerId = login.json<{ data: { user: { id: string } } }>().data
            .user.id;
        const accessToken = login.json<{
            data: { accessToken: string };
        }>().data.accessToken;

        const ownerPhone = `+9198${String(Date.now()).slice(-8)}`;
        const ownerNumber = ownerPhone.slice(-10);
        const ownerLogin = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/verify-otp',
            payload: {
                countryCode: '+91',
                phoneNumber: ownerNumber,
                code: ownerNumber.slice(-6),
            },
        });
        const ownerId = ownerLogin.json<{ data: { user: { id: string } } }>().data
            .user.id;
        await pool.query(
            `INSERT INTO user_roles (user_id, role) VALUES ($1, 'owner')`,
            [ownerId],
        );
        await pool.query(
            `INSERT INTO owner_profiles (user_id, display_name) VALUES ($1, 'Conflict bench owner')`,
            [ownerId],
        );
        const city = await pool.query<{ id: string }>(
            `INSERT INTO cities (name, state, slug, latitude, longitude)
             VALUES ($1, 'Gujarat', $2, 23.0225, 72.5714) RETURNING id`,
            [`Bench ${randomUUID().slice(0, 8)}`, `bench-${randomUUID().slice(0, 8)}`],
        );
        const vehicle = await pool.query<{ id: string }>(
            `INSERT INTO vehicles (
                owner_id, brand, model, registration_number, manufacturing_year,
                seating_capacity, status, color, daily_rate, security_deposit,
                latitude, longitude, vehicle_type, transmission, fuel_type, area, city_id
            ) VALUES (
                $1, 'Bench', 'Conflict', $2, 2024, 2, 'active', 'Blue', 100, 0,
                23.022505, 72.571365, 'bike', 'manual', 'petrol', 'Bench', $3
            ) RETURNING id`,
            [
                ownerId,
                `GJ${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
                city.rows[0].id,
            ],
        );
        const vehicleId = vehicle.rows[0].id;
        await pool.query(
            `INSERT INTO user_documents (user_id, document_type, storage_key, status, expires_at)
             VALUES ($1, 'driving_license', $2, 'verified', now() + interval '5 years')`,
            [customerId, `uat/bench-license-${randomUUID()}`],
        );

        const start = new Date(Date.now() + 5 * 86_400_000);
        const end = new Date(start.getTime() + 2 * 86_400_000);
        const started = performance.now();
        const responses = await Promise.all(
            Array.from({ length: CONCURRENCY }, (_, index) =>
                app.inject({
                    method: 'POST',
                    url: '/api/v1/bookings',
                    headers: {
                        authorization: `Bearer ${accessToken}`,
                        'idempotency-key': `bench-conflict-${index}`,
                    },
                    payload: {
                        vehicleId,
                        startAt: start.toISOString(),
                        endAt: end.toISOString(),
                    },
                }),
            ),
        );
        const elapsedMs = Number((performance.now() - started).toFixed(2));
        const holds = responses.filter((item) => item.statusCode === 201).length;
        const conflicts = responses.filter(
            (item) => item.statusCode === 409,
        ).length;
        const others = responses.filter(
            (item) => item.statusCode !== 201 && item.statusCode !== 409,
        );
        const rowCount = (
            await pool.query<{ count: string }>(
                'SELECT count(*) FROM bookings WHERE vehicle_id = $1',
                [vehicleId],
            )
        ).rows[0].count;

        const summary = {
            concurrency: CONCURRENCY,
            holds,
            conflicts,
            unexpected: others.map((item) => item.statusCode),
            bookingRows: Number(rowCount),
            elapsedMs,
        };
        process.stdout.write(JSON.stringify(summary) + '\n');
        if (
            holds !== 1 ||
            conflicts !== CONCURRENCY - 1 ||
            Number(rowCount) !== 1 ||
            others.length > 0
        ) {
            process.exitCode = 1;
        }
    } finally {
        await app.close();
        await pool.end();
    }
}

void main();