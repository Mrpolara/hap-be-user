// src/config/otel.config.ts

import { registerAs } from '@nestjs/config';

export const otelConfig = registerAs('otel', () => ({
    serviceName: process.env.OTEL_SERVICE_NAME ?? 'hap-be',
    otlpTraceEndpoint:
        process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ??
        'http://localhost:4318/v1/traces',
}));
