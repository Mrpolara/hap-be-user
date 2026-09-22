// src/database/database-drizzle.types.ts

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from './schema';

export type DrizzleDb = NodePgDatabase<typeof schema>;

export type DrizzleTx = Parameters<Parameters<DrizzleDb['transaction']>[0]>[0];

export type DrizzleDbOrTx = DrizzleDb | DrizzleTx;
