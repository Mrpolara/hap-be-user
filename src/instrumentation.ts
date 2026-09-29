// src/instrumentation.ts

import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { resourceFromAttributes } from '@opentelemetry/resources';

const sdk = new NodeSDK({
    resource: resourceFromAttributes({
        'service.name': process.env.OTEL_SERVICE_NAME ?? 'hap-be',
        'deployment.environment.name': process.env.NODE_ENV ?? 'development',
    }),

    traceExporter: new OTLPTraceExporter({
        url:
            process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ??
            'http://localhost:4318/v1/traces',
    }),

    metricReader: new PrometheusExporter({
        port: 9464,
    }),

    instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();
