import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import { DocumentIntegrityException } from '@/common/exceptions/domain.exception';
import { maskDocumentNumber } from '@/common/security/mask-document-number';

/*
 * AES-256-GCM document numbers shared by user KYC and vehicle documents.
 * bindingId is associated data, so a ciphertext cannot be copied onto another
 * user or vehicle and still decrypt. The stored form is
 * v1:<iv hex>:<auth tag hex>:<ciphertext base64>. Callers mask before responding.
 */
export function encryptDocumentNumber(
    value: string,
    bindingId: string,
    keyHex: string,
): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv(
        'aes-256-gcm',
        Buffer.from(keyHex, 'hex'),
        iv,
    );
    cipher.setAAD(Buffer.from(bindingId));
    const ciphertext = Buffer.concat([
        cipher.update(value, 'utf8'),
        cipher.final(),
    ]);
    return [
        'v1',
        iv.toString('hex'),
        cipher.getAuthTag().toString('hex'),
        ciphertext.toString('base64'),
    ].join(':');
}

/*
 * Authenticates a v1 token. A missing version or a failed tag becomes
 * DocumentIntegrityException. The ciphertext is not included in that error.
 */
export function decryptDocumentNumber(
    value: string,
    bindingId: string,
    keyHex: string,
): string {
    const [version, iv, tag, ciphertext] = value.split(':');
    if (version !== 'v1' || !iv || !tag || !ciphertext)
        throw new DocumentIntegrityException();
    try {
        const decipher = createDecipheriv(
            'aes-256-gcm',
            Buffer.from(keyHex, 'hex'),
            Buffer.from(iv, 'hex'),
        );
        decipher.setAAD(Buffer.from(bindingId));
        decipher.setAuthTag(Buffer.from(tag, 'hex'));
        return Buffer.concat([
            decipher.update(Buffer.from(ciphertext, 'base64')),
            decipher.final(),
        ]).toString('utf8');
    } catch (error) {
        if (error instanceof DocumentIntegrityException) throw error;
        throw new DocumentIntegrityException();
    }
}

/*
 * Masks a vehicle document number for an API response.
 * v1 tokens are decrypted with the vehicle id, then masked.
 * A value that is not v1 is treated as legacy plaintext and masked in place.
 * Neither the plaintext nor the ciphertext is returned.
 */
export function maskStoredDocumentNumber(
    stored: string | null,
    bindingId: string,
    keyHex: string,
): string | null {
    if (stored == null) return null;
    if (!stored.startsWith('v1:')) return maskDocumentNumber(stored);
    return maskDocumentNumber(decryptDocumentNumber(stored, bindingId, keyHex));
}
