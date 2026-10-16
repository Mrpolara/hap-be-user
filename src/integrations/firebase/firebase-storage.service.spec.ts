import { ConfigService } from '@nestjs/config';
import {
    BadRequestException,
    NotFoundException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { FirebaseStorageService } from './firebase-storage.service';

const actor = 'c521e908-4f7d-4c9b-b1a4-73a4551a5ec4';
const key = `uat/users/${actor}/documents/4f67a2dc-44e7-452c-a52d-45584db689b3`;
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
describe('Firebase private storage', () => {
    const file = {
        getSignedUrl: jest.fn(),
        getMetadata: jest.fn(),
        download: jest.fn(),
    };
    const bucket = { file: jest.fn(() => file) };
    const service = new FirebaseStorageService(
        bucket as never,
        new ConfigService({ NODE_ENV: 'test' }),
    );
    beforeEach(() => {
        jest.clearAllMocks();
        file.getSignedUrl.mockResolvedValue(['https://storage.example/signed']);
        file.getMetadata.mockResolvedValue([
            { size: 4, contentType: 'image/jpeg', generation: '42' },
        ]);
        file.download.mockResolvedValue([jpeg]);
    });
    it('issues uat upload with create-only signed header and five-minute expiry', async () => {
        const now = Date.now();
        const result = await service.issueUpload(
            actor,
            'document',
            'image/jpeg',
        );
        expect(result.storageKey).toMatch(
            new RegExp(`^uat/users/${actor}/documents/[0-9a-f-]{36}$`),
        );
        expect(result.maxBytes).toBe(10 * 1024 * 1024);
        expect(result.headers['x-goog-if-generation-match']).toBe('0');
        expect(new Date(result.expiresAt).getTime()).toBeGreaterThanOrEqual(
            now + 300_000,
        );
        expect(file.getSignedUrl).toHaveBeenCalledWith(
            expect.objectContaining({
                action: 'write',
                version: 'v4',
                contentType: 'image/jpeg',
                extensionHeaders: {
                    'x-goog-if-generation-match': '0',
                    'x-goog-content-length-range': '1,10485760',
                },
            }),
        );
    });
    it('keeps production keys out of uat and caps profile uploads at five MiB', async () => {
        const production = new FirebaseStorageService(
            bucket as never,
            new ConfigService({ NODE_ENV: 'production' }),
        );
        const result = await production.issueUpload(
            actor,
            'profile',
            'image/png',
        );
        expect(result.storageKey.startsWith(`users/${actor}/profile/`)).toBe(
            true,
        );
        expect(result.maxBytes).toBe(5 * 1024 * 1024);
    });
    it.each(['text/html', 'image/svg+xml', 'application/octet-stream'])(
        'rejects disallowed %s before issuing access',
        async (type) => {
            await expect(
                service.issueUpload(actor, 'document', type),
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(bucket.file).not.toHaveBeenCalled();
        },
    );
    it('rejects PDF profile upload', async () => {
        await expect(
            service.issueUpload(actor, 'profile', 'application/pdf'),
        ).rejects.toBeInstanceOf(BadRequestException);
    });
    it.each([
        key.replace(actor, 'other-user'),
        `${key}/../secret`,
        `https://example.com/${key}`,
        key.replace('uat/', ''),
        key.replace('documents', 'profile'),
    ])(
        'rejects unowned or malformed key before SDK access',
        async (invalid) => {
            await expect(
                service.validateObject(actor, invalid, 'document'),
            ).rejects.toBeInstanceOf(NotFoundException);
            await expect(
                service.signedRead(actor, invalid, 'document'),
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(bucket.file).not.toHaveBeenCalled();
        },
    );
    it.each([
        ['image/jpeg', jpeg],
        [
            'image/png',
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        ],
        ['application/pdf', Buffer.from('%PDF-1.7')],
    ])(
        'validates %s bytes against pinned object generation',
        async (contentType, bytes) => {
            file.getMetadata.mockResolvedValue([
                { size: bytes.length, contentType, generation: '42' },
            ]);
            file.download.mockResolvedValue([bytes]);
            await expect(
                service.validateObject(actor, key, 'document'),
            ).resolves.toBe(key);
            expect(bucket.file).toHaveBeenCalledWith(key, { generation: '42' });
            expect(file.download).toHaveBeenCalledWith({ start: 0, end: 11 });
        },
    );
    it.each([0, -1, 10 * 1024 * 1024 + 1, 'invalid'])(
        'rejects invalid actual object size %s',
        async (size) => {
            file.getMetadata.mockResolvedValue([
                { size, contentType: 'image/jpeg' },
            ]);
            await expect(
                service.validateObject(actor, key, 'document'),
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(file.download).not.toHaveBeenCalled();
        },
    );
    it('rejects spoofed content type', async () => {
        file.download.mockResolvedValue([Buffer.from('<script>')]);
        await expect(
            service.validateObject(actor, key, 'document'),
        ).rejects.toBeInstanceOf(BadRequestException);
    });
    it('returns safe missing-object error and hides storage credentials on other failures', async () => {
        file.getMetadata.mockRejectedValueOnce({
            code: 404,
            message: 'secret-url',
        });
        await expect(
            service.validateObject(actor, key, 'document'),
        ).rejects.toThrow('Uploaded file not found');
        file.getMetadata.mockRejectedValueOnce(new Error('secret-url'));
        await expect(
            service.validateObject(actor, key, 'document'),
        ).rejects.toThrow('Storage is unavailable');
        file.getSignedUrl.mockRejectedValue(new Error('secret-key'));
        await expect(
            service.issueUpload(actor, 'document', 'image/jpeg'),
        ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
    it('signs attachment reads for five minutes without permanent download tokens', async () => {
        const now = Date.now();
        await expect(service.signedRead(actor, key, 'document')).resolves.toBe(
            'https://storage.example/signed',
        );
        expect(file.getSignedUrl).toHaveBeenCalledWith(
            expect.objectContaining({
                version: 'v4',
                action: 'read',
                responseDisposition: 'attachment',
            }),
        );
        const [options] = file.getSignedUrl.mock.calls[0] as [
            { expires: number },
        ];
        expect(options.expires - now).toBeGreaterThanOrEqual(300_000);
        expect(options.expires - now).toBeLessThan(301_000);
    });
});
