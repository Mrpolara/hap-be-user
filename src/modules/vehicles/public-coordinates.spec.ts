import { coarsePublicCoordinate } from './public-coordinates';

describe('coarsePublicCoordinate', () => {
    it.each([
        ['23.022500', 23.02],
        ['23.025', 23.03],
        ['23.026', 23.03],
        ['72.571400', 72.57],
        ['-72.575', -72.58],
        ['-1.005', -1.01],
        ['1.005', 1.01],
        ['99.995', 100],
        ['0.001', 0],
        ['-0.004', -0],
    ])('rounds %s half away from zero to %s', (stored, coarse) => {
        expect(coarsePublicCoordinate(stored)).toBe(coarse);
    });

    it('rejects a non-decimal', () => {
        expect(coarsePublicCoordinate('23.02.1')).toBeNull();
        expect(coarsePublicCoordinate('north')).toBeNull();
    });
});
