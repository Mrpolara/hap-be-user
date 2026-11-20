import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
    FastifyAdapter,
    NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { JwtService } from '@nestjs/jwt';
import { Pool } from 'pg';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { validateEnvironment } from '../src/config/env.validation';
import { configureApp } from '../src/app.setup';
import { runMigrations } from '../scripts/migrate';
import { PG_POOL } from '@/database/database.constants';
import { FIREBASE_STORAGE } from '@/integrations/firebase/firebase.constants';
import { TWILIO_CLIENT } from '@/integrations/twilio/twilio.constants';
import { BookingsService } from '@/modules/bookings/bookings.service';
import { PaymentsService } from '@/modules/payments/payments.service';
import { PayoutsService } from '@/modules/payouts/payouts.service';
import { AccountErasureStub } from '@/modules/users/account-erasure.stub';
import { UsersService } from '@/modules/users/users.service';
import { UsersAddressesService } from '@/modules/users/users-addresses/users-addresses.service';
import { UsersDocumentsService } from '@/modules/users/users-documents/users-documents.service';
import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import { AuthService } from '@/modules/auth/auth.service';
import { TokenService } from '@/modules/auth/token.service';
import { SessionRepository } from '@/modules/auth/session.repository';
import { AuthRateLimitsService } from '@/modules/auth/auth-rate-limits.service';
import type { OtpVerificationResult } from '@/modules/auth/auth.types';

function fetchTarget(input: unknown): string {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.toString();
    if (input instanceof Request) return input.url;
    return '';
}

function fetchPayload(body: unknown): string {
    return typeof body === 'string' ? body : '{}';
}

describe('Phase 0 real Postgres security gates', () => {
    let app: NestFastifyApplication;
    let pool: Pool;
    const twilioCalls = jest.fn();
    const storageFile = {
        getSignedUrl: jest
            .fn()
            .mockResolvedValue(['https://storage.example.com/signed']),
        getMetadata: jest.fn().mockResolvedValue([
            {
                size: '128',
                contentType: 'image/jpeg',
                generation: '1',
            },
        ]),
        download: jest
            .fn()
            .mockResolvedValue([Buffer.from([0xff, 0xd8, 0xff])]),
    };
    const storageBucket = { file: jest.fn(() => storageFile) };
    const phone = {
        countryCode: '+91',
        phoneNumber: '9876543210',
        code: '543210',
    };
    const body = (result: { json: <T>() => T }) =>
        result.json<{ success: boolean; data: OtpVerificationResult }>();
    const login = () =>
        app.inject({
            method: 'POST',
            url: '/api/v1/auth/verify-otp',
            payload: phone,
        });
    const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

    beforeAll(async () => {
        const migrationPool = new Pool({
            connectionString: process.env.DATABASE_URL,
        });
        try {
            await runMigrations(migrationPool);
        } finally {
            await migrationPool.end();
        }
        const module = await Test.createTestingModule({ imports: [AppModule] })
            .overrideProvider(TWILIO_CLIENT)
            .useValue({ verify: { v2: { services: twilioCalls } } })
            .overrideProvider(FIREBASE_STORAGE)
            .useValue(storageBucket)
            .compile();
        app = module.createNestApplication<NestFastifyApplication>(
            new FastifyAdapter({ trustProxy: false }),
            { rawBody: true },
        );
        await configureApp(app);
        await app.init();
        await app.getHttpAdapter().getInstance().ready();
        pool = app.get<Pool>(PG_POOL);
    }, 30000);
    beforeEach(async () => {
        await pool.query(
            'TRUNCATE users, cities, master_features, auth_rate_limits CASCADE',
        );
        await pool.query(
            `UPDATE platform_settings
             SET required_vehicle_document_types = ARRAY['rc','insurance','puc']::vehicle_document_type[],
                 required_commercial_vehicle_document_types = ARRAY['rc','insurance','puc','commercial_permit']::vehicle_document_type[],
                 cancellation_fee_bps = 0,
                 payment_deadline_minutes = 30,
                 owner_approval_deadline_minutes = 1440,
                 dispute_window_days = 7
             WHERE id = 1`,
        );
        jest.clearAllMocks();
    });
    afterAll(async () => {
        if (app) await app.close();
    });

    it('Phase1 concurrent provisioning creates one identity and one customer role', async () => {
        const db = app.get<DrizzleDb>(DRIZZLE_DB);
        const users = app.get(UsersService);
        const identities = await Promise.all(
            Array.from({ length: 20 }, () =>
                db.transaction((tx) =>
                    users.findOrCreateByPhone(
                        {
                            countryCode: '91',
                            phoneNumber: '9876543210',
                            phoneE164: '+919876543210',
                        },
                        tx,
                    ),
                ),
            ),
        );
        expect(new Set(identities.map((item) => item.user.id)).size).toBe(1);
        expect(identities.filter((item) => item.created)).toHaveLength(1);
        const rows = await pool.query<{ count: string }>(
            'SELECT count(*) FROM user_roles',
        );
        expect(rows.rows[0].count).toBe('1');
        expect(
            identities.every(
                (item) =>
                    item.user.language === null && item.user.firstName === null,
            ),
        ).toBe(true);
    });

    it('Phase1 auth contract preserves one new user across 20 concurrent OTP sessions', async () => {
        // Isolate transaction concurrency from the five-attempt phone budget.
        // Separate HTTP tests exercise the real, unmodified rate limits.
        const consume = jest
            .spyOn(app.get(AuthRateLimitsService), 'consume')
            .mockResolvedValue(undefined);
        let responses: OtpVerificationResult[];
        try {
            responses = await Promise.all(
                Array.from({ length: 20 }, () =>
                    app
                        .get(AuthService)
                        .verifyOtp(
                            phone.countryCode,
                            phone.phoneNumber,
                            phone.code,
                        ),
                ),
            );
        } finally {
            consume.mockRestore();
        }
        expect(
            new Set(responses.map((response) => response.user.id)).size,
        ).toBe(1);
        expect(responses.filter((response) => response.isNewUser)).toHaveLength(
            1,
        );
        for (const response of responses) {
            expect(response.isOnboarded).toBe(false);
            expect(response.roles).toEqual(['customer']);
        }
        const counts = await pool.query<{
            users: string;
            roles: string;
            sessions: string;
        }>(`SELECT (SELECT count(*) FROM users) AS users,
            (SELECT count(*) FROM user_roles) AS roles,
            (SELECT count(*) FROM sessions) AS sessions`);
        expect(counts.rows[0]).toEqual({
            users: '1',
            roles: '1',
            sessions: '20',
        });
        const tokens = app.get(TokenService);
        const sessionIds = await Promise.all(
            responses.map(async (response) => {
                const access = await tokens.verifyAccessToken(
                    response.accessToken,
                );
                const refresh = await tokens.verifyRefreshToken(
                    response.refreshToken,
                );
                expect(access).toMatchObject({
                    sub: response.user.id,
                    type: 'access',
                });
                expect(refresh).toMatchObject({
                    sub: response.user.id,
                    sid: access.sid,
                    type: 'refresh',
                });
                const stored = await pool.query<{
                    user_id: string;
                    refresh_token_hash: string;
                    revoked_at: Date | null;
                }>(
                    'SELECT user_id, refresh_token_hash, revoked_at FROM sessions WHERE id=$1',
                    [access.sid],
                );
                expect(stored.rows).toEqual([
                    {
                        user_id: response.user.id,
                        refresh_token_hash: createHash('sha256')
                            .update(response.refreshToken)
                            .digest('hex'),
                        revoked_at: null,
                    },
                ]);
                return access.sid;
            }),
        );
        expect(new Set(sessionIds).size).toBe(20);
    });

    it('Phase1 returns normalized user contract and removes old profile route', async () => {
        const tokens = body(await login()).data;
        expect(tokens.roles).toEqual(['customer']);
        expect(tokens.isOnboarded).toBe(false);
        expect(tokens.user.countryCode).toBe('+91');
        expect(Object.keys(tokens).sort()).toEqual([
            'accessToken',
            'isNewUser',
            'isOnboarded',
            'refreshToken',
            'roles',
            'user',
        ]);
        expect(Object.keys(tokens.user).sort()).toEqual([
            'countryCode',
            'email',
            'firstName',
            'id',
            'language',
            'lastName',
            'phoneNumber',
            'profilePicture',
        ]);
        expect({
            responseKeys: Object.keys(tokens).sort(),
            userKeys: Object.keys(tokens.user).sort(),
        }).toMatchInlineSnapshot(`
            {
              "responseKeys": [
                "accessToken",
                "isNewUser",
                "isOnboarded",
                "refreshToken",
                "roles",
                "user",
              ],
              "userKeys": [
                "countryCode",
                "email",
                "firstName",
                "id",
                "language",
                "lastName",
                "phoneNumber",
                "profilePicture",
              ],
            }
        `);
        const profile = await app.inject({
            method: 'GET',
            url: '/api/v1/users/me',
            headers: bearer(tokens.accessToken),
        });
        expect(profile.statusCode).toBe(200);
        expect(
            profile.json<{ data: { documents: unknown[] } }>().data.documents,
        ).toEqual([]);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/customers/me',
                    headers: bearer(tokens.accessToken),
                })
            ).statusCode,
        ).toBe(404);
        expect(
            (
                await app.inject({
                    method: 'PATCH',
                    url: '/api/v1/users/me',
                    headers: bearer(tokens.accessToken),
                    payload: {},
                })
            ).statusCode,
        ).toBe(422);
        expect(
            (
                await app.inject({
                    method: 'PATCH',
                    url: '/api/v1/users/me',
                    headers: bearer(tokens.accessToken),
                    payload: { language: 'eng' },
                })
            ).statusCode,
        ).toBe(422);
        const response = await app.inject({
            method: 'PATCH',
            url: '/api/v1/users/me',
            headers: bearer(tokens.accessToken),
            payload: { firstName: 'Asha' },
        });
        expect(response.statusCode).toBe(200);
        expect(
            response.json<{ data: { isOnboarded: boolean } }>().data
                .isOnboarded,
        ).toBe(true);
        const language = await app.inject({
            method: 'PATCH',
            url: '/api/v1/users/me',
            headers: bearer(tokens.accessToken),
            payload: { language: 'gu' },
        });
        expect(language.statusCode).toBe(200);
        expect(
            language.json<{ data: { user: { language: string } } }>().data.user
                .language,
        ).toBe('gu');
    });

    it('Phase1 soft deletion prevents login and existing-session access', async () => {
        const tokens = body(await login()).data;
        await pool.query('UPDATE users SET deleted_at=now()');
        expect((await login()).statusCode).toBe(403);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(tokens.accessToken),
                })
            ).statusCode,
        ).toBe(401);
    });

    it('Phase1 account deletion sets deleted_at and keeps KYC rows', async () => {
        const tokens = body(await login()).data;
        const document = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/documents',
            headers: bearer(tokens.accessToken),
            payload: {
                documentType: 'identity',
                storageKey: `uat/users/${tokens.user.id}/documents/${randomUUID()}`,
            },
        });
        expect(document.statusCode).toBe(201);
        const deleted = await app.inject({
            method: 'DELETE',
            url: '/api/v1/users/me',
            headers: bearer(tokens.accessToken),
        });
        expect(deleted.statusCode).toBe(200);
        expect(deleted.json()).toEqual({
            success: true,
            message: 'Account deleted successfully',
            data: { deletedAt: expect.any(String) as unknown },
        });
        const stored = await pool.query<{
            deleted_at: Date;
            phone_e164: string;
            documents: string;
        }>(
            `SELECT u.deleted_at, u.phone_e164,
                (SELECT count(*) FROM user_documents d WHERE d.user_id = u.id) AS documents
             FROM users u`,
        );
        expect(stored.rows[0].deleted_at).not.toBeNull();
        expect(stored.rows[0].phone_e164).toBe('+919876543210');
        expect(stored.rows[0].documents).toBe('1');
        const again = await app.get(UsersService).deleteAccount(tokens.user.id);
        expect(again.deletedAt).toBe(
            deleted.json<{ data: { deletedAt: string } }>().data.deletedAt,
        );
        expect((await login()).statusCode).toBe(403);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(tokens.accessToken),
                })
            ).statusCode,
        ).toBe(401);
    });

    it('Phase1 logout revokes only the current session', async () => {
        const first = body(await login()).data;
        const second = body(await login()).data;
        const logout = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/logout',
            headers: bearer(first.accessToken),
        });
        expect(logout.statusCode).toBe(200);
        expect(logout.json()).toEqual({
            success: true,
            message: 'Logged out successfully',
            data: null,
        });
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(first.accessToken),
                })
            ).statusCode,
        ).toBe(401);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(second.accessToken),
                })
            ).statusCode,
        ).toBe(200);
    });

    it('Phase1 logout-all revokes every session for the user', async () => {
        const first = body(await login()).data;
        const second = body(await login()).data;
        const logout = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/logout-all',
            headers: bearer(second.accessToken),
        });
        expect(logout.statusCode).toBe(200);
        expect(logout.json()).toEqual({
            success: true,
            message: 'All sessions revoked successfully',
            data: null,
        });
        for (const token of [first.accessToken, second.accessToken]) {
            expect(
                (
                    await app.inject({
                        method: 'GET',
                        url: '/api/v1/users/me',
                        headers: bearer(token),
                    })
                ).statusCode,
            ).toBe(401);
        }
    });

    it('Phase1 role revocation is enforced by RolesGuard on the next request', async () => {
        const tokens = body(await login()).data;
        const pending = () =>
            app.inject({
                method: 'GET',
                url: '/api/v1/admin/vehicles',
                headers: bearer(tokens.accessToken),
            });
        expect((await pending()).statusCode).toBe(403);
        await pool.query(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, 'platform_admin')",
            [tokens.user.id],
        );
        expect((await pending()).statusCode).toBe(200);
        await pool.query(
            "UPDATE user_roles SET revoked_at = now() WHERE user_id = $1 AND role = 'platform_admin'",
            [tokens.user.id],
        );
        expect((await pending()).statusCode).toBe(403);
    });

    it('Phase1 erasure stub reads retention settings and does not delete', async () => {
        const tokens = body(await login()).data;
        await pool.query(
            `INSERT INTO user_documents (user_id, document_type, storage_key, status, verified_at)
             VALUES ($1, 'identity', $2, 'verified', now() - interval '3 years')`,
            [
                tokens.user.id,
                `uat/users/${tokens.user.id}/documents/${randomUUID()}`,
            ],
        );
        await pool.query(
            "UPDATE users SET deleted_at = now() - interval '3 years' WHERE id = $1",
            [tokens.user.id],
        );
        const before = await pool.query<{ documents: string; users: string }>(
            `SELECT (SELECT count(*) FROM user_documents) AS documents,
                    (SELECT count(*) FROM users) AS users`,
        );
        try {
            await pool.query(
                'UPDATE platform_settings SET kyc_retention_years = 1, account_erasure_policy_confirmed = false WHERE id = 1',
            );
            const eligible = await app.get(AccountErasureStub).evaluate();
            expect(eligible.executed).toBe(false);
            expect(eligible.retentionYears).toBe(1);
            expect(eligible.policyConfirmed).toBe(false);
            expect(eligible.eligibleCount).toBe(1);
            expect(eligible.statement).toContain('does not run');
            expect(eligible.statement).toContain('does not delete');
            await pool.query(
                'UPDATE platform_settings SET kyc_retention_years = 10 WHERE id = 1',
            );
            const waiting = await app.get(AccountErasureStub).evaluate();
            expect(waiting.retentionYears).toBe(10);
            expect(waiting.eligibleCount).toBe(0);
            expect(waiting.withinRetentionCount).toBe(1);
            await pool.query(
                'UPDATE users SET lawful_hold_reason = $2 WHERE id = $1',
                [tokens.user.id, 'tax assessment'],
            );
            await pool.query(
                'UPDATE platform_settings SET kyc_retention_years = 1 WHERE id = 1',
            );
            const held = await app.get(AccountErasureStub).evaluate();
            expect(held.eligibleCount).toBe(0);
            expect(held.heldCount).toBe(1);
            const after = await pool.query<{
                documents: string;
                users: string;
            }>(
                `SELECT (SELECT count(*) FROM user_documents) AS documents,
                        (SELECT count(*) FROM users) AS users`,
            );
            expect(after.rows[0]).toEqual(before.rows[0]);
        } finally {
            await pool.query(
                `UPDATE platform_settings
                 SET kyc_retention_years = 1,
                     account_erasure_policy_confirmed = false,
                     updated_at = now()
                 WHERE id = 1`,
            );
        }
    });

    it('Phase1 profile and document reads do not move retention anchors', async () => {
        const tokens = body(await login()).data;
        const created = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/documents',
            headers: bearer(tokens.accessToken),
            payload: {
                documentType: 'identity',
                storageKey: `uat/users/${tokens.user.id}/documents/${randomUUID()}`,
            },
        });
        expect(created.statusCode).toBe(201);
        await pool.query(
            "UPDATE user_documents SET verified_at = now() - interval '1 year', updated_at = now() - interval '1 year'",
        );
        await pool.query(
            "UPDATE users SET updated_at = now() - interval '1 year' WHERE id = $1",
            [tokens.user.id],
        );
        const before = await pool.query<{
            verified_at: Date;
            document_updated_at: Date;
            user_updated_at: Date;
        }>(
            `SELECT d.verified_at, d.updated_at AS document_updated_at, u.updated_at AS user_updated_at
             FROM user_documents d JOIN users u ON u.id = d.user_id`,
        );
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me/documents',
                    headers: bearer(tokens.accessToken),
                })
            ).statusCode,
        ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(tokens.accessToken),
                })
            ).statusCode,
        ).toBe(200);
        const after = await pool.query<{
            verified_at: Date;
            document_updated_at: Date;
            user_updated_at: Date;
        }>(
            `SELECT d.verified_at, d.updated_at AS document_updated_at, u.updated_at AS user_updated_at
             FROM user_documents d JOIN users u ON u.id = d.user_id`,
        );
        expect(after.rows[0].verified_at.toISOString()).toBe(
            before.rows[0].verified_at.toISOString(),
        );
        expect(after.rows[0].document_updated_at.toISOString()).toBe(
            before.rows[0].document_updated_at.toISOString(),
        );
        expect(after.rows[0].user_updated_at.toISOString()).toBe(
            before.rows[0].user_updated_at.toISOString(),
        );
    });

    it('Phase3 grants the owner role transactionally and enforces it from the database', async () => {
        const customer = body(await login()).data;
        const denied = await app.inject({
            method: 'GET',
            url: '/api/v1/owners/me',
            headers: bearer(customer.accessToken),
        });
        expect(denied.statusCode).toBe(403);

        const create = await app.inject({
            method: 'POST',
            url: '/api/v1/owners/me',
            headers: bearer(customer.accessToken),
            payload: { displayName: 'HAP Test Rentals' },
        });
        expect(create.statusCode).toBe(201);
        expect(create.json<{ data: { displayName: string } }>().data).toEqual(
            expect.objectContaining({ displayName: 'HAP Test Rentals' }),
        );
        expect(
            (
                await pool.query<{ role: string }>(
                    "SELECT role FROM user_roles WHERE user_id=$1 AND role='owner' AND revoked_at IS NULL",
                    [customer.user.id],
                )
            ).rows,
        ).toEqual([{ role: 'owner' }]);

        const ownerProfile = await app.inject({
            method: 'GET',
            url: '/api/v1/owners/me',
            headers: bearer(customer.accessToken),
        });
        expect(ownerProfile.statusCode).toBe(200);
        const repeat = await app.inject({
            method: 'POST',
            url: '/api/v1/owners/me',
            headers: bearer(customer.accessToken),
            payload: { displayName: 'HAP Test Rentals' },
        });
        expect(repeat.statusCode).toBe(409);

        await pool.query(
            "UPDATE user_roles SET revoked_at=now() WHERE user_id=$1 AND role='owner'",
            [customer.user.id],
        );
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/owners/me',
                    headers: bearer(customer.accessToken),
                })
            ).statusCode,
        ).toBe(403);
    });

    it('Phase3 scopes signed vehicle uploads to the owner and prevents draft activation', async () => {
        const owner = body(await login()).data;
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/owners/me',
                    headers: bearer(owner.accessToken),
                    payload: { displayName: 'Vehicle Owner' },
                })
            ).statusCode,
        ).toBe(201);
        const city = (
            await pool.query<{ id: string }>(
                `INSERT INTO cities (name, state, slug, latitude, longitude)
                 VALUES ('Test City', 'Test State', 'test-city', 20, 70) RETURNING id`,
            )
        ).rows[0];
        const create = await app.inject({
            method: 'POST',
            url: '/api/v1/owners/vehicles',
            headers: bearer(owner.accessToken),
            payload: {
                brand: 'HAP',
                model: 'Test',
                registrationNumber: 'GJ 01 TEST 1',
                manufacturingYear: 2025,
                seatingCapacity: 2,
                color: 'Blue',
                dailyRate: '100.00',
                latitude: 20,
                longitude: 70,
                commercialUse: false,
                vehicleType: 'bike',
                transmission: 'manual',
                fuelType: 'petrol',
                area: 'Test area',
                cityId: city.id,
            },
        });
        expect(create.statusCode).toBe(201);
        const vehicleId = create.json<{ data: { id: string } }>().data.id;
        const upload = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/vehicles/${vehicleId}/uploads`,
            headers: bearer(owner.accessToken),
            payload: { purpose: 'image', contentType: 'image/jpeg' },
        });
        expect(upload.statusCode).toBe(201);
        const storageKey = upload.json<{ data: { storageKey: string } }>().data
            .storageKey;
        expect(storageKey).toContain(`/vehicles/${vehicleId}/images/`);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/vehicles/${vehicleId}/images`,
                    headers: bearer(owner.accessToken),
                    payload: { storageKey, isPrimary: true },
                })
            ).statusCode,
        ).toBe(201);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/vehicles/${vehicleId}/submit`,
                    headers: bearer(owner.accessToken),
                })
            ).statusCode,
        ).toBe(400);
        await pool.query(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, 'platform_admin')",
            [owner.user.id],
        );
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/admin/vehicles/${vehicleId}/approve`,
                    headers: bearer(owner.accessToken),
                })
            ).statusCode,
        ).toBe(404);
    });

    it('Phase3 owner mutations return 404 outside ownership and never leave invalid primary state', async () => {
        const owner = body(await login()).data;
        await app.inject({
            method: 'POST',
            url: '/api/v1/owners/me',
            headers: bearer(owner.accessToken),
            payload: { displayName: 'First Owner' },
        });
        const other = await app
            .get(AuthService)
            .verifyOtp('+91', '9876543211', '543211');
        await app.inject({
            method: 'POST',
            url: '/api/v1/owners/me',
            headers: bearer(other.accessToken),
            payload: { displayName: 'Second Owner' },
        });
        const city = (
            await pool.query<{ id: string }>(
                `INSERT INTO cities (name, state, slug, latitude, longitude)
                 VALUES ('Another City', 'Test State', 'another-city', 20, 70) RETURNING id`,
            )
        ).rows[0];
        const vehicle = await app.inject({
            method: 'POST',
            url: '/api/v1/owners/vehicles',
            headers: bearer(owner.accessToken),
            payload: {
                brand: 'HAP',
                model: 'Two',
                registrationNumber: 'GJ 01 TEST 2',
                manufacturingYear: 2025,
                seatingCapacity: 2,
                color: 'Blue',
                dailyRate: '100.00',
                latitude: 20,
                longitude: 70,
                commercialUse: false,
                vehicleType: 'bike',
                transmission: 'manual',
                fuelType: 'petrol',
                area: 'Test',
                cityId: city.id,
            },
        });
        const vehicleId = vehicle.json<{ data: { id: string } }>().data.id;
        expect(
            (
                await app.inject({
                    method: 'PATCH',
                    url: `/api/v1/owners/vehicles/${vehicleId}`,
                    headers: bearer(other.accessToken),
                    payload: { color: 'Red' },
                })
            ).statusCode,
        ).toBe(404);
        await pool.query(
            `INSERT INTO vehicle_images (vehicle_id, storage_key, is_primary)
             VALUES ($1, $2, true)`,
            [
                vehicleId,
                `uat/owners/${owner.user.id}/vehicles/${vehicleId}/images/${randomUUID()}`,
            ],
        );
        expect(
            (
                await app.inject({
                    method: 'PATCH',
                    url: `/api/v1/owners/vehicles/${vehicleId}/images/${randomUUID()}/primary`,
                    headers: bearer(owner.accessToken),
                })
            ).statusCode,
        ).toBe(404);
        expect(
            (
                await pool.query<{ count: string }>(
                    'SELECT count(*) FROM vehicle_images WHERE vehicle_id=$1 AND is_primary',
                    [vehicleId],
                )
            ).rows[0].count,
        ).toBe('1');
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/vehicles/${vehicleId}/blocks`,
                    headers: bearer(other.accessToken),
                    payload: {
                        startsAt: '2027-01-01T00:00:00.000Z',
                        endsAt: '2027-01-02T00:00:00.000Z',
                    },
                })
            ).statusCode,
        ).toBe(404);
    });

    it('Phase3 enforces fixed admin permissions and records document review audits', async () => {
        const user = body(await login()).data;
        const document = (
            await pool.query<{ id: string }>(
                `INSERT INTO user_documents (user_id, document_type, storage_key)
                 VALUES ($1, 'identity', $2) RETURNING id`,
                [
                    user.user.id,
                    `uat/users/${user.user.id}/documents/${randomUUID()}`,
                ],
            )
        ).rows[0];
        await pool.query(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, 'sub_admin')",
            [user.user.id],
        );
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/admin/vehicles',
                    headers: bearer(user.accessToken),
                })
            ).statusCode,
        ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/admin/documents/${document.id}/verify`,
                    headers: bearer(user.accessToken),
                })
            ).statusCode,
        ).toBe(403);
        await pool.query(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, 'platform_admin')",
            [user.user.id],
        );
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/admin/documents/${document.id}/verify`,
                    headers: bearer(user.accessToken),
                })
            ).statusCode,
        ).toBe(201);
        expect(
            (
                await pool.query<{ count: string }>(
                    `SELECT count(*) FROM audit_logs
                     WHERE actor_id=$1 AND action='user_document.verified' AND entity_id=$2`,
                    [user.user.id, document.id],
                )
            ).rows[0].count,
        ).toBe('1');
    });

    it('Phase3 rejects malformed owner inputs without 5xx responses', async () => {
        const owner = body(await login()).data;
        await app.inject({
            method: 'POST',
            url: '/api/v1/owners/me',
            headers: bearer(owner.accessToken),
            payload: { displayName: 'Fuzz Owner' },
        });
        const payloads: unknown[] = [
            null,
            [],
            { unknown: true },
            { brand: 5 },
            { manufacturingYear: -1, commercialUse: 'yes' },
            { latitude: 999, longitude: -999 },
        ];
        for (const payload of payloads) {
            const response = await app.inject({
                method: 'POST',
                url: '/api/v1/owners/vehicles',
                headers: bearer(owner.accessToken),
                payload: payload as never,
            });
            expect(response.statusCode).toBeLessThan(500);
        }
        for (const url of [
            '/api/v1/owners/vehicles/not-a-uuid',
            '/api/v1/owners/vehicles/not-a-uuid/submit',
            '/api/v1/owners/vehicles/not-a-uuid/blocks',
            '/api/v1/admin/vehicles/not-a-uuid/approve',
        ]) {
            const response = await app.inject({
                method: 'POST',
                url,
                headers: bearer(owner.accessToken),
                payload: {},
            });
            expect(response.statusCode).toBeLessThan(500);
        }
    });

    it('Phase3 state-machine traces cannot activate a draft without admin review', async () => {
        const owner = body(await login()).data;
        await app.inject({
            method: 'POST',
            url: '/api/v1/owners/me',
            headers: bearer(owner.accessToken),
            payload: { displayName: 'State Owner' },
        });
        const city = (
            await pool.query<{ id: string }>(
                `INSERT INTO cities (name, state, slug, latitude, longitude) VALUES ('State City', 'Test', 'state-city', 20, 70) RETURNING id`,
            )
        ).rows[0];
        const created = await app.inject({
            method: 'POST',
            url: '/api/v1/owners/vehicles',
            headers: bearer(owner.accessToken),
            payload: {
                brand: 'HAP',
                model: 'State',
                registrationNumber: 'GJ STATE 1',
                manufacturingYear: 2025,
                seatingCapacity: 2,
                color: 'Black',
                dailyRate: '100.00',
                latitude: 20,
                longitude: 70,
                commercialUse: false,
                vehicleType: 'bike',
                transmission: 'manual',
                fuelType: 'petrol',
                area: 'State',
                cityId: city.id,
            },
        });
        const vehicleId = created.json<{ data: { id: string } }>().data.id;
        await pool.query(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, 'platform_admin')",
            [owner.user.id],
        );
        const commands = [
            'owner-active',
            'owner-inactive',
            'admin-approve',
            'admin-reject',
        ] as const;
        let seed = 71;
        for (let step = 0; step < 40; step++) {
            seed = (seed * 1103515245 + 12345) >>> 0;
            const command = commands[seed % commands.length];
            if (command === 'owner-active' || command === 'owner-inactive')
                await app.inject({
                    method: 'PATCH',
                    url: `/api/v1/owners/vehicles/${vehicleId}/status`,
                    headers: bearer(owner.accessToken),
                    payload: {
                        status:
                            command === 'owner-active' ? 'active' : 'inactive',
                    },
                });
            else
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/admin/vehicles/${vehicleId}/${command === 'admin-approve' ? 'approve' : 'reject'}`,
                    headers: bearer(owner.accessToken),
                    payload:
                        command === 'admin-reject' ? { reason: 'trace' } : {},
                });
            const row = (
                await pool.query<{
                    status: string;
                    reviewed_by: string | null;
                }>('SELECT status, reviewed_by FROM vehicles WHERE id=$1', [
                    vehicleId,
                ])
            ).rows[0];
            expect(row.status).not.toBe('active');
            expect(row.reviewed_by).toBeNull();
        }
    });

    it('Phase3 authorization matrix scopes owner data and restricts admin review', async () => {
        const owner = body(await login()).data;
        const other = await app
            .get(AuthService)
            .verifyOtp('+91', '9876543212', '543212');
        const admin = await app
            .get(AuthService)
            .verifyOtp('+91', '9876543213', '543213');
        await pool.query(
            `INSERT INTO owner_profiles (user_id, display_name) VALUES ($1, 'Owner'), ($2, 'Other')`,
            [owner.user.id, other.user.id],
        );
        await pool.query(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, 'owner'), ($2, 'owner'), ($3, 'platform_admin')",
            [owner.user.id, other.user.id, admin.user.id],
        );
        const city = (
            await pool.query<{ id: string }>(
                `INSERT INTO cities (name, state, slug, latitude, longitude) VALUES ('Matrix City', 'Test', 'matrix-city', 20, 70) RETURNING id`,
            )
        ).rows[0];
        const vehicle = (
            await pool.query<{ id: string }>(
                `INSERT INTO vehicles (owner_id, brand, model, registration_number, manufacturing_year, seating_capacity, color, daily_rate, latitude, longitude, commercial_use, vehicle_type, transmission, fuel_type, area, city_id) VALUES ($1, 'HAP', 'Matrix', 'GJ MATRIX 1', 2025, 2, 'Black', 100, 20, 70, false, 'bike', 'manual', 'petrol', 'Matrix', $2) RETURNING id`,
                [owner.user.id, city.id],
            )
        ).rows[0];
        const ownerRoute = `/api/v1/owners/vehicles/${vehicle.id}`;
        for (const [headers, expected] of [
            [{}, 401],
            [bearer(other.accessToken), 404],
            [bearer(owner.accessToken), 200],
            [bearer(admin.accessToken), 403],
        ] as const) {
            expect(
                (await app.inject({ method: 'GET', url: ownerRoute, headers }))
                    .statusCode,
            ).toBe(expected);
        }
        for (const [headers, expected] of [
            [{}, 401],
            [bearer(owner.accessToken), 403],
            [bearer(other.accessToken), 403],
            [bearer(admin.accessToken), 200],
        ] as const) {
            expect(
                (
                    await app.inject({
                        method: 'GET',
                        url: '/api/v1/admin/vehicles',
                        headers,
                    })
                ).statusCode,
            ).toBe(expected);
        }
    });

    const fleetPayload = (
        cityId: string,
        registrationNumber: string,
        commercialUse = false,
    ) => ({
        brand: 'HAP',
        model: 'Fleet',
        registrationNumber,
        manufacturingYear: 2025,
        seatingCapacity: 2,
        color: 'Blue',
        dailyRate: '100.00',
        latitude: 20,
        longitude: 70,
        commercialUse,
        vehicleType: 'bike',
        transmission: 'manual',
        fuelType: 'petrol',
        area: 'Fleet area',
        cityId,
    });

    const becomeOwner = async (accessToken: string, displayName: string) => {
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/owners/me',
                    headers: bearer(accessToken),
                    payload: { displayName },
                })
            ).statusCode,
        ).toBe(201);
    };

    const insertCity = async (slug: string) =>
        (
            await pool.query<{ id: string }>(
                `INSERT INTO cities (name, state, slug, latitude, longitude)
                 VALUES ($1, 'Test', $2, 20, 70) RETURNING id`,
                [slug, slug],
            )
        ).rows[0].id;

    const createFleetVehicle = async (
        accessToken: string,
        cityId: string,
        registrationNumber: string,
        commercialUse = false,
    ) => {
        const response = await app.inject({
            method: 'POST',
            url: '/api/v1/owners/vehicles',
            headers: bearer(accessToken),
            payload: fleetPayload(cityId, registrationNumber, commercialUse),
        });
        expect(response.statusCode).toBe(201);
        return response.json<{
            data: {
                id: string;
                status: string;
                images: unknown[];
                documents: unknown[];
                features: unknown[];
            };
        }>().data;
    };

    const vehicleUploadKey = async (
        accessToken: string,
        vehicleId: string,
        purpose: 'image' | 'document',
    ) => {
        const response = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/vehicles/${vehicleId}/uploads`,
            headers: bearer(accessToken),
            payload: { purpose, contentType: 'image/jpeg' },
        });
        expect(response.statusCode).toBe(201);
        return response.json<{ data: { storageKey: string } }>().data
            .storageKey;
    };

    const addFleetImage = async (
        accessToken: string,
        vehicleId: string,
        isPrimary: boolean,
    ) => {
        const storageKey = await vehicleUploadKey(
            accessToken,
            vehicleId,
            'image',
        );
        const response = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/vehicles/${vehicleId}/images`,
            headers: bearer(accessToken),
            payload: { storageKey, isPrimary },
        });
        expect(response.statusCode).toBe(201);
        return response.json<{ data: { sortOrder: number } }>().data;
    };

    const addFleetDocument = (
        accessToken: string,
        vehicleId: string,
        documentType: string,
        extra: { documentNumber?: string; expiresAt?: string } = {},
    ) =>
        vehicleUploadKey(accessToken, vehicleId, 'document').then(
            (storageKey) =>
                app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/vehicles/${vehicleId}/documents`,
                    headers: bearer(accessToken),
                    payload: { documentType, storageKey, ...extra },
                }),
        );

    const grantPlatformAdmin = (userId: string) =>
        pool.query(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, 'platform_admin')",
            [userId],
        );

    const vehicleRow = (vehicleId: string) =>
        pool.query<{
            status: string;
            reviewed_by: string | null;
            commercial_use: boolean;
        }>(
            'SELECT status, reviewed_by, commercial_use FROM vehicles WHERE id=$1',
            [vehicleId],
        );

    it('Phase2 fleet list returns only the caller vehicles', async () => {
        const owner = body(await login()).data;
        const other = await app
            .get(AuthService)
            .verifyOtp('+91', '9876543221', '543221');
        const stranger = await app
            .get(AuthService)
            .verifyOtp('+91', '9876543222', '543222');
        await becomeOwner(owner.accessToken, 'Fleet Owner A');
        await becomeOwner(other.accessToken, 'Fleet Owner B');
        const cityId = await insertCity('phase2-fleet');
        const ownVehicle = await createFleetVehicle(
            owner.accessToken,
            cityId,
            'GJ 01 FLEET A',
        );
        const otherVehicle = await createFleetVehicle(
            other.accessToken,
            cityId,
            'GJ 01 FLEET B',
        );
        expect(ownVehicle.images).toEqual([]);
        expect(ownVehicle.documents).toEqual([]);
        expect(ownVehicle.features).toEqual([]);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/owners/vehicles',
                })
            ).statusCode,
        ).toBe(401);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/owners/vehicles',
                    headers: bearer(stranger.accessToken),
                })
            ).statusCode,
        ).toBe(403);
        const ownList = await app.inject({
            method: 'GET',
            url: '/api/v1/owners/vehicles',
            headers: bearer(owner.accessToken),
        });
        const otherList = await app.inject({
            method: 'GET',
            url: '/api/v1/owners/vehicles',
            headers: bearer(other.accessToken),
        });
        expect(ownList.statusCode).toBe(200);
        expect(otherList.statusCode).toBe(200);
        expect(
            ownList.json<{ data: { id: string; ownerId: string }[] }>().data,
        ).toEqual([
            expect.objectContaining({
                id: ownVehicle.id,
                ownerId: owner.user.id,
            }),
        ]);
        expect(
            otherList
                .json<{ data: { id: string }[] }>()
                .data.map((vehicle) => vehicle.id),
        ).toEqual([otherVehicle.id]);
    });

    it('Phase2 assigns image order, encrypts document numbers, and conflicts on a live duplicate', async () => {
        const owner = body(await login()).data;
        await becomeOwner(owner.accessToken, 'Document Owner');
        const cityId = await insertCity('phase2-docs');
        const vehicle = await createFleetVehicle(
            owner.accessToken,
            cityId,
            'GJ 01 DOCS 1',
        );
        const firstImage = await addFleetImage(
            owner.accessToken,
            vehicle.id,
            true,
        );
        const secondImage = await addFleetImage(
            owner.accessToken,
            vehicle.id,
            false,
        );
        expect([firstImage.sortOrder, secondImage.sortOrder]).toEqual([0, 1]);
        const expired = await addFleetDocument(
            owner.accessToken,
            vehicle.id,
            'rc',
            { expiresAt: '2020-01-01T00:00:00.000Z' },
        );
        expect(expired.statusCode).toBe(201);
        const replacement = await addFleetDocument(
            owner.accessToken,
            vehicle.id,
            'rc',
            { documentNumber: 'RC1234567890' },
        );
        expect(replacement.statusCode).toBe(201);
        const replacementBody = replacement.json<{
            data: { documentNumber: string | null };
        }>().data;
        expect(replacementBody.documentNumber).toBe('RC**********');
        expect(replacementBody.documentNumber).not.toContain('v1:');
        expect(replacementBody.documentNumber).not.toContain('1234567890');
        const duplicate = await addFleetDocument(
            owner.accessToken,
            vehicle.id,
            'rc',
            { documentNumber: 'RC9999999999' },
        );
        expect(duplicate.statusCode).toBe(409);
        expect(duplicate.json<{ success: boolean; code: string }>()).toEqual(
            expect.objectContaining({ success: false, code: 'CONFLICT' }),
        );
        const stored = await pool.query<{
            status: string;
            document_number: string | null;
        }>(
            `SELECT status, document_number FROM vehicle_documents
             WHERE vehicle_id=$1 AND document_type='rc' ORDER BY created_at`,
            [vehicle.id],
        );
        expect(stored.rows.map((row) => row.status)).toEqual([
            'superseded',
            'pending',
        ]);
        expect(stored.rows[1].document_number?.startsWith('v1:')).toBe(true);
        expect(stored.rows[1].document_number).not.toContain('1234567890');
        const detail = await app.inject({
            method: 'GET',
            url: `/api/v1/owners/vehicles/${vehicle.id}`,
            headers: bearer(owner.accessToken),
        });
        expect(detail.statusCode).toBe(200);
        const bodyJson = detail.json<{
            data: {
                images: { sortOrder: number }[];
                documents: { documentNumber: string | null; status: string }[];
                features: unknown[];
            };
        }>().data;
        expect(bodyJson.images.map((image) => image.sortOrder)).toEqual([0, 1]);
        expect(bodyJson.features).toEqual([]);
        expect(JSON.stringify(bodyJson.documents)).not.toContain('1234567890');
        expect(JSON.stringify(bodyJson.documents)).not.toContain('v1:');
        expect(
            bodyJson.documents.find((document) => document.status === 'pending')
                ?.documentNumber,
        ).toBe('RC**********');
    });

    it('Phase2 reads required documents from platform settings', async () => {
        const owner = body(await login()).data;
        await becomeOwner(owner.accessToken, 'Legal Owner');
        const cityId = await insertCity('phase2-legal');
        const commercial = await createFleetVehicle(
            owner.accessToken,
            cityId,
            'GJ 01 LEGAL C',
            true,
        );
        await addFleetImage(owner.accessToken, commercial.id, true);
        for (const documentType of ['rc', 'insurance', 'puc']) {
            expect(
                (
                    await addFleetDocument(
                        owner.accessToken,
                        commercial.id,
                        documentType,
                    )
                ).statusCode,
            ).toBe(201);
        }
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/vehicles/${commercial.id}/submit`,
                    headers: bearer(owner.accessToken),
                })
            ).statusCode,
        ).toBe(400);
        expect(
            (
                await addFleetDocument(
                    owner.accessToken,
                    commercial.id,
                    'commercial_permit',
                )
            ).statusCode,
        ).toBe(201);
        const submitted = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/vehicles/${commercial.id}/submit`,
            headers: bearer(owner.accessToken),
        });
        expect(submitted.statusCode).toBe(201);
        expect(submitted.json<{ data: { status: string } }>().data.status).toBe(
            'pending_verification',
        );
        try {
            await pool.query(
                `UPDATE platform_settings
                 SET required_vehicle_document_types = ARRAY['rc']::vehicle_document_type[],
                     required_commercial_vehicle_document_types = ARRAY['rc']::vehicle_document_type[]
                 WHERE id = 1`,
            );
            const privateVehicle = await createFleetVehicle(
                owner.accessToken,
                cityId,
                'GJ 01 LEGAL P',
            );
            await addFleetImage(owner.accessToken, privateVehicle.id, true);
            expect(
                (
                    await addFleetDocument(
                        owner.accessToken,
                        privateVehicle.id,
                        'rc',
                    )
                ).statusCode,
            ).toBe(201);
            const privateSubmit = await app.inject({
                method: 'POST',
                url: `/api/v1/owners/vehicles/${privateVehicle.id}/submit`,
                headers: bearer(owner.accessToken),
            });
            expect(privateSubmit.statusCode).toBe(201);
            const commercialOnlyRc = await createFleetVehicle(
                owner.accessToken,
                cityId,
                'GJ 01 LEGAL D',
                true,
            );
            await addFleetImage(owner.accessToken, commercialOnlyRc.id, true);
            expect(
                (
                    await addFleetDocument(
                        owner.accessToken,
                        commercialOnlyRc.id,
                        'rc',
                    )
                ).statusCode,
            ).toBe(201);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/vehicles/${commercialOnlyRc.id}/submit`,
                        headers: bearer(owner.accessToken),
                    })
                ).statusCode,
            ).toBe(201);
        } finally {
            await pool.query(
                `UPDATE platform_settings
                 SET required_vehicle_document_types = ARRAY['rc','insurance','puc']::vehicle_document_type[],
                     required_commercial_vehicle_document_types = ARRAY['rc','insurance','puc','commercial_permit']::vehicle_document_type[]
                 WHERE id = 1`,
            );
        }
    });

    it('Phase2 re-enters review for identity and documents, not for rate, place, images, or features', async () => {
        const owner = body(await login()).data;
        await becomeOwner(owner.accessToken, 'Review Owner');
        await grantPlatformAdmin(owner.user.id);
        const cityId = await insertCity('phase2-review');
        const incomplete = await createFleetVehicle(
            owner.accessToken,
            cityId,
            'GJ 01 REVIEW 0',
        );
        await pool.query(
            `UPDATE vehicles SET status='pending_verification' WHERE id=$1`,
            [incomplete.id],
        );
        const blocked = await app.inject({
            method: 'POST',
            url: `/api/v1/admin/vehicles/${incomplete.id}/approve`,
            headers: bearer(owner.accessToken),
        });
        expect(blocked.statusCode).toBe(400);
        expect((await vehicleRow(incomplete.id)).rows[0].status).toBe(
            'pending_verification',
        );
        expect(
            (
                await pool.query<{ count: string }>(
                    `SELECT count(*) FROM audit_logs
                     WHERE entity_id=$1 AND action='vehicle.approved'`,
                    [incomplete.id],
                )
            ).rows[0].count,
        ).toBe('0');
        const vehicle = await createFleetVehicle(
            owner.accessToken,
            cityId,
            'GJ 01 REVIEW 1',
        );
        const activate = await app.inject({
            method: 'PATCH',
            url: `/api/v1/owners/vehicles/${vehicle.id}/status`,
            headers: bearer(owner.accessToken),
            payload: { status: 'active' },
        });
        expect(activate.statusCode).toBe(400);
        expect((await vehicleRow(vehicle.id)).rows[0].status).toBe('draft');
        await addFleetImage(owner.accessToken, vehicle.id, true);
        for (const documentType of ['rc', 'insurance', 'puc']) {
            expect(
                (
                    await addFleetDocument(
                        owner.accessToken,
                        vehicle.id,
                        documentType,
                    )
                ).statusCode,
            ).toBe(201);
        }
        const submitted = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/vehicles/${vehicle.id}/submit`,
            headers: bearer(owner.accessToken),
        });
        expect(submitted.statusCode).toBe(201);
        const approved = await app.inject({
            method: 'POST',
            url: `/api/v1/admin/vehicles/${vehicle.id}/approve`,
            headers: bearer(owner.accessToken),
        });
        expect(approved.statusCode).toBe(201);
        expect(approved.json<{ data: { status: string } }>().data.status).toBe(
            'active',
        );
        expect(
            (
                await pool.query<{ count: string }>(
                    `SELECT count(*) FROM audit_logs
                     WHERE actor_id=$1 AND action='vehicle.approved' AND entity_id=$2`,
                    [owner.user.id, vehicle.id],
                )
            ).rows[0].count,
        ).toBe('1');
        const rate = await app.inject({
            method: 'PATCH',
            url: `/api/v1/owners/vehicles/${vehicle.id}`,
            headers: bearer(owner.accessToken),
            payload: { dailyRate: '180.00' },
        });
        expect(rate.statusCode).toBe(200);
        expect(rate.json<{ data: { status: string } }>().data.status).toBe(
            'active',
        );
        const place = await app.inject({
            method: 'PATCH',
            url: `/api/v1/owners/vehicles/${vehicle.id}`,
            headers: bearer(owner.accessToken),
            payload: { area: 'Moved', latitude: 21, longitude: 71 },
        });
        expect(place.statusCode).toBe(200);
        expect(place.json<{ data: { status: string } }>().data.status).toBe(
            'active',
        );
        await addFleetImage(owner.accessToken, vehicle.id, false);
        expect((await vehicleRow(vehicle.id)).rows[0].status).toBe('active');
        const featureId = (
            await pool.query<{ id: string }>(
                `INSERT INTO master_features (name) VALUES ('Helmet') RETURNING id`,
            )
        ).rows[0].id;
        const features = await app.inject({
            method: 'PUT',
            url: `/api/v1/owners/vehicles/${vehicle.id}/features`,
            headers: bearer(owner.accessToken),
            payload: {
                features: [
                    {
                        extraFeatureId: featureId,
                        price: '10.00',
                        maxQuantity: 1,
                        isAvailable: true,
                        isMandatory: false,
                    },
                ],
            },
        });
        expect(features.statusCode).toBe(200);
        expect((await vehicleRow(vehicle.id)).rows[0].status).toBe('active');
        const registration = await app.inject({
            method: 'PATCH',
            url: `/api/v1/owners/vehicles/${vehicle.id}`,
            headers: bearer(owner.accessToken),
            payload: { registrationNumber: 'GJ 01 REVIEW 2' },
        });
        expect(registration.statusCode).toBe(200);
        expect(
            registration.json<{ data: { status: string } }>().data.status,
        ).toBe('pending_verification');
        expect((await vehicleRow(vehicle.id)).rows[0].reviewed_by).toBeNull();
        const reapproved = await app.inject({
            method: 'POST',
            url: `/api/v1/admin/vehicles/${vehicle.id}/approve`,
            headers: bearer(owner.accessToken),
        });
        expect(reapproved.statusCode).toBe(201);
        const commercial = await app.inject({
            method: 'PATCH',
            url: `/api/v1/owners/vehicles/${vehicle.id}`,
            headers: bearer(owner.accessToken),
            payload: { commercialUse: true },
        });
        expect(commercial.statusCode).toBe(200);
        expect(
            commercial.json<{ data: { status: string } }>().data.status,
        ).toBe('pending_verification');
        expect(
            (
                await addFleetDocument(
                    owner.accessToken,
                    vehicle.id,
                    'commercial_permit',
                )
            ).statusCode,
        ).toBe(201);
        const withPermit = await app.inject({
            method: 'POST',
            url: `/api/v1/admin/vehicles/${vehicle.id}/approve`,
            headers: bearer(owner.accessToken),
        });
        expect(withPermit.statusCode).toBe(201);
        expect((await vehicleRow(vehicle.id)).rows[0]).toEqual(
            expect.objectContaining({
                status: 'active',
                commercial_use: true,
            }),
        );
        await pool.query(
            `UPDATE vehicle_documents
             SET expires_at='2020-01-01T00:00:00.000Z'
             WHERE vehicle_id=$1 AND document_type='insurance' AND status IN ('pending','under_review','verified')`,
            [vehicle.id],
        );
        expect(
            (await addFleetDocument(owner.accessToken, vehicle.id, 'insurance'))
                .statusCode,
        ).toBe(201);
        expect((await vehicleRow(vehicle.id)).rows[0].status).toBe(
            'pending_verification',
        );
    });

    it('Phase2 duplicate registration is a conflict', async () => {
        const owner = body(await login()).data;
        await becomeOwner(owner.accessToken, 'Plate Owner');
        const cityId = await insertCity('phase2-plate');
        await createFleetVehicle(owner.accessToken, cityId, 'GJ 01 PLATE 1');
        const duplicate = await app.inject({
            method: 'POST',
            url: '/api/v1/owners/vehicles',
            headers: bearer(owner.accessToken),
            payload: fleetPayload(cityId, 'GJ01PLATE1'),
        });
        expect(duplicate.statusCode).toBe(409);
        expect(duplicate.json<{ code: string }>().code).toBe('CONFLICT');
    });

    it('Phase1 role reads reflect revocation without trusting token claims', async () => {
        const tokens = body(await login()).data;
        const session = (
            await pool.query<{ id: string }>('SELECT id FROM sessions')
        ).rows[0];
        const repository = app.get(SessionRepository);
        expect((await repository.findActiveById(session.id))?.roles).toEqual([
            'customer',
        ]);
        await pool.query('UPDATE user_roles SET revoked_at=now()');
        expect((await repository.findActiveById(session.id))?.roles).toEqual(
            [],
        );
        await login();
        expect((await repository.findActiveById(session.id))?.roles).toEqual(
            [],
        );
        expect(tokens.accessToken).toBeTruthy();
    });

    it('Phase1 concurrent default addresses preserve exactly one default', async () => {
        const { user } = body(await login()).data;
        const service = app.get(UsersAddressesService);
        await Promise.all(
            Array.from({ length: 20 }, (_, i) =>
                service.create(user.id, {
                    addressLine1: `Address ${i}`,
                    city: 'Test',
                    state: 'Test',
                    postalCode: '12345',
                    isDefault: true,
                }),
            ),
        );
        const addresses = await service.findByUserId(user.id);
        expect(addresses).toHaveLength(20);
        expect(addresses.filter((address) => address.isDefault)).toHaveLength(
            1,
        );
    });

    it('Phase1 document history permits replacement after rejection and expiry, with encrypted numbers', async () => {
        const { user } = body(await login()).data;
        const service = app.get(UsersDocumentsService);
        for (let i = 0; i < 12; i++) {
            const document = await service.create(user.id, {
                documentType: 'driving_license',
                storageKey: `uat/users/${user.id}/documents/${randomUUID()}`,
                documentNumber: 'SECRET-LICENCE-123',
                expiresAt: new Date(Date.now() + 86400000),
            });
            await expect(
                service.create(user.id, {
                    documentType: 'driving_license',
                    storageKey: `uat/users/${user.id}/documents/${randomUUID()}`,
                }),
            ).rejects.toThrow('live document');
            const stored = await pool.query<{ document_number: string }>(
                'SELECT document_number FROM user_documents WHERE id=$1',
                [document.id],
            );
            expect(stored.rows[0].document_number).not.toContain(
                'SECRET-LICENCE-123',
            );
            expect(
                (await service.findByUserId(user.id))[0].documentNumber,
            ).toBe('SECRET-LICENCE-***');
            if (i % 2)
                await pool.query(
                    "UPDATE user_documents SET expires_at=now()-interval '1 day' WHERE id=$1",
                    [document.id],
                );
            else
                await pool.query(
                    "UPDATE user_documents SET status='rejected' WHERE id=$1",
                    [document.id],
                );
        }
        const { rows } = await pool.query<{ count: string }>(
            "SELECT count(*) FROM user_documents WHERE status IN ('pending','under_review','verified')",
        );
        expect(Number(rows[0].count)).toBeLessThanOrEqual(1);
        expect(await service.findByUserId(user.id)).toHaveLength(12);
    });

    it('Phase0 discovery rate limit returns 429 after the IP budget', async () => {
        for (let attempt = 0; attempt < 60; attempt++) {
            expect(
                (
                    await app.inject({
                        method: 'GET',
                        url: '/api/v1/vehicles',
                    })
                ).statusCode,
            ).toBe(200);
        }
        const limited = await app.inject({
            method: 'GET',
            url: '/api/v1/vehicles',
        });
        expect(limited.statusCode).toBe(429);
        expect(limited.json()).toMatchObject({
            success: false,
            message: 'Too many requests. Please try again later.',
        });
    });

    it('Phase1 database enforces vehicle normalization, year limits and non-overlapping inventory', async () => {
        const { user } = body(await login()).data;
        await pool.query(
            "INSERT INTO user_roles(user_id,role) VALUES ($1,'owner')",
            [user.id],
        );
        await pool.query(
            "INSERT INTO owner_profiles(user_id,display_name) VALUES ($1,'Test owner')",
            [user.id],
        );
        const vehicle = randomUUID();
        const insert = `INSERT INTO vehicles(id,owner_id,brand,model,registration_number,manufacturing_year,seating_capacity,color,daily_rate,vehicle_type,transmission,fuel_type,area)
            VALUES ($1,$2,'Test','Test',$3,$4,2,'Blue',500,'bike','manual','petrol','Test')`;
        await pool.query(insert, [vehicle, user.id, 'GJ01 AB1234', 1900]);
        await expect(
            pool.query(insert, [randomUUID(), user.id, 'gj01ab1234', 2020]),
        ).rejects.toMatchObject({ code: '23505' });
        for (const year of [1899, new Date().getUTCFullYear() + 2]) {
            await expect(
                pool.query(insert, [
                    randomUUID(),
                    user.id,
                    randomUUID().slice(0, 20),
                    year,
                ]),
            ).rejects.toMatchObject({ code: '23514' });
        }
        const nextYear = new Date().getUTCFullYear() + 1;
        await pool.query(insert, [randomUUID(), user.id, 'NEXTYEAR', nextYear]);
        const block = `INSERT INTO vehicle_availability_blocks(vehicle_id,created_by,starts_at,ends_at) VALUES ($1,$2,$3,$4)`;
        await pool.query(block, [vehicle, user.id, '2030-01-01', '2030-01-03']);
        await expect(
            pool.query(block, [vehicle, user.id, '2030-01-02', '2030-01-04']),
        ).rejects.toMatchObject({ code: '23P01' });
        await pool.query(block, [vehicle, user.id, '2030-01-03', '2030-01-04']);
        const booking = `INSERT INTO bookings(customer_id,vehicle_id,start_time,end_time,rental_amount,extras_amount,tax_amount,deposit_amount,total_amount,status)
            VALUES ($1,$2,$3,$4,500,0,0,0,500,$5)`;
        await pool.query(booking, [
            user.id,
            vehicle,
            '2030-02-01',
            '2030-02-03',
            'confirmed',
        ]);
        await expect(
            pool.query(booking, [
                user.id,
                vehicle,
                '2030-02-02',
                '2030-02-04',
                'pending_owner_approval',
            ]),
        ).rejects.toMatchObject({ code: '23P01' });
        await pool.query(booking, [
            user.id,
            vehicle,
            '2030-02-02',
            '2030-02-04',
            'cancelled',
        ]);
    });

    it('HAP-021 health verifies the real database', async () => {
        const response = await app.inject({
            method: 'GET',
            url: '/health/ready',
        });
        expect(response.statusCode).toBe(200);
        expect(response.json<{ details: unknown }>().details).toEqual({
            database: {
                status: 'up',
                responseTime: expect.any(Number) as unknown,
            },
        });
        expect(response.headers['x-content-type-options']).toBe('nosniff');
    });
    it('HAP-001 every customer subroute requires a token and works with one', async () => {
        const identity = body(await login()).data;
        const routes = [
            {
                method: 'GET' as const,
                url: '/api/v1/users/me/addresses',
                status: 200,
            },
            {
                method: 'POST' as const,
                url: '/api/v1/users/me/addresses',
                status: 201,
                payload: {
                    addressLine1: 'Test',
                    city: 'Ahmedabad',
                    state: 'Gujarat',
                    postalCode: '380007',
                },
            },
            {
                method: 'GET' as const,
                url: '/api/v1/users/me/documents',
                status: 200,
            },
            {
                method: 'POST' as const,
                url: '/api/v1/users/me/documents',
                status: 201,
                payload: {
                    documentType: 'identity',
                    storageKey: `uat/users/${identity.user.id}/documents/${randomUUID()}`,
                },
            },
            {
                method: 'POST' as const,
                url: '/api/v1/users/me/uploads',
                status: 201,
                payload: { purpose: 'document', contentType: 'image/jpeg' },
            },
            {
                method: 'GET' as const,
                url: '/api/v1/customers/bookings',
                status: 200,
            },
        ];
        const token = identity.accessToken;
        for (const route of routes) {
            const { status, ...request } = route;
            expect((await app.inject(request)).statusCode).toBe(401);
            expect(
                (await app.inject({ ...request, headers: bearer(token) }))
                    .statusCode,
            ).toBe(status);
        }
    });
    it('Phase2 rejects injected cross-user address and document ownership fields', async () => {
        const first = body(await login()).data;
        const second = await app
            .get(AuthService)
            .verifyOtp('+1', '4155552671', '552671');
        const address = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/addresses',
            headers: bearer(first.accessToken),
            payload: {
                addressLine1: 'Test',
                city: 'Ahmedabad',
                state: 'Gujarat',
                postalCode: '380007',
                userId: second.user.id,
            },
        });
        expect(address.statusCode).toBe(422);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/users/me/addresses',
                    headers: bearer(second.accessToken),
                    payload: {
                        addressLine1: 'Other user address',
                        city: 'Ahmedabad',
                        state: 'Gujarat',
                        postalCode: '380007',
                    },
                })
            ).statusCode,
        ).toBe(201);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me/addresses',
                    headers: bearer(first.accessToken),
                })
            ).json<{ data: unknown[] }>().data,
        ).toEqual([]);
        const document = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/documents',
            headers: bearer(first.accessToken),
            payload: {
                documentType: 'identity',
                storageKey: `uat/users/${first.user.id}/documents/${randomUUID()}`,
                userId: second.user.id,
            },
        });
        expect(document.statusCode).toBe(422);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: `/api/v1/users/${second.user.id}/documents`,
                    headers: bearer(first.accessToken),
                })
            ).statusCode,
        ).toBe(404);
    });
    it('HAP-002 static send calls no Twilio and first/repeat verification reports creation', async () => {
        const send = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/send-otp',
            payload: {
                countryCode: '+91',
                phoneNumber: phone.phoneNumber,
                channel: 'sms',
            },
        });
        expect(send.statusCode).toBe(200);
        expect(send.json()).toEqual({
            success: true,
            message: 'OTP sent successfully',
            data: null,
        });
        const first = await login();
        expect(first.statusCode).toBe(200);
        expect(body(first).data.isNewUser).toBe(true);
        expect(body(await login()).data.isNewUser).toBe(false);
        expect(twilioCalls).not.toHaveBeenCalled();
        const counts = await pool.query<{ count: string }>(
            'SELECT count(*) FROM users',
        );
        expect(counts.rows[0].count).toBe('1');
    });
    it('HAP-002 uses the same normalization for both phone formats', async () => {
        const service = app.get(AuthService);
        const first = await service.verifyOtp('+91', '98765 43210', '543210');
        const second = await service.verifyOtp('+91', '9876543210', '543210');
        expect(first.isNewUser).toBe(true);
        expect(second.isNewUser).toBe(false);
        expect(second.user).toEqual(first.user);
    });
    it('HAP-002 invalid DTOs and wrong codes cannot create users', async () => {
        for (const code of ['123456', '12345', 'abc123']) {
            const response = await app.inject({
                method: 'POST',
                url: '/api/v1/auth/verify-otp',
                payload: { ...phone, code },
            });
            expect(response.statusCode).toBe(code === '123456' ? 401 : 422);
        }
        expect(
            (await pool.query<{ count: string }>('SELECT count(*) FROM users'))
                .rows[0].count,
        ).toBe('0');
    });
    it('HAP-020 static verification keeps the five-attempt phone limit', async () => {
        for (let i = 0; i < 5; i++) {
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: '/api/v1/auth/verify-otp',
                        payload: { ...phone, code: '123456' },
                    })
                ).statusCode,
            ).toBe(401);
        }
        expect((await login()).statusCode).toBe(429);
    });
    it('HAP-020 static sending keeps phone and IP limits', async () => {
        const payload = {
            countryCode: '+91',
            phoneNumber: phone.phoneNumber,
            channel: 'sms',
        };
        for (let i = 0; i < 3; i++)
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: '/api/v1/auth/send-otp',
                        payload,
                    })
                ).statusCode,
            ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/auth/send-otp',
                    payload,
                })
            ).statusCode,
        ).toBe(429);
        await pool.query('TRUNCATE auth_rate_limits');
        for (let i = 0; i < 10; i++)
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: '/api/v1/auth/send-otp',
                        payload: {
                            ...payload,
                            phoneNumber: `98765432${String(i).padStart(2, '0')}`,
                        },
                    })
                ).statusCode,
            ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/auth/send-otp',
                    payload,
                })
            ).statusCode,
        ).toBe(429);
    });
    it('HAP-020 all auth requests share the IP budget, including invalid tokens', async () => {
        for (let i = 0; i < 60; i++)
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: '/api/v1/auth/logout',
                    })
                ).statusCode,
            ).toBe(401);
        expect(
            (await app.inject({ method: 'POST', url: '/api/v1/auth/logout' }))
                .statusCode,
        ).toBe(429);
    });
    it('HAP-020 atomic shared counters accept only three concurrent sends and expire', async () => {
        const limits = app.get(AuthRateLimitsService);
        const attempts = await Promise.allSettled(
            Array.from({ length: 20 }, () =>
                limits.consume('sendPhone', phone.phoneNumber),
            ),
        );
        expect(
            attempts.filter((attempt) => attempt.status === 'fulfilled'),
        ).toHaveLength(3);
        const rows = await pool.query<{ key: string }>(
            'SELECT key FROM auth_rate_limits',
        );
        expect(rows.rows).toHaveLength(1);
        expect(rows.rows[0].key).toMatch(/^[a-f0-9]{64}$/);
        expect(rows.rows[0].key).not.toContain(phone.phoneNumber);
        await pool.query(
            "UPDATE auth_rate_limits SET expires_at = now() - interval '1 second'",
        );
        await expect(
            limits.consume('sendPhone', phone.phoneNumber),
        ).resolves.toBeUndefined();
    });
    it('HAP-004 session expiry matches refresh exp and expired/revoked sessions reject access', async () => {
        const tokens = body(await login()).data;
        const payload = app
            .get(JwtService)
            .decode<{ sid: string; exp: number }>(tokens.refreshToken);
        const session = await app.get(SessionRepository).findById(payload.sid);
        expect(session?.expiresAt.getTime()).toBe(payload.exp * 1000);
        await pool.query(
            "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE id = $1",
            [payload.sid],
        );
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(tokens.accessToken),
                })
            ).statusCode,
        ).toBe(401);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/auth/refresh',
                    payload: { refreshToken: tokens.refreshToken },
                })
            ).statusCode,
        ).toBe(401);
    });
    it('HAP-006 same-second rotation changes the token and replay commits session revocation', async () => {
        const tokens = body(await login()).data;
        const refresh = () =>
            app.inject({
                method: 'POST',
                url: '/api/v1/auth/refresh',
                payload: { refreshToken: tokens.refreshToken },
            });
        const rotated = await refresh();
        expect(rotated.statusCode).toBe(200);
        expect(body(rotated).data.refreshToken).not.toBe(tokens.refreshToken);
        expect((await refresh()).statusCode).toBe(401);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(body(rotated).data.accessToken),
                })
            ).statusCode,
        ).toBe(401);
        expect(
            (
                await pool.query<{ revoked_at: Date }>(
                    'SELECT revoked_at FROM sessions',
                )
            ).rows[0].revoked_at,
        ).not.toBeNull();
    });
    it('HAP-006 concurrent replay has one winner and revokes the session', async () => {
        const tokens = body(await login()).data;
        const service = app.get(AuthService);
        const results = await Promise.allSettled([
            service.refresh(tokens.refreshToken),
            service.refresh(tokens.refreshToken),
        ]);
        expect(
            results.filter((result) => result.status === 'fulfilled'),
        ).toHaveLength(1);
        expect(
            (
                await pool.query<{ revoked_at: Date }>(
                    'SELECT revoked_at FROM sessions',
                )
            ).rows[0].revoked_at,
        ).not.toBeNull();
    });
    it('suspended users cannot log in and their existing sessions stop working', async () => {
        const tokens = body(await login()).data;
        await pool.query("UPDATE users SET status = 'suspended'");
        expect((await login()).statusCode).toBe(403);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me',
                    headers: bearer(tokens.accessToken),
                })
            ).statusCode,
        ).toBe(401);
        expect(
            (
                await pool.query<{ count: string }>(
                    'SELECT count(*) FROM sessions',
                )
            ).rows[0].count,
        ).toBe('1');
    });
    it('HAP-001 isolates user addresses and documents and rejects injected ownership', async () => {
        const first = body(await login()).data;
        const second = await app
            .get(AuthService)
            .verifyOtp('+1', '4155552671', '552671');
        const address = {
            addressLine1: 'Private',
            city: 'Test',
            state: 'Test',
            postalCode: '12345',
        };
        const createdAddress = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/addresses',
            headers: bearer(first.accessToken),
            payload: address,
        });
        expect(createdAddress.statusCode).toBe(201);
        expect(
            createdAddress.json<{ data: Record<string, unknown> }>().data,
        ).not.toHaveProperty('userId');
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me/addresses',
                    headers: bearer(second.accessToken),
                })
            ).json<{ data: unknown[] }>().data,
        ).toEqual([]);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/users/me/addresses',
                    headers: bearer(first.accessToken),
                    payload: { ...address, customerId: randomUUID() },
                })
            ).statusCode,
        ).toBe(422);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/users/me/documents',
                    headers: bearer(first.accessToken),
                    payload: {
                        documentType: 'identity',
                        storageKey: `uat/users/${first.user.id}/documents/${randomUUID()}`,
                    },
                })
            ).statusCode,
        ).toBe(201);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/users/me/documents',
                    headers: bearer(second.accessToken),
                })
            ).json<{ data: unknown[] }>().data,
        ).toEqual([]);
    });
    it('HAP-010 issues uat document uploads and rejects another user before storage access', async () => {
        const first = body(await login()).data;
        const second = await app
            .get(AuthService)
            .verifyOtp('+1', '4155552671', '552671');
        const upload = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/uploads',
            headers: bearer(first.accessToken),
            payload: { purpose: 'document', contentType: 'image/jpeg' },
        });
        expect(upload.statusCode).toBe(201);
        const issued = upload.json<{
            data: {
                storageKey: string;
                uploadUrl: string;
                method: string;
                headers: Record<string, string>;
                expiresAt: string;
                maxBytes: number;
            };
        }>().data;
        expect(issued.storageKey).toMatch(
            new RegExp(`^uat/users/${first.user.id}/documents/[0-9a-f-]{36}$`),
        );
        expect(issued.method).toBe('PUT');
        expect(issued.headers).toEqual({
            'Content-Type': 'image/jpeg',
            'x-goog-if-generation-match': '0',
            'x-goog-content-length-range': '1,10485760',
        });
        expect(Date.parse(issued.expiresAt)).toBeGreaterThan(Date.now());
        expect(issued.maxBytes).toBe(10 * 1024 * 1024);
        storageBucket.file.mockClear();
        const otherUser = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/documents',
            headers: bearer(second.accessToken),
            payload: {
                documentType: 'identity',
                storageKey: issued.storageKey,
            },
        });
        expect(otherUser.statusCode).toBe(404);
        expect(storageBucket.file).not.toHaveBeenCalled();
        const submitted = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/documents',
            headers: bearer(first.accessToken),
            payload: {
                documentType: 'identity',
                storageKey: issued.storageKey,
            },
        });
        expect(submitted.statusCode).toBe(201);
        const document = submitted.json<{ data: Record<string, unknown> }>()
            .data;
        expect(document.downloadUrl).toBe('https://storage.example.com/signed');
        expect(document).not.toHaveProperty('storageKey');
        expect(document).not.toHaveProperty('userId');
        const listed = await app.inject({
            method: 'GET',
            url: '/api/v1/users/me/documents',
            headers: bearer(first.accessToken),
        });
        expect(listed.json<{ data: unknown[] }>().data).toEqual([document]);
        const profile = await app.inject({
            method: 'GET',
            url: '/api/v1/users/me',
            headers: bearer(first.accessToken),
        });
        expect(
            profile.json<{ data: { documents: unknown[] } }>().data.documents,
        ).toEqual([{ documentType: 'identity', status: 'pending' }]);
    });
    it('HAP-010 accepts owned profile upload keys and returns signed URLs in profile and auth', async () => {
        const first = body(await login()).data;
        const second = await app
            .get(AuthService)
            .verifyOtp('+1', '4155552671', '552671');
        const upload = await app.inject({
            method: 'POST',
            url: '/api/v1/users/me/uploads',
            headers: bearer(first.accessToken),
            payload: { purpose: 'profile', contentType: 'image/jpeg' },
        });
        expect(upload.statusCode).toBe(201);
        const { storageKey } = upload.json<{ data: { storageKey: string } }>()
            .data;
        expect(storageKey).toContain(`uat/users/${first.user.id}/profile/`);
        expect(
            (
                await app.inject({
                    method: 'PATCH',
                    url: '/api/v1/users/me',
                    headers: bearer(second.accessToken),
                    payload: { profilePicture: storageKey },
                })
            ).statusCode,
        ).toBe(404);
        const updated = await app.inject({
            method: 'PATCH',
            url: '/api/v1/users/me',
            headers: bearer(first.accessToken),
            payload: { profilePicture: storageKey },
        });
        expect(updated.statusCode).toBe(200);
        expect(
            updated.json<{ data: { user: { profilePicture: string } } }>().data
                .user.profilePicture,
        ).toBe('https://storage.example.com/signed');
        const stored = await pool.query<{ profile_picture: string }>(
            'SELECT profile_picture FROM users WHERE id=$1',
            [first.user.id],
        );
        expect(stored.rows[0].profile_picture).toBe(storageKey);
        const nextLogin = body(await login()).data;
        expect(nextLogin.user.profilePicture).toBe(
            'https://storage.example.com/signed',
        );
        const refreshed = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/refresh',
            payload: { refreshToken: nextLogin.refreshToken },
        });
        expect(refreshed.statusCode).toBe(200);
        expect(
            refreshed.json<{ data: { user: { profilePicture: string } } }>()
                .data.user.profilePicture,
        ).toBe('https://storage.example.com/signed');
    });
    it('HAP-020 CORS allows only the configured origin', async () => {
        const allowed = await app.inject({
            method: 'GET',
            url: '/health',
            headers: { origin: 'https://app.example.com' },
        });
        const denied = await app.inject({
            method: 'GET',
            url: '/health',
            headers: { origin: 'https://other.example.com' },
        });
        expect(allowed.headers['access-control-allow-origin']).toBe(
            'https://app.example.com',
        );
        expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    });
    it('HAP-005 token lifetime uses validated seconds', async () => {
        const config = new ConfigService({
            JWT_ACCESS_SECRET: 'a'.repeat(32),
            JWT_REFRESH_SECRET: 'b'.repeat(32),
            JWT_ACCESS_TTL_SECONDS: 60,
            JWT_REFRESH_TTL_SECONDS: 120,
        });
        const tokens = await new TokenService(
            new JwtService(),
            config,
        ).generateTokenPair(randomUUID(), randomUUID());
        const access = new JwtService().decode<{ exp: number; iat: number }>(
            tokens.accessToken,
        );
        const refresh = new JwtService().decode<{ exp: number; iat: number }>(
            tokens.refreshToken,
        );
        expect(access.exp - access.iat).toBe(60);
        expect(refresh.exp - refresh.iat).toBe(120);
    });

    it('Phase4 allows anonymous discovery and excludes inactive vehicles and precise location', async () => {
        const ownerId = randomUUID();
        const suspendedOwnerId = randomUUID();
        const cityId = randomUUID();
        const activeId = randomUUID();
        await pool.query(
            "INSERT INTO users (id, status) VALUES ($1, 'active'), ($2, 'suspended')",
            [ownerId, suspendedOwnerId],
        );
        await pool.query(
            "INSERT INTO owner_profiles (user_id, display_name) VALUES ($1, 'Active owner'), ($2, 'Suspended owner')",
            [ownerId, suspendedOwnerId],
        );
        await pool.query(
            "INSERT INTO cities (id, name, state, slug, latitude, longitude) VALUES ($1, 'Ahmedabad', 'Gujarat', 'ahmedabad', 23.0225, 72.5714)",
            [cityId],
        );
        await pool.query(
            `INSERT INTO vehicles (id, owner_id, brand, model, registration_number, manufacturing_year, seating_capacity, status, color, daily_rate, vehicle_type, transmission, fuel_type, area, city_id, latitude, longitude)
             VALUES ($1, $2, 'Hero', 'Splendor', 'GJ01AA0001', 2024, 2, 'active', 'Red', 500, 'bike', 'manual', 'petrol', 'Navrangpura', $3, 23.0225, 72.5714),
                    ($4, $2, 'Honda', 'Activa', 'GJ01AA0002', 2024, 2, 'draft', 'Blue', 600, 'moped', 'automatic', 'petrol', 'Navrangpura', $3, NULL, NULL),
                    ($5, $6, 'Tata', 'Nexon', 'GJ01AA0003', 2024, 5, 'active', 'White', 1500, 'car', 'automatic', 'electric', 'Navrangpura', $3, 23.0225, 72.5714)`,
            [
                activeId,
                ownerId,
                cityId,
                randomUUID(),
                randomUUID(),
                suspendedOwnerId,
            ],
        );
        const response = await app.inject({
            method: 'GET',
            url: '/api/v1/vehicles?cityId=' + cityId,
        });
        expect(response.statusCode).toBe(200);
        const data = response.json<{
            data: { vehicles: Array<Record<string, unknown>> };
        }>().data;
        expect(data.vehicles).toHaveLength(1);
        expect(data.vehicles[0]).toMatchObject({
            id: activeId,
            area: 'Navrangpura',
            city: { name: 'Ahmedabad' },
        });
        expect(data.vehicles[0]).not.toHaveProperty('ownerId');
        expect(data.vehicles[0]).not.toHaveProperty('isFavorite');
        expect(data.vehicles[0]).toMatchObject({
            latitude: 23.02,
            longitude: 72.57,
            rating: 0,
            ratingCount: 0,
        });
        const distance = await app.inject({
            method: 'GET',
            url: '/api/v1/vehicles?lat=23.0225&lng=72.5714&radiusKm=1',
        });
        expect(distance.statusCode).toBe(200);
        expect(
            distance.json<{
                data: { vehicles: Array<{ distanceKm: number }> };
            }>().data.vehicles[0].distanceKm,
        ).toBeCloseTo(0, 6);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/vehicles?lat=23.02',
                })
            ).statusCode,
        ).toBe(400);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/vehicles?cursor=tampered',
                })
            ).statusCode,
        ).toBe(400);
        for (const query of [
            '?lat=x&lng=72',
            '?radiusKm=-1',
            '?sort=unexpected',
            '?vehicleType=not-a-type',
            '?minPrice=100&maxPrice=1',
            '?startAt=not-a-date&endAt=also-not-a-date',
            `?q=${'x'.repeat(100)}`,
        ]) {
            const fuzzed = await app.inject({
                method: 'GET',
                url: `/api/v1/vehicles${query}`,
            });
            expect(fuzzed.statusCode).toBeLessThan(500);
        }
    });

    it('Phase3 detail, cursor, rating aggregate, and authenticated isFavorite', async () => {
        const ownerId = randomUUID();
        const cityId = randomUUID();
        const activeId = randomUUID();
        const draftId = randomUUID();
        const inactiveId = randomUUID();
        const imageId = randomUUID();
        await pool.query(
            "INSERT INTO users (id, status) VALUES ($1, 'active')",
            [ownerId],
        );
        await pool.query(
            "INSERT INTO owner_profiles (user_id, display_name) VALUES ($1, 'Owner')",
            [ownerId],
        );
        await pool.query(
            "INSERT INTO cities (id, name, state, slug, latitude, longitude) VALUES ($1, 'Ahmedabad', 'Gujarat', 'phase3-city', 23.022505, 72.571449)",
            [cityId],
        );
        await pool.query(
            `INSERT INTO vehicles (id, owner_id, brand, model, registration_number, manufacturing_year, seating_capacity, status, color, daily_rate, vehicle_type, transmission, fuel_type, area, city_id, latitude, longitude, created_at)
             VALUES
             ($1, $2, 'Hero', 'Splendor', 'GJ01P30001', 2024, 2, 'active', 'Red', 100, 'bike', 'manual', 'petrol', 'Navrangpura', $3, 23.022505, 72.571449, TIMESTAMPTZ '2026-01-01T00:00:00Z'),
             ($4, $2, 'Honda', 'Activa', 'GJ01P30002', 2024, 2, 'draft', 'Blue', 200, 'moped', 'automatic', 'petrol', 'Navrangpura', $3, NULL, NULL, TIMESTAMPTZ '2026-01-02T00:00:00Z'),
             ($5, $2, 'Tata', 'Nexon', 'GJ01P30003', 2024, 5, 'inactive', 'White', 300, 'car', 'automatic', 'electric', 'Navrangpura', $3, 23.022505, 72.571449, TIMESTAMPTZ '2026-01-03T00:00:00Z')`,
            [activeId, ownerId, cityId, draftId, inactiveId],
        );
        const secondId = randomUUID();
        const thirdId = randomUUID();
        await pool.query(
            `INSERT INTO vehicles (id, owner_id, brand, model, registration_number, manufacturing_year, seating_capacity, status, color, daily_rate, vehicle_type, transmission, fuel_type, area, city_id, latitude, longitude, created_at)
             VALUES
             ($1, $2, 'Hero', 'Page', 'GJ01P30004', 2024, 2, 'active', 'Red', 200, 'bike', 'manual', 'petrol', 'Navrangpura', $3, 23.03, 72.57, TIMESTAMPTZ '2026-01-04T00:00:00Z'),
             ($4, $2, 'Hero', 'Last', 'GJ01P30005', 2024, 2, 'active', 'Red', 300, 'bike', 'manual', 'petrol', 'Navrangpura', $3, 23.03, 72.57, TIMESTAMPTZ '2026-01-05T00:00:00Z')`,
            [secondId, ownerId, cityId, thirdId],
        );
        await pool.query(
            `INSERT INTO vehicle_images (id, vehicle_id, storage_key, sort_order, is_primary)
             VALUES ($1, $2, $3, 0, true)`,
            [
                imageId,
                activeId,
                `uat/owners/${ownerId}/vehicles/${activeId}/images/${imageId}`,
            ],
        );
        const customer = body(
            await app.inject({
                method: 'POST',
                url: '/api/v1/auth/verify-otp',
                payload: {
                    countryCode: '+91',
                    phoneNumber: '9811111111',
                    code: '111111',
                },
            }),
        ).data;
        const other = body(
            await app.inject({
                method: 'POST',
                url: '/api/v1/auth/verify-otp',
                payload: {
                    countryCode: '+91',
                    phoneNumber: '9822222222',
                    code: '222222',
                },
            }),
        ).data;
        const completedId = randomUUID();
        const ignoredId = randomUUID();
        await pool.query(
            `INSERT INTO bookings (id, customer_id, vehicle_id, start_time, end_time, total_amount, rental_amount, extras_amount, tax_amount, deposit_amount, status)
             VALUES
             ($1, $2, $3, TIMESTAMPTZ '2026-01-01T00:00:00Z', TIMESTAMPTZ '2026-01-03T00:00:00Z', 100, 100, 0, 0, 0, 'completed'),
             ($4, $2, $3, TIMESTAMPTZ '2026-02-01T00:00:00Z', TIMESTAMPTZ '2026-02-03T00:00:00Z', 100, 100, 0, 0, 0, 'confirmed')`,
            [completedId, customer.user.id, activeId, ignoredId],
        );
        await pool.query(
            `INSERT INTO vehicle_reviews (booking_id, vehicle_id, customer_id, rating)
             VALUES ($1, $2, $3, 4)`,
            [completedId, activeId, customer.user.id],
        );
        await expect(
            pool.query(
                `INSERT INTO vehicle_reviews (booking_id, vehicle_id, customer_id, rating)
                 VALUES ($1, $2, $3, 1)`,
                [ignoredId, activeId, customer.user.id],
            ),
        ).rejects.toMatchObject({ code: '23514' });
        await pool.query(
            'INSERT INTO favorites (user_id, vehicle_id) VALUES ($1, $2)',
            [customer.user.id, activeId],
        );

        for (const id of [draftId, inactiveId, randomUUID()]) {
            expect(
                (
                    await app.inject({
                        method: 'GET',
                        url: `/api/v1/vehicles/${id}`,
                    })
                ).statusCode,
            ).toBe(404);
        }
        const detail = await app.inject({
            method: 'GET',
            url: `/api/v1/vehicles/${activeId}`,
        });
        expect(detail.statusCode).toBe(200);
        const detailBody = detail.json<{
            data: Record<string, unknown>;
        }>().data;
        expect(detailBody).toMatchObject({
            id: activeId,
            latitude: 23.02,
            longitude: 72.57,
            rating: 4,
            ratingCount: 1,
            imageUrl: 'https://storage.example.com/signed',
        });
        expect(detailBody).not.toHaveProperty('isFavorite');
        expect(JSON.stringify(detailBody)).not.toContain(ownerId);
        expect(detailBody.latitude).not.toBe(23.022505);

        const anonymous = await app.inject({
            method: 'GET',
            url: '/api/v1/vehicles?lat=23.022505&lng=72.571449&radiusKm=1',
        });
        expect(anonymous.statusCode).toBe(200);
        const located = anonymous
            .json<{
                data: { vehicles: Array<{ id: string; distanceKm: number }> };
            }>()
            .data.vehicles.find((vehicle) => vehicle.id === activeId);
        expect(located?.distanceKm).toBeCloseTo(0, 5);
        expect(located).not.toHaveProperty('isFavorite');

        const favorite = await app.inject({
            method: 'GET',
            url: `/api/v1/vehicles/${activeId}`,
            headers: bearer(customer.accessToken),
        });
        expect(
            favorite.json<{ data: { isFavorite: boolean } }>().data.isFavorite,
        ).toBe(true);
        const notFavorite = await app.inject({
            method: 'GET',
            url: `/api/v1/vehicles/${activeId}`,
            headers: bearer(other.accessToken),
        });
        expect(
            notFavorite.json<{ data: { isFavorite: boolean } }>().data
                .isFavorite,
        ).toBe(false);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/vehicles',
                    headers: { authorization: 'Bearer not-a-token' },
                })
            ).statusCode,
        ).toBe(401);

        const seen: string[] = [];
        let cursor: string | null = null;
        for (let page = 0; page < 3; page++) {
            const url = new URL('http://localhost/api/v1/vehicles');
            url.searchParams.set('cityId', cityId);
            url.searchParams.set('sort', 'price_asc');
            url.searchParams.set('limit', '1');
            if (cursor) url.searchParams.set('cursor', cursor);
            const response = await app.inject({
                method: 'GET',
                url: `${url.pathname}${url.search}`,
            });
            expect(response.statusCode).toBe(200);
            const data = response.json<{
                data: {
                    vehicles: Array<{ id: string }>;
                    nextCursor: string | null;
                };
            }>().data;
            expect(data.vehicles).toHaveLength(1);
            seen.push(data.vehicles[0].id);
            cursor = data.nextCursor;
            expect(cursor === null).toBe(page === 2);
        }
        expect(seen).toEqual([activeId, secondId, thirdId]);
    });

    it('Phase3 date window follows bookings_no_overlap, including past-deadline pending_payment', async () => {
        const ownerId = randomUUID();
        const customerId = randomUUID();
        const cityId = randomUUID();
        const heldId = randomUUID();
        const adjacentId = randomUUID();
        const cancelledId = randomUUID();
        const blockedId = randomUUID();
        const openBlockId = randomUUID();
        await pool.query(
            "INSERT INTO users (id, status) VALUES ($1, 'active'), ($2, 'active')",
            [ownerId, customerId],
        );
        await pool.query(
            "INSERT INTO owner_profiles (user_id, display_name) VALUES ($1, 'Owner')",
            [ownerId],
        );
        await pool.query(
            "INSERT INTO cities (id, name, state, slug, latitude, longitude) VALUES ($1, 'Surat', 'Gujarat', 'phase3-window', 21.1702, 72.8311)",
            [cityId],
        );
        const searchStart = new Date(Date.now() + 3 * 86_400_000);
        const searchEnd = new Date(searchStart.getTime() + 2 * 86_400_000);
        const insertVehicle = async (id: string, plate: string) => {
            await pool.query(
                `INSERT INTO vehicles (id, owner_id, brand, model, registration_number, manufacturing_year, seating_capacity, status, color, daily_rate, vehicle_type, transmission, fuel_type, area, city_id, latitude, longitude)
                 VALUES ($1, $2, 'HAP', 'Window', $3, 2024, 2, 'active', 'Black', 100, 'bike', 'manual', 'petrol', 'Adajan', $4, 21.1702, 72.8311)`,
                [id, ownerId, plate, cityId],
            );
        };
        await insertVehicle(heldId, 'GJ01W00001');
        await insertVehicle(adjacentId, 'GJ01W00002');
        await insertVehicle(cancelledId, 'GJ01W00003');
        await insertVehicle(blockedId, 'GJ01W00004');
        await insertVehicle(openBlockId, 'GJ01W00005');
        const insertBooking = async (
            vehicleId: string,
            status: string,
            start: Date,
            end: Date,
        ) => {
            await pool.query(
                `INSERT INTO bookings (customer_id, vehicle_id, start_time, end_time, total_amount, rental_amount, extras_amount, tax_amount, deposit_amount, status, payment_deadline_at, hold_expires_at)
                 VALUES ($1, $2, $3, $4, 100, 100, 0, 0, 0, $5, now() - interval '1 hour', NULL)`,
                [customerId, vehicleId, start, end, status],
            );
        };
        await insertBooking(
            heldId,
            'pending_payment',
            new Date(searchStart.getTime() - 3_600_000),
            searchEnd,
        );
        await insertBooking(
            adjacentId,
            'pending_payment',
            new Date(searchStart.getTime() - 2 * 86_400_000),
            searchStart,
        );
        await insertBooking(cancelledId, 'cancelled', searchStart, searchEnd);
        await pool.query(
            `INSERT INTO vehicle_availability_blocks (vehicle_id, starts_at, ends_at, created_by)
             VALUES ($1, $2, $3, $4), ($5, $6, $7, $4)`,
            [
                blockedId,
                searchStart,
                searchEnd,
                ownerId,
                openBlockId,
                new Date(searchStart.getTime() - 2 * 86_400_000),
                searchStart,
            ],
        );
        const url = new URL('http://localhost/api/v1/vehicles');
        url.searchParams.set('cityId', cityId);
        url.searchParams.set('startAt', searchStart.toISOString());
        url.searchParams.set('endAt', searchEnd.toISOString());
        url.searchParams.set('limit', '50');
        const response = await app.inject({
            method: 'GET',
            url: `${url.pathname}${url.search}`,
        });
        expect(response.statusCode).toBe(200);
        const ids = response
            .json<{ data: { vehicles: Array<{ id: string }> } }>()
            .data.vehicles.map((vehicle) => vehicle.id);
        expect(ids).not.toContain(heldId);
        expect(ids).not.toContain(blockedId);
        expect(ids).toEqual(
            expect.arrayContaining([adjacentId, cancelledId, openBlockId]),
        );
    });

    const loginPhone = async (phoneNumber: string) => {
        const response = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/verify-otp',
            payload: {
                countryCode: '+91',
                phoneNumber,
                code: phoneNumber.slice(-6),
            },
        });
        expect(response.statusCode).toBe(200);
        return response.json<{
            data: { accessToken: string; user: { id: string } };
        }>().data;
    };

    const futureWindow = (offsetDays: number, durationDays = 2) => {
        const start = new Date(Date.now() + offsetDays * 86_400_000);
        const end = new Date(start.getTime() + durationDays * 86_400_000);
        return { start, end };
    };

    const phase4Fixture = async () => {
        const customer = await loginPhone('9876543210');
        const owner = await loginPhone('9876543211');
        await becomeOwner(owner.accessToken, 'Phase4 Owner');
        const cityId = await insertCity(
            `phase4-${customer.user.id.slice(0, 8)}`,
        );
        const vehicleId = (
            await pool.query<{ id: string }>(
                `INSERT INTO vehicles (owner_id, brand, model, registration_number, manufacturing_year, seating_capacity, status, color, daily_rate, security_deposit, latitude, longitude, vehicle_type, transmission, fuel_type, area, city_id)
                 VALUES ($1, 'HAP', 'Ride', $2, 2025, 2, 'active', 'Blue', 100, 0, 23.022505, 72.571365, 'bike', 'manual', 'petrol', 'Area', $3)
                 RETURNING id`,
                [owner.user.id, `GJ4${customer.user.id.slice(0, 6)}`, cityId],
            )
        ).rows[0].id;
        await pool.query(
            `INSERT INTO user_documents (user_id, document_type, storage_key, status, expires_at)
             VALUES ($1, 'driving_license', 'uat/phase4-license', 'verified', now() + interval '5 years')`,
            [customer.user.id],
        );
        return { customer, owner, vehicleId };
    };

    const postBooking = (
        accessToken: string,
        vehicleId: string,
        start: Date,
        end: Date,
        key: string,
    ) =>
        app.inject({
            method: 'POST',
            url: '/api/v1/bookings',
            headers: {
                ...bearer(accessToken),
                'idempotency-key': key,
            },
            payload: {
                vehicleId,
                startAt: start.toISOString(),
                endAt: end.toISOString(),
            },
        });

    it('Phase4 create is unpaid, idempotent, and blocks overlap, self-booking, and a short trip', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        const window = futureWindow(3);
        const created = await postBooking(
            customer.accessToken,
            vehicleId,
            window.start,
            window.end,
            'phase4-create',
        );
        expect(created.statusCode).toBe(201);
        const data = created.json<{
            data: {
                id: string;
                status: string;
                startAt: string;
                endAt: string;
                amountCharged: string;
                rentalAmount: string;
                taxAmount: string;
                totalAmount: string;
                paymentDeadlineAt: string | null;
                vehicle: Record<string, string>;
            };
        }>().data;
        expect(data).toMatchObject({
            status: 'pending_owner_approval',
            startAt: window.start.toISOString(),
            endAt: window.end.toISOString(),
            amountCharged: '0.00',
            rentalAmount: '200.00',
            taxAmount: '36.00',
            totalAmount: '236.00',
            paymentDeadlineAt: null,
            vehicle: {
                id: vehicleId,
                brand: 'HAP',
                model: 'Ride',
                vehicleType: 'bike',
                color: 'Blue',
            },
        });
        expect(data.vehicle).not.toHaveProperty('ownerId');
        expect(data.vehicle).not.toHaveProperty('latitude');
        expect(JSON.stringify(data)).not.toContain(owner.user.id);
        expect(JSON.stringify(data)).not.toContain('23.022505');
        const payments = await pool.query<{ count: string }>(
            'SELECT count(*) FROM payments',
        );
        expect(payments.rows[0].count).toBe('0');
        const replay = await postBooking(
            customer.accessToken,
            vehicleId,
            window.start,
            window.end,
            'phase4-create',
        );
        expect(replay.statusCode).toBe(201);
        expect(replay.json<{ data: { id: string } }>().data.id).toBe(data.id);
        const changed = await postBooking(
            customer.accessToken,
            vehicleId,
            window.start,
            new Date(window.end.getTime() + 86_400_000),
            'phase4-create',
        );
        expect(changed.statusCode).toBe(400);
        expect(changed.json<{ code: string }>().code).toBe('VALIDATION_ERROR');
        const overlap = await postBooking(
            customer.accessToken,
            vehicleId,
            window.start,
            window.end,
            'phase4-overlap',
        );
        expect(overlap.statusCode).toBe(409);
        expect(overlap.json<{ code: string }>().code).toBe('CONFLICT');
        const rows = await pool.query<{ count: string }>(
            'SELECT count(*) FROM bookings',
        );
        expect(rows.rows[0].count).toBe('1');
        const ownStart = futureWindow(10);
        const own = await postBooking(
            owner.accessToken,
            vehicleId,
            ownStart.start,
            ownStart.end,
            'phase4-own',
        );
        expect(own.statusCode).toBe(404);
        const shortStart = futureWindow(12).start;
        const shortTrip = await postBooking(
            customer.accessToken,
            vehicleId,
            shortStart,
            new Date(shortStart.getTime() + 3_600_000),
            'phase4-short',
        );
        expect(shortTrip.statusCode).toBe(400);
        const listed = await app.inject({
            method: 'GET',
            url: '/api/v1/bookings',
            headers: bearer(customer.accessToken),
        });
        expect(listed.statusCode).toBe(200);
        expect(
            listed.json<{ data: Array<{ id: string; startAt: string }> }>()
                .data[0],
        ).toMatchObject({
            id: data.id,
            startAt: window.start.toISOString(),
        });
        const alias = await app.inject({
            method: 'GET',
            url: '/api/v1/customers/bookings',
            headers: bearer(customer.accessToken),
        });
        expect(alias.statusCode).toBe(200);
        expect(alias.json<{ data: unknown[] }>().data).toEqual(
            listed.json<{ data: unknown[] }>().data,
        );
    });

    it('Phase4 rejects a blocked window, allows the adjacent half-open boundary, and requires a license', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        const blocked = futureWindow(20);
        const block = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/vehicles/${vehicleId}/blocks`,
            headers: bearer(owner.accessToken),
            payload: {
                startsAt: blocked.start.toISOString(),
                endsAt: blocked.end.toISOString(),
            },
        });
        expect(block.statusCode).toBe(201);
        const denied = await postBooking(
            customer.accessToken,
            vehicleId,
            blocked.start,
            blocked.end,
            'phase4-block',
        );
        expect(denied.statusCode).toBe(409);
        const adjacent = await postBooking(
            customer.accessToken,
            vehicleId,
            blocked.end,
            new Date(blocked.end.getTime() + 2 * 86_400_000),
            'phase4-adjacent',
        );
        expect(adjacent.statusCode).toBe(201);
        await pool.query('DELETE FROM user_documents WHERE user_id = $1', [
            customer.user.id,
        ]);
        const open = futureWindow(30);
        const unlicensed = await postBooking(
            customer.accessToken,
            vehicleId,
            open.start,
            open.end,
            'phase4-license',
        );
        expect(unlicensed.statusCode).toBe(400);
        expect(unlicensed.json<{ message: string }>().message).toBe(
            'A verified driving license is required',
        );
    });

    it('Phase4 owner approve and reject charge nothing, and unpaid cancel wins the row lock', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        const stranger = await loginPhone('9876543212');
        const first = futureWindow(40);
        const second = futureWindow(44);
        const created = await postBooking(
            customer.accessToken,
            vehicleId,
            first.start,
            first.end,
            'phase4-approve',
        );
        expect(created.statusCode).toBe(201);
        const bookingId = created.json<{ data: { id: string } }>().data.id;
        const ownerList = await app.inject({
            method: 'GET',
            url: '/api/v1/owners/bookings',
            headers: bearer(owner.accessToken),
        });
        expect(ownerList.statusCode).toBe(200);
        const ownerRow = ownerList.json<{
            data: Array<{
                id: string;
                startAt: string;
                vehicle: Record<string, unknown>;
            }>;
        }>().data[0];
        expect(ownerRow).toMatchObject({
            id: bookingId,
            startAt: first.start.toISOString(),
        });
        expect(ownerRow.vehicle).not.toHaveProperty('ownerId');
        expect(ownerRow.vehicle).not.toHaveProperty('latitude');
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/bookings/${bookingId}/approve`,
                    headers: bearer(customer.accessToken),
                })
            ).statusCode,
        ).toBe(403);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/bookings/${bookingId}/approve`,
                    headers: bearer(stranger.accessToken),
                })
            ).statusCode,
        ).toBe(403);
        await pool.query(
            'UPDATE platform_settings SET payment_deadline_minutes = 45 WHERE id = 1',
        );
        const [approved, cancelled] = await Promise.all([
            app.inject({
                method: 'POST',
                url: `/api/v1/owners/bookings/${bookingId}/approve`,
                headers: bearer(owner.accessToken),
            }),
            app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/cancel`,
                headers: bearer(customer.accessToken),
                payload: {},
            }),
        ]);
        expect(
            [approved.statusCode, cancelled.statusCode].every(
                (code) => code === 200 || code === 409,
            ),
        ).toBe(true);
        const stored = (
            await pool.query<{
                status: string;
                cancelled_by: string | null;
            }>('SELECT status, cancelled_by FROM bookings WHERE id = $1', [
                bookingId,
            ])
        ).rows[0];
        expect(stored.status).toBe('cancelled');
        expect(stored.cancelled_by).toBe(customer.user.id);
        expect(
            (
                await pool.query<{ count: string }>(
                    'SELECT count(*) FROM payments',
                )
            ).rows[0].count,
        ).toBe('0');
        const rejectedRequest = await postBooking(
            customer.accessToken,
            vehicleId,
            second.start,
            second.end,
            'phase4-reject',
        );
        const rejectedId = rejectedRequest.json<{ data: { id: string } }>().data
            .id;
        const rejected = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/bookings/${rejectedId}/reject`,
            headers: bearer(owner.accessToken),
        });
        expect(rejected.statusCode).toBe(200);
        expect(
            rejected.json<{
                data: { status: string; amountCharged: string };
            }>().data,
        ).toMatchObject({
            status: 'rejected',
            amountCharged: '0.00',
        });
        const payableWindow = futureWindow(48);
        const approvedAt = Date.now();
        const payable = await postBooking(
            customer.accessToken,
            vehicleId,
            payableWindow.start,
            payableWindow.end,
            'phase4-pay',
        );
        const payableId = payable.json<{ data: { id: string } }>().data.id;
        const approval = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/bookings/${payableId}/approve`,
            headers: bearer(owner.accessToken),
        });
        expect(approval.statusCode).toBe(200);
        const approvedBody = approval.json<{
            data: {
                status: string;
                paymentDeadlineAt: string;
                amountCharged: string;
            };
        }>().data;
        expect(approvedBody.status).toBe('pending_payment');
        expect(approvedBody.amountCharged).toBe('0.00');
        const deadline = Date.parse(approvedBody.paymentDeadlineAt);
        expect(deadline).toBeGreaterThanOrEqual(
            approvedAt + 45 * 60_000 - 5_000,
        );
        expect(deadline).toBeLessThanOrEqual(Date.now() + 45 * 60_000 + 5_000);
        const unpaidCancel = await app.inject({
            method: 'POST',
            url: `/api/v1/bookings/${payableId}/cancel`,
            headers: bearer(customer.accessToken),
            payload: { reason: 'changed plans' },
        });
        expect(unpaidCancel.statusCode).toBe(200);
        expect(
            unpaidCancel.json<{
                data: { status: string; cancelledBy: string };
            }>().data,
        ).toMatchObject({
            status: 'cancelled',
            cancelledBy: customer.user.id,
        });
        await pool.query(
            `UPDATE bookings SET status = 'confirmed', cancelled_at = NULL, cancelled_by = NULL WHERE id = $1`,
            [payableId],
        );
        const paidCancel = await app.inject({
            method: 'POST',
            url: `/api/v1/bookings/${payableId}/cancel`,
            headers: bearer(customer.accessToken),
            payload: {},
        });
        expect(paidCancel.statusCode).toBe(409);
        expect(
            (
                await pool.query<{ count: string }>(
                    'SELECT count(*) FROM payments',
                )
            ).rows[0].count,
        ).toBe('0');
    });

    it('Phase4 expiry uses the payment deadline and the owner-response SLA, not hold_expires_at', async () => {
        const { customer, vehicleId } = await phase4Fixture();
        await pool.query(
            'UPDATE platform_settings SET owner_approval_deadline_minutes = 30 WHERE id = 1',
        );
        const insert = async (
            status: string,
            offsetDays: number,
            createdAgo: string,
            deadline: string | null,
            hold: string | null,
        ) => {
            await pool.query(
                `INSERT INTO bookings (customer_id, vehicle_id, start_time, end_time, rental_amount, extras_amount, tax_amount, deposit_amount, total_amount, status, created_at, payment_deadline_at, hold_expires_at)
                 VALUES ($1, $2, now() + ($3::int * interval '1 day'), now() + ($3::int * interval '1 day') + interval '2 days', 100, 0, 18, 0, 118, $4::booking_status, now() - $5::interval, CASE WHEN $6::text IS NULL THEN NULL ELSE now() + $6::interval END, CASE WHEN $7::text IS NULL THEN NULL ELSE now() + $7::interval END)`,
                [
                    customer.user.id,
                    vehicleId,
                    offsetDays,
                    status,
                    createdAgo,
                    deadline,
                    hold,
                ],
            );
        };
        await insert('pending_owner_approval', 60, '2 hours', null, null);
        await insert('pending_owner_approval', 64, '5 minutes', null, null);
        await insert('pending_payment', 68, '1 hour', '-2 hours', '-1 hour');
        await insert('pending_payment', 72, '1 hour', '2 hours', '-1 hour');
        await insert('confirmed', 76, '5 days', null, '-1 hour');
        const expired = await app.get(BookingsService).expireDue(new Date());
        expect(expired).toHaveLength(2);
        const statuses = (
            await pool.query<{ status: string }>(
                'SELECT status FROM bookings ORDER BY start_time',
            )
        ).rows.map((row) => row.status);
        expect(statuses).toEqual([
            'expired',
            'pending_owner_approval',
            'expired',
            'pending_payment',
            'confirmed',
        ]);
    });

    it('Phase4 concurrent creates leave one pending_owner_approval row', async () => {
        const { customer, vehicleId } = await phase4Fixture();
        const window = futureWindow(80);
        const [first, second] = await Promise.all([
            postBooking(
                customer.accessToken,
                vehicleId,
                window.start,
                window.end,
                'phase4-race-a',
            ),
            postBooking(
                customer.accessToken,
                vehicleId,
                window.start,
                window.end,
                'phase4-race-b',
            ),
        ]);
        const codes = [first.statusCode, second.statusCode].sort();
        expect(codes).toEqual([201, 409]);
        const rows = await pool.query<{ status: string }>(
            'SELECT status FROM bookings',
        );
        expect(rows.rows).toEqual([{ status: 'pending_owner_approval' }]);
        expect(
            (
                await pool.query<{ count: string }>(
                    'SELECT count(*) FROM payments',
                )
            ).rows[0].count,
        ).toBe('0');
    });

    const signWebhook = (payload: string, secret?: string) =>
        createHmac(
            'sha256',
            secret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
        )
            .update(payload)
            .digest('hex');

    const postWebhook = (body: unknown, secret?: string) => {
        const payload = JSON.stringify(body);
        return app.inject({
            method: 'POST',
            url: '/api/v1/payments/razorpay/webhook',
            headers: {
                'content-type': 'application/json',
                'x-razorpay-signature': signWebhook(payload, secret),
            },
            payload,
        });
    };

    const paymentEvent = (
        name: 'payment.captured' | 'payment.authorized',
        orderId: string,
        paymentId: string,
        amount: number,
    ) => ({
        event: name,
        payload: {
            payment: {
                entity: {
                    id: paymentId,
                    order_id: orderId,
                    amount,
                    currency: 'INR',
                    status:
                        name === 'payment.captured' ? 'captured' : 'authorized',
                },
            },
        },
    });

    it('Phase5 captures the server total after approval and refunds a 0 bps cancel', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        const stranger = await loginPhone('9876543213');
        await pool.query(
            'UPDATE vehicles SET security_deposit = 500 WHERE id = $1',
            [vehicleId],
        );
        const window = futureWindow(90);
        const created = await postBooking(
            customer.accessToken,
            vehicleId,
            window.start,
            window.end,
            'phase5-create',
        );
        expect(created.statusCode).toBe(201);
        const bookingId = created.json<{ data: { id: string } }>().data.id;
        const approved = await app.inject({
            method: 'POST',
            url: `/api/v1/owners/bookings/${bookingId}/approve`,
            headers: bearer(owner.accessToken),
        });
        expect(approved.statusCode).toBe(200);
        expect(
            approved.json<{ data: { amountCharged: string } }>().data
                .amountCharged,
        ).toBe('0.00');
        expect(
            (
                await pool.query<{ count: string }>(
                    'SELECT count(*) FROM payments',
                )
            ).rows[0].count,
        ).toBe('0');
        const quoted = created.json<{
            data: {
                totalAmount: string;
                rentalAmount: string;
                taxAmount: string;
                depositAmount: string;
            };
        }>().data;
        expect(quoted).toMatchObject({
            rentalAmount: '200.00',
            taxAmount: '36.00',
            depositAmount: '500.00',
            totalAmount: '736.00',
        });
        const orders: number[] = [];
        const refunds: number[] = [];
        const fetchMock = jest
            .spyOn(globalThis, 'fetch')
            .mockImplementation((input: unknown, init?: { body?: unknown }) => {
                const url = fetchTarget(input);
                const body = JSON.parse(fetchPayload(init?.body)) as {
                    amount?: number;
                    receipt?: string;
                };
                if (url.endsWith('/v1/orders')) {
                    orders.push(body.amount ?? 0);
                    return Response.json({
                        id: `order_phase5_${orders.length}`,
                        amount: body.amount,
                        currency: 'INR',
                    });
                }
                if (url.endsWith('/refund')) {
                    refunds.push(body.amount ?? 0);
                    return Response.json({
                        id: `rfnd_${body.receipt}`,
                        amount: body.amount,
                        status: 'processed',
                    });
                }
                if (url.endsWith('/capture')) {
                    return Response.json({
                        id: 'pay_authorized',
                        amount: body.amount,
                        currency: 'INR',
                        status: 'captured',
                    });
                }
                return new Response('missing', { status: 404 });
            });
        try {
            const rejectedAmount = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(customer.accessToken),
                    'idempotency-key': 'phase5-order',
                },
                payload: { amount: 1 },
            });
            expect(rejectedAmount.statusCode).toBe(422);
            expect(orders).toHaveLength(0);
            const denied = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(stranger.accessToken),
                    'idempotency-key': 'phase5-stranger',
                },
                payload: {},
            });
            expect(denied.statusCode).toBe(404);
            const order = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(customer.accessToken),
                    'idempotency-key': 'phase5-order',
                },
                payload: {},
            });
            expect(order.statusCode).toBe(201);
            const orderBody = order.json<{
                data: { orderId: string; amount: string; keyId: string };
            }>().data;
            expect(orderBody.amount).toBe('736.00');
            expect(orderBody.keyId).toBe('rzp_test_phase5key');
            expect(JSON.stringify(orderBody)).not.toContain(
                'phase5-key-secret',
            );
            expect(JSON.stringify(orderBody)).not.toContain(
                'phase5-webhook-secret',
            );
            expect(orders).toEqual([73600]);
            const replay = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(customer.accessToken),
                    'idempotency-key': 'phase5-order',
                },
                payload: {},
            });
            expect(replay.statusCode).toBe(201);
            expect(
                replay.json<{ data: { orderId: string } }>().data.orderId,
            ).toBe(orderBody.orderId);
            const otherKey = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(customer.accessToken),
                    'idempotency-key': 'phase5-order-again',
                },
                payload: {},
            });
            expect(otherKey.statusCode).toBe(201);
            expect(
                otherKey.json<{ data: { orderId: string } }>().data.orderId,
            ).toBe(orderBody.orderId);
            expect(orders).toEqual([73600]);
            const badSignature = await postWebhook(
                paymentEvent(
                    'payment.captured',
                    orderBody.orderId,
                    'pay_phase5',
                    73600,
                ),
                'wrong-webhook-secret',
            );
            expect(badSignature.statusCode).toBe(401);
            const mismatch = await postWebhook(
                paymentEvent(
                    'payment.captured',
                    orderBody.orderId,
                    'pay_phase5',
                    1,
                ),
            );
            expect(mismatch.statusCode).toBe(400);
            expect(mismatch.json<{ code: string }>().code).toBe(
                'VALIDATION_ERROR',
            );
            const authorized = await postWebhook(
                paymentEvent(
                    'payment.authorized',
                    orderBody.orderId,
                    'pay_phase5',
                    73600,
                ),
            );
            expect(authorized.statusCode).toBe(200);
            const stillPending = await pool.query<{ status: string }>(
                'SELECT status FROM bookings WHERE id = $1',
                [bookingId],
            );
            expect(stillPending.rows[0].status).toBe('pending_payment');
            const captured = await postWebhook(
                paymentEvent(
                    'payment.captured',
                    orderBody.orderId,
                    'pay_phase5',
                    73600,
                ),
            );
            expect(captured.statusCode).toBe(200);
            const replayed = await postWebhook(
                paymentEvent(
                    'payment.captured',
                    orderBody.orderId,
                    'pay_phase5',
                    73600,
                ),
            );
            expect(replayed.statusCode).toBe(200);
            const stored = await pool.query<{
                status: string;
                amount: string;
                provider_payment_id: string;
                deposit_status: string;
            }>(
                `SELECT b.status, p.amount::text AS amount, p.provider_payment_id, b.deposit_status
                 FROM bookings b JOIN payments p ON p.booking_id = b.id WHERE b.id = $1`,
                [bookingId],
            );
            expect(stored.rows).toEqual([
                {
                    status: 'confirmed',
                    amount: '736.00',
                    provider_payment_id: 'pay_phase5',
                    deposit_status: 'held',
                },
            ]);
            const viewed = await app.inject({
                method: 'GET',
                url: `/api/v1/bookings/${bookingId}`,
                headers: bearer(customer.accessToken),
            });
            expect(
                viewed.json<{ data: { amountCharged: string } }>().data
                    .amountCharged,
            ).toBe('736.00');
            const cancelled = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/cancel`,
                headers: bearer(customer.accessToken),
                payload: { reason: 'plans' },
            });
            expect(cancelled.statusCode).toBe(200);
            expect(
                cancelled.json<{ data: { status: string } }>().data.status,
            ).toBe('cancelled');
            expect(refunds).toEqual([23600, 50000]);
            const lines = await pool.query<{ kind: string; amount: string }>(
                `SELECT kind, amount::text AS amount FROM refunds WHERE booking_id = $1 ORDER BY kind`,
                [bookingId],
            );
            expect(lines.rows).toEqual([
                { kind: 'rental_tax', amount: '236.00' },
                { kind: 'deposit', amount: '500.00' },
            ]);
            const again = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/cancel`,
                headers: bearer(customer.accessToken),
                payload: {},
            });
            expect(again.statusCode).toBe(200);
            expect(refunds).toEqual([23600, 50000]);
            const payment = await pool.query<{ status: string }>(
                'SELECT status FROM payments WHERE booking_id = $1',
                [bookingId],
            );
            expect(payment.rows[0].status).toBe('refunded');
        } finally {
            fetchMock.mockRestore();
        }
    });

    it('Phase5 refunds from the booking fee snapshot when settings change', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        await pool.query(
            'UPDATE vehicles SET security_deposit = 500 WHERE id = $1',
            [vehicleId],
        );
        const fetchMock = jest
            .spyOn(globalThis, 'fetch')
            .mockImplementation((input: unknown, init?: { body?: unknown }) => {
                const url = fetchTarget(input);
                const body = JSON.parse(fetchPayload(init?.body)) as {
                    amount?: number;
                    receipt?: string;
                };
                if (url.endsWith('/v1/orders')) {
                    return Response.json({
                        id: `order_${body.receipt}`,
                        amount: body.amount,
                        currency: 'INR',
                    });
                }
                if (url.endsWith('/refund')) {
                    return Response.json({
                        id: `rfnd_${body.receipt}`,
                        amount: body.amount,
                        status: 'processed',
                    });
                }
                return Response.json({
                    id: 'pay_cap',
                    amount: body.amount,
                    currency: 'INR',
                    status: 'captured',
                });
            });
        const pay = async (offset: number, key: string) => {
            const window = futureWindow(offset);
            const created = await postBooking(
                customer.accessToken,
                vehicleId,
                window.start,
                window.end,
                key,
            );
            expect(created.statusCode).toBe(201);
            const bookingId = created.json<{ data: { id: string } }>().data.id;
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${bookingId}/approve`,
                        headers: bearer(owner.accessToken),
                    })
                ).statusCode,
            ).toBe(200);
            const order = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(customer.accessToken),
                    'idempotency-key': `${key}-pay`,
                },
                payload: {},
            });
            expect(order.statusCode).toBe(201);
            const orderId = order.json<{ data: { orderId: string } }>().data
                .orderId;
            const captured = await postWebhook(
                paymentEvent('payment.captured', orderId, `pay_${key}`, 73600),
            );
            expect(captured.statusCode).toBe(200);
            return bookingId;
        };
        try {
            await pool.query(
                'UPDATE platform_settings SET cancellation_fee_bps = 1000 WHERE id = 1',
            );
            const tenPercent = await pay(120, 'phase5-bps');
            await pool.query(
                'UPDATE platform_settings SET cancellation_fee_bps = 5000 WHERE id = 1',
            );
            const cancelled = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${tenPercent}/cancel`,
                headers: bearer(customer.accessToken),
                payload: {},
            });
            expect(cancelled.statusCode).toBe(200);
            const lines = await pool.query<{ kind: string; amount: string }>(
                `SELECT kind, amount::text AS amount FROM refunds WHERE booking_id = $1 ORDER BY kind`,
                [tenPercent],
            );
            expect(lines.rows).toEqual([
                { kind: 'rental_tax', amount: '216.00' },
                { kind: 'deposit', amount: '500.00' },
            ]);
            expect(
                (
                    await pool.query<{ status: string }>(
                        'SELECT status FROM payments WHERE booking_id = $1',
                        [tenPercent],
                    )
                ).rows[0].status,
            ).toBe('succeeded');
            await pool.query(
                'UPDATE platform_settings SET cancellation_fee_bps = 0 WHERE id = 1',
            );
            const full = await pay(130, 'phase5-zero');
            await pool.query(
                'UPDATE platform_settings SET cancellation_fee_bps = 2500 WHERE id = 1',
            );
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/bookings/${full}/cancel`,
                        headers: bearer(customer.accessToken),
                        payload: {},
                    })
                ).statusCode,
            ).toBe(200);
            const fullLines = await pool.query<{
                kind: string;
                amount: string;
            }>(
                `SELECT kind, amount::text AS amount FROM refunds WHERE booking_id = $1 ORDER BY kind`,
                [full],
            );
            expect(fullLines.rows).toEqual([
                { kind: 'rental_tax', amount: '236.00' },
                { kind: 'deposit', amount: '500.00' },
            ]);
        } finally {
            fetchMock.mockRestore();
        }
    });

    it('Phase5 no-show keeps the deposit and release refunds only a completed deposit', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        await pool.query(
            'UPDATE vehicles SET security_deposit = 500 WHERE id = $1',
            [vehicleId],
        );
        const refunds: Array<{ amount: number; url: string }> = [];
        const fetchMock = jest
            .spyOn(globalThis, 'fetch')
            .mockImplementation((input: unknown, init?: { body?: unknown }) => {
                const url = fetchTarget(input);
                const body = JSON.parse(fetchPayload(init?.body)) as {
                    amount?: number;
                    receipt?: string;
                };
                if (url.endsWith('/v1/orders')) {
                    return Response.json({
                        id: `order_${body.receipt}`,
                        amount: body.amount,
                        currency: 'INR',
                    });
                }
                if (url.endsWith('/refund')) {
                    refunds.push({ amount: body.amount ?? 0, url });
                    return Response.json({
                        id: `rfnd_${body.receipt}`,
                        amount: body.amount,
                        status: 'processed',
                    });
                }
                return Response.json({ ok: true });
            });
        const pay = async (offset: number, key: string) => {
            const window = futureWindow(offset);
            const created = await postBooking(
                customer.accessToken,
                vehicleId,
                window.start,
                window.end,
                key,
            );
            expect(created.statusCode).toBe(201);
            const bookingId = created.json<{ data: { id: string } }>().data.id;
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${bookingId}/approve`,
                        headers: bearer(owner.accessToken),
                    })
                ).statusCode,
            ).toBe(200);
            const order = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(customer.accessToken),
                    'idempotency-key': `${key}-pay`,
                },
                payload: {},
            });
            expect(order.statusCode).toBe(201);
            const orderId = order.json<{ data: { orderId: string } }>().data
                .orderId;
            expect(
                (
                    await postWebhook(
                        paymentEvent(
                            'payment.captured',
                            orderId,
                            `pay_${key}`,
                            73600,
                        ),
                    )
                ).statusCode,
            ).toBe(200);
            return bookingId;
        };
        const shiftToNow = (bookingId: string) =>
            pool.query(
                `UPDATE bookings
                 SET start_time = now() - interval '2 hours',
                     end_time = now() + interval '26 hours'
                 WHERE id = $1`,
                [bookingId],
            );
        try {
            const missed = await pay(150, 'phase5-noshow');
            const unpaid = await postBooking(
                customer.accessToken,
                vehicleId,
                futureWindow(160).start,
                futureWindow(160).end,
                'phase5-unpaid',
            );
            const unpaidId = unpaid.json<{ data: { id: string } }>().data.id;
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${unpaidId}/approve`,
                        headers: bearer(owner.accessToken),
                    })
                ).statusCode,
            ).toBe(200);
            await shiftToNow(missed);
            const noShow = await app
                .get(BookingsService)
                .transitionNoShows(new Date());
            expect(noShow).toEqual([missed]);
            expect(
                (
                    await pool.query<{
                        status: string;
                        deposit_status: string;
                    }>(
                        'SELECT status, deposit_status FROM bookings WHERE id = $1',
                        [missed],
                    )
                ).rows[0],
            ).toEqual({ status: 'no_show', deposit_status: 'held' });
            expect(
                (
                    await pool.query<{ status: string }>(
                        'SELECT status FROM bookings WHERE id = $1',
                        [unpaidId],
                    )
                ).rows[0].status,
            ).toBe('pending_payment');
            expect(
                (
                    await pool.query<{ count: string }>(
                        'SELECT count(*) FROM refunds WHERE booking_id = $1',
                        [missed],
                    )
                ).rows[0].count,
            ).toBe('0');
            await app.get(BookingsService).expireDue(new Date());
            expect(
                (
                    await pool.query<{ status: string }>(
                        'SELECT status FROM bookings WHERE id = $1',
                        [missed],
                    )
                ).rows[0].status,
            ).toBe('no_show');
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual(
                [],
            );

            const accepted = await pay(170, 'phase5-accept');
            await shiftToNow(accepted);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/bookings/${accepted}/check-in`,
                        headers: bearer(customer.accessToken),
                    })
                ).statusCode,
            ).toBe(200);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/bookings/${accepted}/cancel`,
                        headers: bearer(customer.accessToken),
                        payload: {},
                    })
                ).statusCode,
            ).toBe(409);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${accepted}/complete`,
                        headers: bearer(customer.accessToken),
                        payload: { vehicleOk: true },
                    })
                ).statusCode,
            ).toBe(403);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${accepted}/complete`,
                        headers: bearer(owner.accessToken),
                        payload: { vehicleOk: true },
                    })
                ).statusCode,
            ).toBe(200);
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual([
                accepted,
            ]);
            expect(refunds.map((refund) => refund.amount)).toEqual([50000]);
            const acceptedLines = await pool.query<{
                kind: string;
                amount: string;
            }>(
                `SELECT kind, amount::text AS amount FROM refunds WHERE booking_id = $1`,
                [accepted],
            );
            expect(acceptedLines.rows).toEqual([
                { kind: 'deposit', amount: '500.00' },
            ]);

            const held = await pay(180, 'phase5-window');
            await shiftToNow(held);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/bookings/${held}/check-in`,
                        headers: bearer(customer.accessToken),
                    })
                ).statusCode,
            ).toBe(200);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${held}/complete`,
                        headers: bearer(owner.accessToken),
                        payload: { vehicleOk: false },
                    })
                ).statusCode,
            ).toBe(200);
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual(
                [],
            );
            await pool.query(
                `UPDATE bookings SET completed_at = now() - interval '8 days' WHERE id = $1`,
                [held],
            );
            await pool.query(
                `INSERT INTO disputes (booking_id, status) VALUES ($1, 'open')`,
                [held],
            );
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual(
                [],
            );
            await pool.query(
                `UPDATE disputes SET status = 'resolved', resolved_at = now() WHERE booking_id = $1`,
                [held],
            );
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual([
                held,
            ]);
            const heldLines = await pool.query<{
                kind: string;
                amount: string;
            }>(
                `SELECT kind, amount::text AS amount FROM refunds WHERE booking_id = $1`,
                [held],
            );
            expect(heldLines.rows).toEqual([
                { kind: 'deposit', amount: '500.00' },
            ]);
            expect(refunds.map((refund) => refund.amount)).toEqual([
                50000, 50000,
            ]);
        } finally {
            fetchMock.mockRestore();
        }
    });

    it('Phase6 pays the rental after the dispute window and freezes money while a dispute is open', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        const admin = await loginPhone('9876543212');
        const subAdmin = await loginPhone('9876543214');
        await pool.query(
            `INSERT INTO user_roles (user_id, role) VALUES ($1, 'platform_admin'), ($2, 'sub_admin')`,
            [admin.user.id, subAdmin.user.id],
        );
        await pool.query(
            'UPDATE vehicles SET security_deposit = 500 WHERE id = $1',
            [vehicleId],
        );
        const ownerDocumentId = (
            await pool.query<{ id: string }>(
                `INSERT INTO user_documents (user_id, document_type, storage_key, status)
                 VALUES ($1, 'identity', 'uat/phase6-owner-identity', 'verified')
                 RETURNING id`,
                [owner.user.id],
            )
        ).rows[0].id;
        const customerDocumentId = (
            await pool.query<{ id: string }>(
                `INSERT INTO user_documents (user_id, document_type, storage_key, status)
                 VALUES ($1, 'identity', 'uat/phase6-customer-identity', 'verified')
                 RETURNING id`,
                [customer.user.id],
            )
        ).rows[0].id;
        const fetchMock = jest
            .spyOn(globalThis, 'fetch')
            .mockImplementation((input: unknown, init?: { body?: unknown }) => {
                const url = fetchTarget(input);
                const payload = JSON.parse(fetchPayload(init?.body)) as {
                    amount?: number;
                    receipt?: string;
                };
                if (url.endsWith('/v1/orders')) {
                    return Response.json({
                        id: `order_${payload.receipt}`,
                        amount: payload.amount,
                        currency: 'INR',
                    });
                }
                if (url.endsWith('/refund')) {
                    return Response.json({
                        id: `rfnd_${payload.receipt}`,
                        amount: payload.amount,
                        status: 'processed',
                    });
                }
                return Response.json({ ok: true });
            });
        const pay = async (offset: number, key: string) => {
            const window = futureWindow(offset);
            const created = await postBooking(
                customer.accessToken,
                vehicleId,
                window.start,
                window.end,
                key,
            );
            expect(created.statusCode).toBe(201);
            const bookingId = created.json<{ data: { id: string } }>().data.id;
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${bookingId}/approve`,
                        headers: bearer(owner.accessToken),
                    })
                ).statusCode,
            ).toBe(200);
            const order = await app.inject({
                method: 'POST',
                url: `/api/v1/bookings/${bookingId}/payment-orders`,
                headers: {
                    ...bearer(customer.accessToken),
                    'idempotency-key': `${key}-pay`,
                },
                payload: {},
            });
            expect(order.statusCode).toBe(201);
            const orderId = order.json<{ data: { orderId: string } }>().data
                .orderId;
            expect(
                (
                    await postWebhook(
                        paymentEvent(
                            'payment.captured',
                            orderId,
                            `pay_${key}`,
                            73600,
                        ),
                    )
                ).statusCode,
            ).toBe(200);
            return bookingId;
        };
        const shiftToNow = (bookingId: string) =>
            pool.query(
                `UPDATE bookings
                 SET start_time = now() - interval '2 hours',
                     end_time = now() + interval '26 hours'
                 WHERE id = $1`,
                [bookingId],
            );
        const finish = async (bookingId: string, vehicleOk: boolean) => {
            await shiftToNow(bookingId);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/bookings/${bookingId}/check-in`,
                        headers: bearer(customer.accessToken),
                    })
                ).statusCode,
            ).toBe(200);
            expect(
                (
                    await app.inject({
                        method: 'POST',
                        url: `/api/v1/owners/bookings/${bookingId}/complete`,
                        headers: bearer(owner.accessToken),
                        payload: { vehicleOk },
                    })
                ).statusCode,
            ).toBe(200);
        };
        const ageWindow = (bookingId: string) =>
            pool.query(
                `UPDATE bookings SET completed_at = now() - interval '8 days' WHERE id = $1`,
                [bookingId],
            );
        const openDispute = (
            token: string,
            bookingId: string,
            evidenceDocumentIds?: string[],
        ) =>
            app.inject({
                method: 'POST',
                url: `/api/v1/owners/bookings/${bookingId}/disputes`,
                headers: bearer(token),
                payload: {
                    reason: 'scratch on the panel',
                    ...(evidenceDocumentIds ? { evidenceDocumentIds } : {}),
                },
            });
        const resolveDispute = (
            token: string,
            disputeId: string,
            payload: Record<string, string>,
        ) =>
            app.inject({
                method: 'POST',
                url: `/api/v1/admin/disputes/${disputeId}/resolve`,
                headers: bearer(token),
                payload,
            });
        const payoutRows = (bookingId: string) =>
            pool.query<{
                amount: string;
                item_amount: string;
                status: string;
                provider_payout_id: string | null;
                eligible: boolean;
                commission_bps_snapshot: number | null;
            }>(
                `SELECT p.amount::text AS amount,
                        i.amount::text AS item_amount,
                        p.status,
                        p.provider_payout_id,
                        p.eligible_at = b.completed_at + (b.dispute_window_days_snapshot * interval '1 day') AS eligible,
                        b.commission_bps_snapshot
                 FROM payouts p
                 JOIN payout_items i ON i.payout_id = p.id
                 JOIN bookings b ON b.id = i.booking_id
                 WHERE i.booking_id = $1`,
                [bookingId],
            );
        const depositRefund = (bookingId: string) =>
            pool.query<{ amount: string }>(
                `SELECT amount::text AS amount FROM refunds
                 WHERE booking_id = $1 AND kind = 'deposit'`,
                [bookingId],
            );
        try {
            const unpaid = await pay(40, 'phase6-unpaid');
            expect(
                (await openDispute(owner.accessToken, unpaid)).statusCode,
            ).toBe(409);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([]);

            const accepted = await pay(48, 'phase6-accepted');
            await finish(accepted, true);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([]);
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual([
                accepted,
            ]);
            expect((await depositRefund(accepted)).rows).toEqual([
                { amount: '500.00' },
            ]);
            expect(
                (await openDispute(customer.accessToken, accepted)).statusCode,
            ).toBe(403);
            const acceptedOpen = await openDispute(
                owner.accessToken,
                accepted,
                [ownerDocumentId],
            );
            expect(acceptedOpen.statusCode).toBe(201);
            const acceptedDisputeId = acceptedOpen.json<{
                data: {
                    id: string;
                    status: string;
                    evidenceDocumentIds: string[];
                };
            }>().data;
            expect(acceptedDisputeId.status).toBe('open');
            expect(acceptedDisputeId.evidenceDocumentIds).toEqual([
                ownerDocumentId,
            ]);
            expect(
                (
                    await pool.query<{ status: string }>(
                        'SELECT status FROM bookings WHERE id = $1',
                        [accepted],
                    )
                ).rows[0].status,
            ).toBe('completed');
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([]);
            expect(
                (
                    await resolveDispute(
                        owner.accessToken,
                        acceptedDisputeId.id,
                        {
                            resolution: 'owner cannot resolve',
                        },
                    )
                ).statusCode,
            ).toBe(403);
            expect(
                (
                    await resolveDispute(
                        customer.accessToken,
                        acceptedDisputeId.id,
                        { resolution: 'customer cannot resolve' },
                    )
                ).statusCode,
            ).toBe(403);
            expect(
                (
                    await resolveDispute(
                        admin.accessToken,
                        acceptedDisputeId.id,
                        {
                            resolution: 'withhold after release',
                            depositWithheldAmount: '10.00',
                        },
                    )
                ).statusCode,
            ).toBe(409);
            expect(
                (
                    await resolveDispute(
                        admin.accessToken,
                        acceptedDisputeId.id,
                        {
                            resolution: 'no damage',
                        },
                    )
                ).statusCode,
            ).toBe(200);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([]);
            await ageWindow(accepted);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([accepted]);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([]);
            expect((await payoutRows(accepted)).rows).toEqual([
                {
                    amount: '200.00',
                    item_amount: '200.00',
                    status: 'pending',
                    provider_payout_id: null,
                    eligible: true,
                    commission_bps_snapshot: null,
                },
            ]);

            const held = await pay(56, 'phase6-held');
            await finish(held, false);
            expect(
                (
                    await openDispute(owner.accessToken, held, [
                        customerDocumentId,
                    ])
                ).statusCode,
            ).toBe(400);
            const heldOpen = await openDispute(owner.accessToken, held, [
                ownerDocumentId,
            ]);
            expect(heldOpen.statusCode).toBe(201);
            const heldDisputeId = heldOpen.json<{ data: { id: string } }>().data
                .id;
            expect(
                (await openDispute(owner.accessToken, held)).statusCode,
            ).toBe(409);
            await ageWindow(held);
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual(
                [],
            );
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([]);
            expect(
                (
                    await resolveDispute(subAdmin.accessToken, heldDisputeId, {
                        resolution: 'no damage',
                    })
                ).statusCode,
            ).toBe(200);
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual([
                held,
            ]);
            expect((await depositRefund(held)).rows).toEqual([
                { amount: '500.00' },
            ]);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([held]);
            expect((await payoutRows(held)).rows[0].amount).toBe('200.00');

            const damage = await pay(64, 'phase6-damage');
            await finish(damage, false);
            const damageOpen = await openDispute(owner.accessToken, damage);
            expect(damageOpen.statusCode).toBe(201);
            const damageDisputeId = damageOpen.json<{ data: { id: string } }>()
                .data.id;
            await ageWindow(damage);
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual(
                [],
            );
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([]);
            expect(
                (
                    await resolveDispute(
                        subAdmin.accessToken,
                        damageDisputeId,
                        {
                            resolution: 'panel damage',
                            depositWithheldAmount: '200.00',
                            payoutAdjustmentAmount: '50.00',
                        },
                    )
                ).statusCode,
            ).toBe(200);
            expect(await app.get(PaymentsService).releaseDeposits()).toEqual([
                damage,
            ]);
            expect((await depositRefund(damage)).rows).toEqual([
                { amount: '300.00' },
            ]);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([damage]);
            expect((await payoutRows(damage)).rows[0]).toMatchObject({
                amount: '150.00',
                item_amount: '150.00',
                status: 'pending',
                provider_payout_id: null,
                eligible: true,
                commission_bps_snapshot: null,
            });

            const late = await pay(72, 'phase6-late');
            await finish(late, false);
            await ageWindow(late);
            expect(
                (await openDispute(owner.accessToken, late)).statusCode,
            ).toBe(409);
            expect(
                await app.get(PayoutsService).createEligiblePayouts(),
            ).toEqual([late]);
            expect((await payoutRows(late)).rows[0].amount).toBe('200.00');
            const settings = await pool.query<{
                commission_bps: number | null;
            }>('SELECT commission_bps FROM platform_settings WHERE id = 1');
            expect(settings.rows[0].commission_bps).toBeNull();
            const payoutCount = await pool.query<{ count: string }>(
                'SELECT count(*) FROM payout_items',
            );
            expect(payoutCount.rows[0].count).toBe('4');
        } finally {
            fetchMock.mockRestore();
        }
    }, 30000);

    it('Phase7 favorites, reviews, rating_desc, and review integrity trigger', async () => {
        const { customer, owner, vehicleId } = await phase4Fixture();
        const stranger = await loginPhone('9876543299');
        const fetchMock = jest
            .spyOn(globalThis, 'fetch')
            .mockImplementation((input: unknown, init?: { body?: unknown }) => {
                const url = fetchTarget(input);
                const payload = JSON.parse(fetchPayload(init?.body)) as {
                    amount?: number;
                    receipt?: string;
                };
                if (url.endsWith('/v1/orders')) {
                    return Response.json({
                        id: `order_${payload.receipt}`,
                        amount: payload.amount,
                        currency: 'INR',
                    });
                }
                return Response.json({ ok: true });
            });

        const addFavorite = await app.inject({
            method: 'POST',
            url: '/api/v1/favorites',
            headers: bearer(customer.accessToken),
            payload: { vehicleId },
        });
        expect(addFavorite.statusCode).toBe(201);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/favorites',
                    headers: bearer(customer.accessToken),
                    payload: { vehicleId },
                })
            ).statusCode,
        ).toBe(409);
        const list = await app.inject({
            method: 'GET',
            url: '/api/v1/favorites',
            headers: bearer(customer.accessToken),
        });
        expect(list.statusCode).toBe(200);
        expect(
            list.json<{ data: Array<{ vehicleId: string }> }>().data,
        ).toEqual(
            expect.arrayContaining([expect.objectContaining({ vehicleId })]),
        );
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: '/api/v1/favorites',
                    headers: bearer(stranger.accessToken),
                })
            ).json<{ data: unknown[] }>().data,
        ).toEqual([]);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: `/api/v1/vehicles/${vehicleId}`,
                    headers: bearer(customer.accessToken),
                })
            ).json<{ data: { isFavorite: boolean } }>().data.isFavorite,
        ).toBe(true);
        expect(
            (
                await app.inject({
                    method: 'DELETE',
                    url: `/api/v1/favorites/${vehicleId}`,
                    headers: bearer(stranger.accessToken),
                })
            ).statusCode,
        ).toBe(404);
        expect(
            (
                await app.inject({
                    method: 'DELETE',
                    url: `/api/v1/favorites/${vehicleId}`,
                    headers: bearer(customer.accessToken),
                })
            ).statusCode,
        ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: `/api/v1/vehicles/${vehicleId}`,
                    headers: bearer(customer.accessToken),
                })
            ).json<{ data: { isFavorite: boolean } }>().data.isFavorite,
        ).toBe(false);
        await pool.query(
            `UPDATE vehicles SET status = 'inactive' WHERE id = $1`,
            [vehicleId],
        );
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: '/api/v1/favorites',
                    headers: bearer(customer.accessToken),
                    payload: { vehicleId },
                })
            ).statusCode,
        ).toBe(404);
        await pool.query(
            `UPDATE vehicles SET status = 'active' WHERE id = $1`,
            [vehicleId],
        );

        const window = futureWindow(200);
        const created = await postBooking(
            customer.accessToken,
            vehicleId,
            window.start,
            window.end,
            'phase7-review',
        );
        expect(created.statusCode).toBe(201);
        const bookingId = created.json<{ data: { id: string } }>().data.id;
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/bookings/${bookingId}/review`,
                    headers: bearer(customer.accessToken),
                    payload: { rating: 5, comment: 'too early' },
                })
            ).statusCode,
        ).toBe(409);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/bookings/${bookingId}/approve`,
                    headers: bearer(owner.accessToken),
                })
            ).statusCode,
        ).toBe(200);
        const order = await app.inject({
            method: 'POST',
            url: `/api/v1/bookings/${bookingId}/payment-orders`,
            headers: {
                ...bearer(customer.accessToken),
                'idempotency-key': 'phase7-review-pay',
            },
            payload: {},
        });
        expect(order.statusCode).toBe(201);
        const orderId = order.json<{ data: { orderId: string } }>().data
            .orderId;
        expect(
            (
                await postWebhook(
                    paymentEvent(
                        'payment.captured',
                        orderId,
                        'pay_phase7_review',
                        23600,
                    ),
                )
            ).statusCode,
        ).toBe(200);
        await pool.query(
            `UPDATE bookings
             SET start_time = now() - interval '2 hours',
                 end_time = now() + interval '26 hours'
             WHERE id = $1`,
            [bookingId],
        );
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/bookings/${bookingId}/check-in`,
                    headers: bearer(customer.accessToken),
                })
            ).statusCode,
        ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/owners/bookings/${bookingId}/complete`,
                    headers: bearer(owner.accessToken),
                    payload: { vehicleOk: true },
                })
            ).statusCode,
        ).toBe(200);
        const reviewed = await app.inject({
            method: 'POST',
            url: `/api/v1/bookings/${bookingId}/review`,
            headers: bearer(customer.accessToken),
            payload: { rating: 4, comment: ' smooth ride ' },
        });
        expect(reviewed.statusCode).toBe(201);
        expect(
            reviewed.json<{ data: { rating: number; comment: string } }>().data,
        ).toMatchObject({
            rating: 4,
            comment: 'smooth ride',
        });
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/bookings/${bookingId}/review`,
                    headers: bearer(customer.accessToken),
                    payload: { rating: 3 },
                })
            ).statusCode,
        ).toBe(409);
        expect(
            (
                await app.inject({
                    method: 'PATCH',
                    url: `/api/v1/bookings/${bookingId}/review`,
                    headers: bearer(customer.accessToken),
                    payload: { rating: 5 },
                })
            ).json<{ data: { rating: number } }>().data.rating,
        ).toBe(5);
        const reviewId = reviewed.json<{ data: { id: string } }>().data.id;
        expect(
            (
                await app.inject({
                    method: 'DELETE',
                    url: `/api/v1/bookings/${bookingId}/review`,
                    headers: bearer(customer.accessToken),
                })
            ).statusCode,
        ).toBe(404);
        const admin = await loginPhone('9876543298');
        await pool.query(
            `INSERT INTO user_roles (user_id, role) VALUES ($1, 'platform_admin')`,
            [admin.user.id],
        );
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/admin/reviews/${reviewId}/hide`,
                    headers: bearer(stranger.accessToken),
                })
            ).statusCode,
        ).toBe(403);
        const hidden = await app.inject({
            method: 'POST',
            url: `/api/v1/admin/reviews/${reviewId}/hide`,
            headers: bearer(admin.accessToken),
        });
        expect(hidden.statusCode).toBe(200);
        expect(
            hidden.json<{ data: { hiddenAt: string | null } }>().data.hiddenAt,
        ).toEqual(expect.any(String));
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/admin/reviews/${reviewId}/hide`,
                    headers: bearer(admin.accessToken),
                })
            ).statusCode,
        ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: `/api/v1/vehicles/${vehicleId}`,
                })
            ).json<{ data: { rating: number; ratingCount: number } }>().data,
        ).toMatchObject({ rating: 0, ratingCount: 0 });
        expect(
            (
                await app.inject({
                    method: 'PATCH',
                    url: `/api/v1/bookings/${bookingId}/review`,
                    headers: bearer(customer.accessToken),
                    payload: { rating: 1 },
                })
            ).statusCode,
        ).toBe(200);
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: `/api/v1/vehicles/${vehicleId}`,
                })
            ).json<{ data: { rating: number; ratingCount: number } }>().data,
        ).toMatchObject({ rating: 0, ratingCount: 0 });
        expect(
            (
                await app.inject({
                    method: 'POST',
                    url: `/api/v1/bookings/${bookingId}/review`,
                    headers: bearer(stranger.accessToken),
                    payload: { rating: 1 },
                })
            ).statusCode,
        ).toBe(404);
        const pendingId = (
            await postBooking(
                customer.accessToken,
                vehicleId,
                futureWindow(210).start,
                futureWindow(210).end,
                'phase7-trigger',
            )
        ).json<{ data: { id: string } }>().data.id;
        await expect(
            pool.query(
                `INSERT INTO vehicle_reviews (booking_id, vehicle_id, customer_id, rating)
                 VALUES ($1, $2, $3, 2)`,
                [pendingId, vehicleId, customer.user.id],
            ),
        ).rejects.toMatchObject({ code: '23514' });

        const ratingCity = await insertCity(`phase7-rating-${randomUUID()}`);
        const lowId = randomUUID();
        const midId = randomUUID();
        const highId = randomUUID();
        const regBase = randomUUID()
            .replaceAll('-', '')
            .slice(0, 6)
            .toUpperCase();
        await pool.query(
            `INSERT INTO vehicles (id, owner_id, brand, model, registration_number, manufacturing_year, seating_capacity, status, color, daily_rate, security_deposit, latitude, longitude, vehicle_type, transmission, fuel_type, area, city_id, created_at)
             VALUES
             ($1, $2, 'Low', 'Rate', $3, 2024, 2, 'active', 'Red', 100, 0, 23.03, 72.57, 'bike', 'manual', 'petrol', 'Area', $4, TIMESTAMPTZ '2026-01-01T00:00:00Z'),
             ($5, $2, 'Mid', 'Rate', $6, 2024, 2, 'active', 'Red', 100, 0, 23.03, 72.57, 'bike', 'manual', 'petrol', 'Area', $4, TIMESTAMPTZ '2026-01-02T00:00:00Z'),
             ($7, $2, 'High', 'Rate', $8, 2024, 2, 'active', 'Red', 100, 0, 23.03, 72.57, 'bike', 'manual', 'petrol', 'Area', $4, TIMESTAMPTZ '2026-01-03T00:00:00Z')`,
            [
                lowId,
                owner.user.id,
                `GJ7${regBase}A`,
                ratingCity,
                midId,
                `GJ7${regBase}B`,
                highId,
                `GJ7${regBase}C`,
            ],
        );
        const seedReview = async (
            vehicle: string,
            rating: number,
            suffix: string,
        ) => {
            const booking = randomUUID();
            await pool.query(
                `INSERT INTO bookings (id, customer_id, vehicle_id, start_time, end_time, total_amount, rental_amount, extras_amount, tax_amount, deposit_amount, status)
                 VALUES ($1, $2, $3, TIMESTAMPTZ '2026-02-01T00:00:00Z', TIMESTAMPTZ '2026-02-03T00:00:00Z', 100, 100, 0, 0, 0, 'completed')`,
                [booking, customer.user.id, vehicle],
            );
            await pool.query(
                `INSERT INTO vehicle_reviews (booking_id, vehicle_id, customer_id, rating)
                 VALUES ($1, $2, $3, $4)`,
                [booking, vehicle, customer.user.id, rating],
            );
            return suffix;
        };
        await seedReview(lowId, 2, 'low');
        await seedReview(midId, 4, 'mid');
        await seedReview(highId, 5, 'high');

        const ratingPage = await app.inject({
            method: 'GET',
            url: `/api/v1/vehicles?cityId=${ratingCity}&sort=rating_desc&limit=2`,
        });
        expect(ratingPage.statusCode).toBe(200);
        const firstPage = ratingPage.json<{
            data: {
                vehicles: Array<{ id: string; rating: number }>;
                nextCursor: string | null;
            };
        }>().data;
        expect(firstPage.vehicles.map((vehicle) => vehicle.id)).toEqual([
            highId,
            midId,
        ]);
        const ratingCursor = firstPage.nextCursor;
        expect(ratingCursor).toBeTruthy();
        const secondPage = await app.inject({
            method: 'GET',
            url: `/api/v1/vehicles?cityId=${ratingCity}&sort=rating_desc&limit=2&cursor=${encodeURIComponent(ratingCursor!)}`,
        });
        expect(
            secondPage.json<{ data: { vehicles: Array<{ id: string }> } }>()
                .data.vehicles[0]?.id,
        ).toBe(lowId);
        const anonymous = await app.inject({
            method: 'GET',
            url: `/api/v1/vehicles/${highId}`,
        });
        expect(
            anonymous.json<{ data: Record<string, unknown> }>().data,
        ).not.toHaveProperty('isFavorite');
        expect(
            anonymous.json<{ data: { rating: number; ratingCount: number } }>()
                .data,
        ).toMatchObject({ rating: 5, ratingCount: 1 });
        fetchMock.mockRestore();
    }, 30000);

    it('Phase8 BOLA returns not found for another customer booking get and list', async () => {
        const { customer, vehicleId } = await phase4Fixture();
        const stranger = await loginPhone('9876543287');
        const window = futureWindow(220);
        const created = await postBooking(
            customer.accessToken,
            vehicleId,
            window.start,
            window.end,
            'phase8-bola',
        );
        expect(created.statusCode).toBe(201);
        const bookingId = created.json<{ data: { id: string } }>().data.id;
        expect(
            (
                await app.inject({
                    method: 'GET',
                    url: `/api/v1/bookings/${bookingId}`,
                    headers: bearer(stranger.accessToken),
                })
            ).statusCode,
        ).toBe(404);
        const list = await app.inject({
            method: 'GET',
            url: '/api/v1/bookings',
            headers: bearer(stranger.accessToken),
        });
        expect(list.statusCode).toBe(200);
        const ids = list
            .json<{ data: Array<{ id: string }> }>()
            .data.map((row) => row.id);
        expect(ids).not.toContain(bookingId);
    });

    it('Phase8 OpenAPI documents hardened route envelopes', async () => {
        const { DocumentBuilder, SwaggerModule } =
            await import('@nestjs/swagger');
        const document = SwaggerModule.createDocument(
            app,
            new DocumentBuilder().setVersion('1.0').addBearerAuth().build(),
        );
        const requiredPaths = [
            '/api/v1/bookings',
            '/api/v1/bookings/{id}',
            '/api/v1/favorites',
            '/api/v1/vehicles',
            '/api/v1/vehicles/{id}',
            '/api/v1/bookings/{id}/payment-orders',
            '/api/v1/payments/razorpay/webhook',
            '/api/v1/bookings/{bookingId}/review',
            '/api/v1/owners/bookings/{id}/disputes',
            '/api/v1/admin/disputes/{id}/resolve',
        ];
        for (const path of requiredPaths) {
            expect(document.paths[path]).toBeDefined();
        }
        const schemas: Record<string, unknown> =
            document.components?.schemas ?? {};
        for (const name of [
            'BookingOkResponseDto',
            'BookingViewDto',
            'DiscoveryListOkResponseDto',
            'PaymentWebhookOkResponseDto',
        ]) {
            expect(schemas[name]).toBeDefined();
        }
        const bookingOk = schemas.BookingOkResponseDto as {
            properties?: Record<
                string,
                { type?: string; $ref?: string } | undefined
            >;
        };
        expect(bookingOk.properties?.success?.type).toBe('boolean');
        expect(bookingOk.properties?.message?.type).toBe('string');
        expect(bookingOk.properties?.data?.$ref).toBe(
            '#/components/schemas/BookingViewDto',
        );
    });
});

describe('HAP-002/HAP-020 production boot', () => {
    it('boots with static OTP off and serves no Swagger in production', async () => {
        const config = validateEnvironment({
            ...process.env,
            NODE_ENV: 'production',
            STATIC_OTP_ENABLED: 'false',
        });
        const module = await Test.createTestingModule({ imports: [AppModule] })
            .overrideProvider(ConfigService)
            .useValue(new ConfigService(config))
            .overrideProvider(FIREBASE_STORAGE)
            .useValue({ file: jest.fn() })
            .overrideProvider(TWILIO_CLIENT)
            .useValue({ verify: { v2: { services: jest.fn() } } })
            .compile();
        const production = module.createNestApplication<NestFastifyApplication>(
            new FastifyAdapter({ trustProxy: config.TRUST_PROXY }),
        );
        try {
            await configureApp(production);
            await production.init();
            await production.getHttpAdapter().getInstance().ready();
            expect(
                production.get(ConfigService).get('STATIC_OTP_ENABLED'),
            ).toBe(false);
            expect(
                (
                    await production.inject({
                        method: 'GET',
                        url: '/health/ready',
                    })
                ).statusCode,
            ).toBe(200);
            expect(
                (await production.inject({ method: 'GET', url: '/api/docs' }))
                    .statusCode,
            ).toBe(404);
        } finally {
            await production.close();
        }
    });
});
