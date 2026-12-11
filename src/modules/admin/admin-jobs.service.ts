import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import { ConflictError } from '@/common/exceptions/domain.exception';
import { postgresUniqueViolation } from '@/common/persistence/postgres-error';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import { BookingsService } from '@/modules/bookings/bookings.service';
import { PaymentsService } from '@/modules/payments/payments.service';
import { PayoutsService } from '@/modules/payouts/payouts.service';

import {
    AdminJobsRepository,
    type JobRunRow,
} from './admin-jobs.repository';
import {
    ADMIN_JOB_NAMES,
    type AdminJobName,
} from './dto/run-admin-job.request.dto';

export type AdminJobStatusItem = {
    jobName: AdminJobName;
    lastRun: {
        id: string;
        status: string;
        startedAt: Date;
        finishedAt: Date | null;
        resultCount: number | null;
        errorMessage: string | null;
        triggeredBy: string | null;
    } | null;
};

/*
 * Admin ops job status and secured run-now.
 * Double-submit: a second insert while status=running hits the partial unique
 * index and returns the existing running row instead of starting again.
 */
@Injectable()
export class AdminJobsService {
    constructor(
        private readonly jobs: AdminJobsRepository,
        private readonly bookings: BookingsService,
        private readonly payments: PaymentsService,
        private readonly payouts: PayoutsService,
        private readonly database: DatabaseTransaction,
        @InjectPinoLogger(AdminJobsService.name)
        private readonly logger: PinoLogger,
    ) {}

    /*
     * Latest run per known ops job for the admin jobs screen.
     */
    async status(): Promise<AdminJobStatusItem[]> {
        const latest = await this.jobs.latestByJobNames([...ADMIN_JOB_NAMES]);
        const byName = new Map(latest.map((row) => [row.jobName, row]));
        return ADMIN_JOB_NAMES.map((jobName) => {
            const row = byName.get(jobName);
            return {
                jobName,
                lastRun: row
                    ? {
                          id: row.id,
                          status: row.status,
                          startedAt: row.startedAt,
                          finishedAt: row.finishedAt,
                          resultCount: row.resultCount,
                          errorMessage: row.errorMessage,
                          triggeredBy: row.triggeredBy,
                      }
                    : null,
            };
        });
    }

    /*
     * Starts one ops job. If a run is already in flight for that name, returns
     * that row without a second execution (safe under double-submit).
     */
    async runNow(
        actorId: string,
        jobName: AdminJobName,
    ): Promise<{
        id: string;
        jobName: string;
        status: string;
        resultCount: number | null;
        errorMessage: string | null;
        startedAt: Date;
        finishedAt: Date | null;
        reusedExisting: boolean;
    }> {
        const existing = await this.jobs.findRunning(jobName);
        if (existing) {
            return this.toRunView(existing, true);
        }

        let run: JobRunRow;
        try {
            run = await this.database.transaction((tx) =>
                this.jobs.insertRunning(jobName, actorId, tx),
            );
        } catch (error: unknown) {
            if (
                postgresUniqueViolation(error) ===
                'job_runs_one_running_per_job_idx'
            ) {
                const racing = await this.jobs.findRunning(jobName);
                if (racing) return this.toRunView(racing, true);
            }
            throw error;
        }

        try {
            const count = await this.execute(jobName);
            const finished = await this.jobs.finish(
                run.id,
                'succeeded',
                count,
                null,
            );
            this.logger.info({ jobName, count }, 'Admin job succeeded');
            if (!finished) throw new ConflictError('Job run already finished');
            return this.toRunView(finished, false);
        } catch (error: unknown) {
            const message =
                error instanceof Error
                    ? error.message.slice(0, 500)
                    : 'Job failed';
            const finished = await this.jobs.finish(
                run.id,
                'failed',
                null,
                message,
            );
            this.logger.warn({ jobName }, 'Admin job failed');
            if (!finished) throw error;
            return this.toRunView(finished, false);
        }
    }

    private async execute(jobName: AdminJobName): Promise<number> {
        const now = new Date();
        switch (jobName) {
            case 'expire_booking_holds':
                return (await this.bookings.expireDue(now)).length;
            case 'transition_no_shows':
                return (await this.bookings.transitionNoShows(now)).length;
            case 'release_deposits':
                return (await this.payments.releaseDeposits(now)).length;
            case 'create_payouts':
                return (await this.payouts.createEligiblePayouts(now)).length;
            default: {
                const _exhaustive: never = jobName;
                return _exhaustive;
            }
        }
    }

    private toRunView(row: JobRunRow, reusedExisting: boolean) {
        return {
            id: row.id,
            jobName: row.jobName,
            status: row.status,
            resultCount: row.resultCount,
            errorMessage: row.errorMessage,
            startedAt: row.startedAt,
            finishedAt: row.finishedAt,
            reusedExisting,
        };
    }
}
