/*
 * Masks a document identifier for API responses.
 * Digits are always replaced. Values with no digits keep only the last two
 * characters when the value is longer than four, so the full identifier is
 * never returned.
 */
export function maskDocumentNumber(value: string | null): string | null {
    if (value === null) return null;
    const digitsMasked = value.replace(/\d/g, '*');
    if (digitsMasked !== value) return digitsMasked;
    if (value.length <= 4) return '*'.repeat(value.length);
    return `${'*'.repeat(value.length - 2)}${value.slice(-2)}`;
}
