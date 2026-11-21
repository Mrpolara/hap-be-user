import assert from 'node:assert/strict';
import { Pool } from 'pg';

// Structural checks support review; they do not prove every functional dependency.
async function main() {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
        const { rows: legacy } = await pool.query<{ table_name: string }>(
            `SELECT table_name FROM information_schema.tables WHERE table_schema='public'
             AND table_name IN ('customers','owners','customer_documents','owner_documents','customer_addresses')`,
        );
        assert.equal(legacy.length, 0, 'Legacy identity tables remain');
        const { rows: derived } = await pool.query(
            `SELECT column_name FROM information_schema.columns WHERE table_schema='public'
             AND table_name='users' AND column_name IN ('country_code','phone_number','kyc_status')`,
        );
        assert.equal(derived.length, 0, 'Stored derived user columns remain');
        const { rows: removedPricing } = await pool.query(
            `SELECT table_name, column_name FROM information_schema.columns
             WHERE table_schema='public' AND (
                (table_name='vehicles' AND column_name IN ('hourly_rate', 'instant_book'))
                OR (table_name='bookings' AND column_name='hourly_rate_snapshot')
             )`,
        );
        assert.equal(
            removedPricing.length,
            0,
            'Hourly pricing or instant book columns remain',
        );
        const { rows: extensions } = await pool.query<{ extname: string }>(
            `SELECT extname FROM pg_extension WHERE extname IN ('btree_gist', 'cube', 'earthdistance')`,
        );
        assert.equal(
            extensions.length,
            3,
            'Required Postgres extensions missing',
        );
        const { rows: roles } = await pool.query<{ count: string }>(
            `SELECT count(*) FROM users u WHERE u.deleted_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id=u.id)`,
        );
        assert.equal(roles[0].count, '0', 'User has no role history');
        const { rows: constraints } = await pool.query<{
            conname: string;
            contype: string;
            convalidated: boolean;
            definition: string;
        }>(
            `SELECT conname, contype, convalidated, pg_get_constraintdef(oid) AS definition FROM pg_constraint
             WHERE connamespace='public'::regnamespace ORDER BY conname`,
        );
        assert.ok(
            constraints.every((row) => row.convalidated),
            'Unvalidated constraint',
        );
        for (const name of [
            'users_language_check',
            'user_roles_user_id_role_pk',
            'bookings_no_overlap',
            'vehicle_availability_blocks_no_overlap',
            'vehicles_manufacturing_year_check',
            'vehicles_daily_rate_check',
            'vehicles_security_deposit_check',
            'bookings_cancellation_fee_bps_check',
            'cities_country_code_check',
            'platform_settings_cancellation_fee_bps_check',
            'platform_settings_singleton_check',
            'platform_settings_kyc_retention_years_check',
            'platform_settings_owner_approval_deadline_check',
            'platform_settings_private_doc_types_check',
            'platform_settings_commercial_doc_types_check',
            'vehicles_seating_capacity_check',
            'vehicles_latitude_check',
            'vehicles_longitude_check',
            'vehicles_location_check',
            'cities_latitude_check',
            'cities_longitude_check',
            'vehicle_availability_blocks_time_check',
            'bookings_time_check',
            'favorites_user_id_vehicle_id_pk',
            'vehicle_reviews_rating_check',
            'vehicle_reviews_hidden_pair_check',
            'disputes_status_check',
            'payouts_amount_nonnegative_check',
            'payout_items_amount_nonnegative_check',
        ]) {
            assert.ok(
                constraints.some((row) => row.conname === name),
                `Missing constraint: ${name}`,
            );
        }
        const { rows: indexes } = await pool.query<{
            indexname: string;
            indexdef: string;
        }>(
            `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY indexname`,
        );
        for (const name of [
            'users_phone_e164_idx',
            'users_email_idx',
            'user_documents_user_id_document_type_idx',
            'user_addresses_user_id_is_default_idx',
            'vehicle_images_vehicle_id_is_primary_idx',
            'vehicles_registration_number_normalized_idx',
            'payments_provider_payment_id_idx',
            'payments_idempotency_key_idx',
            'cities_slug_idx',
            'cities_name_state_country_idx',
            'master_features_name_idx',
            'vehicle_images_vehicle_id_sort_order_idx',
            'vehicle_extras_features_vehicle_id_extra_feature_id_idx',
            'booking_extras_booking_id_extra_feature_id_idx',
            'vehicle_reviews_booking_id_idx',
        ]) {
            assert.ok(
                indexes.some(
                    (row) =>
                        row.indexname === name &&
                        row.indexdef.startsWith('CREATE UNIQUE INDEX'),
                ),
                `Missing unique index: ${name}`,
            );
        }
        for (const [name, fragments] of [
            [
                'user_documents_user_id_document_type_idx',
                [
                    '(user_id, document_type)',
                    'WHERE',
                    "'pending'",
                    "'under_review'",
                    "'verified'",
                ],
            ],
            [
                'user_addresses_user_id_is_default_idx',
                ['(user_id)', 'WHERE is_default'],
            ],
            [
                'vehicle_images_vehicle_id_is_primary_idx',
                ['(vehicle_id)', 'WHERE is_primary'],
            ],
            ['users_email_idx', ['lower(']],
            [
                'cities_name_state_country_idx',
                ['lower(', ', state', 'country_code'],
            ],
            ['master_features_name_idx', ['lower(']],
            [
                'payments_provider_payment_id_idx',
                ['(provider, provider_payment_id)'],
            ],
            [
                'bookings_vehicle_id_start_time_end_time_idx',
                [
                    '(vehicle_id, start_time, end_time)',
                    'WHERE',
                    "'pending_payment'",
                    "'pending_owner_approval'",
                    "'confirmed'",
                    "'active'",
                ],
            ],
            ['vehicle_reviews_booking_id_idx', ['(booking_id)']],
        ] as const) {
            const definition = indexes.find(
                (row) => row.indexname === name,
            )?.indexdef;
            assert.ok(
                definition &&
                    fragments.every((fragment) =>
                        definition.includes(fragment),
                    ),
                `Invalid index definition: ${name}`,
            );
        }
        for (const name of [
            'bookings_no_overlap',
            'vehicle_availability_blocks_no_overlap',
        ]) {
            const constraint = constraints.find((row) => row.conname === name);
            assert.ok(
                constraint?.contype === 'x' &&
                    constraint.definition.includes('vehicle_id WITH =') &&
                    constraint.definition.includes('WITH &&'),
                `Invalid exclusion: ${name}`,
            );
        }
        const favoritesKey = constraints.find(
            (row) => row.conname === 'favorites_user_id_vehicle_id_pk',
        );
        assert.ok(
            favoritesKey?.contype === 'p' &&
                favoritesKey.definition.includes('user_id') &&
                favoritesKey.definition.includes('vehicle_id'),
            'favorites is not unique on (user_id, vehicle_id)',
        );
        const { rows: foreignKeys } = await pool.query<{
            source: string;
            target: string;
            definition: string;
        }>(
            `SELECT conrelid::regclass::text AS source, confrelid::regclass::text AS target, pg_get_constraintdef(oid) AS definition
             FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace ORDER BY conrelid::regclass::text, conname`,
        );
        for (const [source, column, target, targetColumn] of [
            ['vehicles', 'owner_id', 'owner_profiles', 'user_id'],
            ['vehicles', 'city_id', 'cities', 'id'],
            ['bookings', 'customer_id', 'users', 'id'],
            ['payouts', 'owner_id', 'owner_profiles', 'user_id'],
            ['user_documents', 'user_id', 'users', 'id'],
            ['user_addresses', 'user_id', 'users', 'id'],
            ['user_roles', 'user_id', 'users', 'id'],
            ['owner_profiles', 'user_id', 'users', 'id'],
            ['booking_extras', 'extra_feature_id', 'master_features', 'id'],
            ['favorites', 'user_id', 'users', 'id'],
            ['favorites', 'vehicle_id', 'vehicles', 'id'],
            ['vehicle_reviews', 'hidden_by', 'users', 'id'],
        ]) {
            assert.ok(
                foreignKeys.some(
                    (row) =>
                        row.source === source &&
                        row.target === target &&
                        row.definition.includes(
                            `FOREIGN KEY (${column}) REFERENCES ${target}(${targetColumn})`,
                        ),
                ),
                `Missing normalized FK: ${source} -> ${target}`,
            );
        }
        const { rows: orphanChecks } = await pool.query<{
            conname: string;
            query: string;
        }>(
            `SELECT c.conname, format(
                'SELECT count(*) AS count FROM %s s WHERE %s AND NOT EXISTS (SELECT 1 FROM %s t WHERE %s)',
                c.conrelid::regclass,
                string_agg(format('s.%I IS NOT NULL', sa.attname), ' AND ' ORDER BY k.ordinality),
                c.confrelid::regclass,
                string_agg(format('s.%I = t.%I', sa.attname, ta.attname), ' AND ' ORDER BY k.ordinality)
             ) AS query
             FROM pg_constraint c
             CROSS JOIN LATERAL unnest(c.conkey, c.confkey) WITH ORDINALITY AS k(source_key, target_key, ordinality)
             JOIN pg_attribute sa ON sa.attrelid=c.conrelid AND sa.attnum=k.source_key
             JOIN pg_attribute ta ON ta.attrelid=c.confrelid AND ta.attnum=k.target_key
             WHERE c.contype='f' AND c.connamespace='public'::regnamespace
             GROUP BY c.oid, c.conname, c.conrelid, c.confrelid`,
        );
        const { rows: reviewTriggers } = await pool.query<{ tgname: string }>(
            `SELECT tgname FROM pg_trigger WHERE tgname = 'vehicle_reviews_booking_eligibility_trg' AND NOT tgisinternal`,
        );
        assert.equal(
            reviewTriggers.length,
            1,
            'vehicle_reviews eligibility trigger is missing',
        );
        for (const check of orphanChecks) {
            const { rows } = await pool.query<{ count: string }>(check.query);
            assert.equal(
                rows[0].count,
                '0',
                `Orphaned foreign key: ${check.conname}`,
            );
        }
        process.stdout.write(
            JSON.stringify(
                {
                    checks: 'PASS',
                    legacyTables: legacy.length,
                    derivedUserColumns: derived.length,
                    usersWithoutRoleHistory: Number(roles[0].count),
                    orphanedForeignKeys: 0,
                    foreignKeysChecked: orphanChecks.length,
                    constraints,
                    indexes,
                    foreignKeys,
                },
                null,
                2,
            ) + '\n',
        );
    } finally {
        await pool.end();
    }
}
void main().catch((error: unknown) => {
    process.stderr.write(
        `${error instanceof Error ? error.message : 'Schema checks failed'}\n`,
    );
    process.exitCode = 1;
});
