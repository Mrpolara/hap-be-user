/*
 * Marks missed pickups as no_show and exits.
 * A confirmed booking whose start has passed and was never checked in
 * changes status. Rental is not refunded. The deposit stays held.
 * This does not expire unpaid bookings and does not call Razorpay.
 * Schedule it outside the API process:
 * npm run jobs:no-show
 */
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../src/app.module';
import { BookingsService } from '../src/modules/bookings/bookings.service';

async function main(): Promise<void> {
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error'],
    });
    try {
        const moved = await app
            .get(BookingsService)
            .transitionNoShows(new Date());
        process.stdout.write(`${JSON.stringify({ noShow: moved.length })}\n`);
    } catch {
        process.stderr.write('No-show transition failed\n');
        process.exitCode = 1;
    } finally {
        await app.close();
    }
}

void main();
