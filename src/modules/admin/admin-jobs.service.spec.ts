import { AdminJobsService } from './admin-jobs.service';

describe('AdminJobsService', () => {
    const jobs = {
        latestByJobNames: jest.fn(),
        findRunning: jest.fn(),
        insertRunning: jest.fn(),
        finish: jest.fn(),
    };
    const bookings = {
        expireDue: jest.fn(),
        transitionNoShows: jest.fn(),
    };
    const payments = { releaseDeposits: jest.fn() };
    const payouts = { createEligiblePayouts: jest.fn() };
    const database = {
        transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
            fn({}),
        ),
    };
    const logger = { info: jest.fn(), warn: jest.fn() };
    let service: AdminJobsService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (tx: unknown) => Promise<unknown>) => fn({}),
        );
        service = new AdminJobsService(
            jobs as never,
            bookings as never,
            payments as never,
            payouts as never,
            database as never,
            logger as never,
        );
    });

    it('returns status slots for all four jobs', async () => {
        jobs.latestByJobNames.mockResolvedValue([
            {
                id: 'r1',
                jobName: 'expire_booking_holds',
                status: 'succeeded',
                startedAt: new Date(),
                finishedAt: new Date(),
                resultCount: 2,
                errorMessage: null,
                triggeredBy: 'admin-1',
            },
        ]);
        const status = await service.status();
        expect(status).toHaveLength(4);
        expect(status[0].jobName).toBe('expire_booking_holds');
        expect(status[0].lastRun?.resultCount).toBe(2);
        expect(status[1].lastRun).toBeNull();
    });

    it('reuses an already-running job under double-submit', async () => {
        const running = {
            id: 'r1',
            jobName: 'release_deposits',
            status: 'running',
            startedAt: new Date(),
            finishedAt: null,
            resultCount: null,
            errorMessage: null,
            triggeredBy: 'admin-1',
        };
        jobs.findRunning.mockResolvedValue(running);
        const result = await service.runNow('admin-2', 'release_deposits');
        expect(result.reusedExisting).toBe(true);
        expect(jobs.insertRunning).not.toHaveBeenCalled();
        expect(payments.releaseDeposits).not.toHaveBeenCalled();
    });

    it('runs expire job and marks succeeded', async () => {
        jobs.findRunning.mockResolvedValue(undefined);
        jobs.insertRunning.mockResolvedValue({
            id: 'r2',
            jobName: 'expire_booking_holds',
            status: 'running',
            startedAt: new Date(),
            finishedAt: null,
            resultCount: null,
            errorMessage: null,
            triggeredBy: 'admin-1',
        });
        bookings.expireDue.mockResolvedValue(['a', 'b']);
        jobs.finish.mockResolvedValue({
            id: 'r2',
            jobName: 'expire_booking_holds',
            status: 'succeeded',
            startedAt: new Date(),
            finishedAt: new Date(),
            resultCount: 2,
            errorMessage: null,
            triggeredBy: 'admin-1',
        });
        const result = await service.runNow('admin-1', 'expire_booking_holds');
        expect(bookings.expireDue).toHaveBeenCalled();
        expect(result.status).toBe('succeeded');
        expect(result.resultCount).toBe(2);
        expect(result.reusedExisting).toBe(false);
    });
});
