/*
 * Persisted admin/ops job runs.
 * A partial unique index allows at most one running row per job_name so
 * double-submit run-now cannot start two concurrent executions.
 */
import {
    index,
    integer,
    jsonb,
    pgEnum,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { users } from './users';

export const jobRunStatusEnum = pgEnum('job_run_status', [
    'running',
    'succeeded',
    'failed',
]);

export const jobRuns = pgTable(
    'job_runs',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        jobName: varchar('job_name', { length: 100 }).notNull(),
        status: jobRunStatusEnum('status').notNull().default('running'),
        triggeredBy: uuid('triggered_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        startedAt: timestamp('started_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        finishedAt: timestamp('finished_at', { withTimezone: true }),
        resultCount: integer('result_count'),
        errorMessage: varchar('error_message', { length: 500 }),
        metadata: jsonb('metadata'),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        index('job_runs_job_name_started_at_idx').on(
            table.jobName,
            table.startedAt,
        ),
        uniqueIndex('job_runs_one_running_per_job_idx')
            .on(table.jobName)
            .where(sql`${table.status} = 'running'`),
    ],
);
