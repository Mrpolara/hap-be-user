import { ConfigService } from '@nestjs/config';
import { UnauthorizedError } from '@/common/exceptions/domain.exception';
import type { ConfigType } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import type twilio from 'twilio';
import crypto from 'node:crypto';
import { validateSync } from 'class-validator';
import { VerifyOtpDto } from '@/modules/auth/dto/request/verify-otp.request.dto';
import { TwilioService } from './twilio.service';
import { twilioConfig } from './twilio.config';

describe('HAP-002 static OTP', () => {
    const calls = jest.fn();
    const warn = jest.fn();
    const client = {
        verify: { v2: { services: calls } },
    } as unknown as ReturnType<typeof twilio>;
    const config = { verifyServiceSid: 'test' } as ConfigType<
        typeof twilioConfig
    >;
    const service = new TwilioService(
        client,
        config,
        new ConfigService({ STATIC_OTP_ENABLED: true }),
        { warn } as unknown as PinoLogger,
    );
    beforeEach(() => jest.clearAllMocks());
    afterEach(() => jest.restoreAllMocks());

    it.each([
        ['+919876543210', '543210'],
        ['+14155552671', '552671'],
        ['+447700900123', '900123'],
        ['+14155000123', '000123'],
    ])('derives last six digits for %s', async (phone, code) => {
        await expect(service.verifyCode(phone, code)).resolves.toEqual({
            sid: '',
            status: 'approved',
        });
        expect(calls).not.toHaveBeenCalled();
    });
    it.each(['123456', '54321', '5432100', 'abcxyz', '５４３２１０'])(
        'rejects wrong code or length %s',
        async (code) => {
            await expect(
                service.verifyCode('+919876543210', code),
            ).rejects.toBeInstanceOf(UnauthorizedError);
        },
    );
    it('calls timingSafeEqual with equal-length buffers and rejects length mismatch first', async () => {
        const compare = jest.spyOn(crypto, 'timingSafeEqual');
        await service.verifyCode('+919876543210', '543210');
        expect(compare).toHaveBeenCalledWith(
            Buffer.from('543210'),
            Buffer.from('543210'),
        );
        compare.mockClear();
        await expect(
            service.verifyCode('+919876543210', '1'),
        ).rejects.toThrow();
        expect(compare).not.toHaveBeenCalled();
    });
    it('rejects non-digit DTO input', () => {
        const dto = Object.assign(new VerifyOtpDto(), {
            countryCode: '+91',
            phoneNumber: '9876543210',
            code: 'abc123',
        });
        expect(validateSync(dto).map((error) => error.property)).toContain(
            'code',
        );
    });
    it('sends no SMS and logs only one safe boot warning', async () => {
        service.onModuleInit();
        await service.sendVerification('+919876543210', 'sms');
        await service.verifyCode('+919876543210', '543210');
        expect(calls).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(
            'Static OTP mode is ON. Never use in production.',
        );
        expect(JSON.stringify(warn.mock.calls)).not.toMatch(
            /543210|919876543210/,
        );
    });
    it('uses Twilio approval when static mode is off', async () => {
        const verify = jest
            .fn()
            .mockResolvedValue({ sid: 'test', status: 'pending' });
        calls.mockReturnValue({ verificationChecks: { create: verify } });
        const normal = new TwilioService(
            client,
            config,
            new ConfigService({ STATIC_OTP_ENABLED: false }),
            { warn } as unknown as PinoLogger,
        );
        expect(
            (await normal.verifyCode('+919876543210', '543210')).status,
        ).toBe('pending');
        expect(verify).toHaveBeenCalledTimes(1);
    });
});
