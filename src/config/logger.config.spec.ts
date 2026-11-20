import { Writable } from 'node:stream';
import pino, { LoggerOptions } from 'pino';
import { ConfigService } from '@nestjs/config';
import { loggerConfig } from './logger.config';

describe('HAP-007/HAP-008 sensitive logs', () => {
    it('omits request bodies, URLs and credentials from emitted log lines', () => {
        const lines: string[] = [];
        const stream = new Writable({
            write(chunk: Buffer, _encoding, done) {
                lines.push(chunk.toString());
                done();
            },
        });
        const options = loggerConfig(
            new ConfigService({ NODE_ENV: 'production', LOG_LEVEL: 'info' }),
        ).pinoHttp as LoggerOptions;
        const logger = pino(options, stream);
        logger.info(
            {
                req: {
                    method: 'POST',
                    url: '/?code=543210&phone=+919876543210',
                    body: { code: '543210' },
                    headers: { authorization: 'Bearer private-token' },
                },
                code: '543210',
                phoneE164: '+919876543210',
                sessionId: 'private-session',
                accessToken: 'private-token',
                razorpayKeySecret: 'phase5-key-secret',
                razorpayWebhookSecret: 'phase5-webhook-secret',
                err: new Error('private-db-url'),
            },
            'Request failed',
        );
        expect(lines).toHaveLength(1);
        expect(lines.join('')).not.toMatch(
            /543210|919876543210|private-token|private-session|private-db-url|phase5-key-secret|phase5-webhook-secret/,
        );
        expect(lines[0]).toContain('POST');
    });
});
