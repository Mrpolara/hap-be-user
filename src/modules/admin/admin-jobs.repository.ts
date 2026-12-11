import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { jobRuns } from '@/database/schema';

import type { AdminJobName } from './dto/run-admin-job.request.dto';

export type JobRunRow = typeof jobRuns.$inferSelect;

/*
 * Persistence for admin job run rows.
 * Insert of a second running row for the same job_name hits the partial unique
 * index; the service maps that to returning the existing run.
 */
@Injectable()
export class AdminJobsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async latestByJobNames(
        names: AdminJobName[],
        db: DrizzleDbOrTx = this.db,
    ): Promise<JobRunRow[]> {
        const rows: JobRunRow[] = [];
        for (const name of names) {
            const [row] = await db
                .select()
                .from(jobRuns)
                .where(eq(jobRuns.jobName, name))
                .orderBy(desc(jobRuns.startedAt))
                .limit(1);
            if (row) rows.push(row);
        }
        return rows;
    }

    async findRunning(
        jobName: AdminJobName,
        db: DrizzleDbOrTx = this.db,
    ): Promise<JobRunRow | undefined> {
        const [row] = await db
            .select()
            .from(jobRuns)
            .where(
                and(eq(jobRuns.jobName, jobName), eq(jobRuns.status, 'running')),
            )
            .limit(1);
        return row;
    }

    async insertRunning(
        jobName: AdminJobName,
        triggeredBy: string,
        tx: DrizzleDbOrTx,
    ): Promise<JobRunRow> {
        const [row] = await tx
            .insert(jobRuns)
            .values({
                jobName,
                status: 'running',
                triggeredBy,
                startedAt: new Date(),
            })
            .returning();
        return row;
    }

    async finish(
        id: string,
        status: 'succeeded' | 'failed',
        resultCount: number | null,
        errorMessage: string | null,
        tx: DrizzleDbOrTx = this.db,
    ): Promise<JobRunRow | undefined> {
        const [row] = await tx
            .update(jobRuns)
            .set({
                status,
                finishedAt: new Date(),
                resultCount,
                errorMessage,
            })
            .where(and(eq(jobRuns.id, id), eq(jobRuns.status, 'running')))
            .returning();
        return row;
    }

    async findById(
        id: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<JobRunRow | undefined> {
        const [row] = await db
            .select()
            .from(jobRuns)
            .where(eq(jobRuns.id, id))
            .limit(1);
        return row;
    }
}
