/*
 * Releases held deposits and exits.
 * A completed booking qualifies when the owner accepted the vehicle, or when
 * its snapshotted dispute window has elapsed and no dispute is open.
 * The refund is the deposit only. no_show deposits stay held.
 * This does not expire unpaid bookings.
 * Schedule it outside the API process:
 * npm run jobs:release-deposits
 */
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../src/app.module';
import { PaymentsService } from '../src/modules/payments/payments.service';

async function main(): Promise<void> {
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error'],
    });
    try {
        const released = await app
            .get(PaymentsService)
            .releaseDeposits(new Date());
        process.stdout.write(
            `${JSON.stringify({ released: released.length })}\n`,
        );
    } catch {
        process.stderr.write('Deposit release failed\n');
        process.exitCode = 1;
    } finally {
        await app.close();
    }
}

void main();
