import { DocumentIntegrityException } from '@/common/exceptions/domain.exception';

import {
    decryptDocumentNumber,
    encryptDocumentNumber,
    maskStoredDocumentNumber,
} from './document-number-cipher';

const key = 'd'.repeat(64);

describe('document number cipher', () => {
    it('round-trips for the binding id and masks without leaking the number', () => {
        const encrypted = encryptDocumentNumber(
            'RC1234567890',
            'vehicle-1',
            key,
        );
        expect(encrypted.startsWith('v1:')).toBe(true);
        expect(encrypted).not.toContain('RC1234567890');
        expect(decryptDocumentNumber(encrypted, 'vehicle-1', key)).toBe(
            'RC1234567890',
        );
        expect(() =>
            decryptDocumentNumber(encrypted, 'vehicle-2', key),
        ).toThrow(DocumentIntegrityException);
        expect(maskStoredDocumentNumber(encrypted, 'vehicle-1', key)).toBe(
            'RC**********',
        );
        expect(maskStoredDocumentNumber('RC1234567890', 'vehicle-1', key)).toBe(
            'RC**********',
        );
    });
});
