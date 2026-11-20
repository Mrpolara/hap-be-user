/*
 * Creates owner payouts and exits.
 * A booking qualifies when it is completed, completed_at plus its dispute
 * window snapshot has elapsed, and no dispute is open. vehicle_accepted_at
 * does not qualify a payout. The amount is the rental share after a dispute
 * adjustment, with no commission deduction.
 * This does not release deposits.
 * Schedule it outside the API process:
 * npm run jobs:create-payouts
 */
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../src/app.module';
import { PayoutsService } from '../src/modules/payouts/payouts.service';

async function main(): Promise<void> {
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error'],
    });
    try {
        const created = await app
            .get(PayoutsService)
            .createEligiblePayouts(new Date());
        process.stdout.write(
            `${JSON.stringify({ created: created.length })}\n`,
        );
    } catch {
        process.stderr.write('Payout creation failed\n');
        process.exitCode = 1;
    } finally {
        await app.close();
    }
}

void main();
