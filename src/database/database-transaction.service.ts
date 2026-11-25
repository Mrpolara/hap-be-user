import { Inject, Injectable } from '@nestjs/common';

import { DRIZZLE_DB } from './database.constants';
import type { DrizzleDb, DrizzleDbOrTx } from './database-drizzle.types';

/*
 * Service-owned transaction boundary.
 * Multi-step writes call this so the repository methods only run SQL on the
 * handle they are given. The callback sees a transaction, not an HTTP concern.
 */
@Injectable()
export class DatabaseTransaction {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    transaction<T>(fn: (tx: DrizzleDbOrTx) => Promise<T>): Promise<T> {
        return this.db.transaction(fn);
    }
}
