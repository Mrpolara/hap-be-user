/*
 * Public discovery pins use a 0.01 degree grid, about 1.1 km.
 * Stored vehicle coordinates stay numeric(9,6). Owner and admin responses
 * keep that full precision. This rounding matches PostgreSQL
 * round(numeric, 2): half away from zero, so the public value cannot be
 * reversed to the stored point unless the point was already on the grid.
 */
export const PUBLIC_COORDINATE_DECIMAL_PLACES = 2;

/*
 * Returns the coarse public coordinate, or null when the text is not a
 * decimal. The caller treats null as a broken discovery row.
 */
export function coarsePublicCoordinate(value: string): number | null {
    const text = value.trim();
    const negative = text.startsWith('-');
    const unsigned = negative ? text.slice(1) : text;
    const [whole, fraction = ''] = unsigned.split('.');
    if (
        unsigned.split('.').length > 2 ||
        !/^\d+$/.test(whole) ||
        (fraction !== '' && !/^\d+$/.test(fraction))
    ) {
        return null;
    }
    const places = PUBLIC_COORDINATE_DECIMAL_PLACES;
    const digits = (fraction + '0'.repeat(places + 1)).slice(0, places + 1);
    let rounded = BigInt(whole + digits.slice(0, places));
    if (digits[places] >= '5') rounded += 1n;
    const combined = rounded.toString().padStart(places + 1, '0');
    const rendered = `${negative ? '-' : ''}${combined.slice(0, -places)}.${combined.slice(-places)}`;
    const numeric = Number(rendered);
    return Number.isFinite(numeric) ? numeric : null;
}
