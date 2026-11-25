import { ValidationError } from '@/common/exceptions/domain.exception';

/*
 * Integer paise is the only money unit used for quotes, capture, and refunds.
 * numeric(12,2) strings stay exact. Half-paise values are not representable
 * in that column, so this helper rejects them instead of rounding.
 */
const MONEY = /^(\d{1,10})(?:\.(\d{1,2}))?$/;

export function toPaise(value: string): bigint {
    const match = MONEY.exec(value);
    if (!match) throw new ValidationError('Money amount is invalid');
    const fraction = (match[2] ?? '').padEnd(2, '0');
    return BigInt(match[1]) * 100n + BigInt(fraction);
}

export function fromPaise(value: bigint): string {
    if (value < 0n) throw new ValidationError('Money amount is invalid');
    return `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`;
}
