// Starts OpenTelemetry. Load before the app: `tsx --import ./src/instrumentation.ts src/main.ts`.
import { register } from "node:module";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor, type SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { RollupSpanProcessor } from "./rollups";

export function startTelemetry() {
	// ESM: patch pg as it loads; leave our own .ts modules alone.
	register("@opentelemetry/instrumentation/hook.mjs", import.meta.url, { data: { include: ["pg"] } });
	process.env.OTEL_SPAN_ATTRIBUTE_COUNT_LIMIT ??= "512";
	process.env.OTEL_ATTRIBUTE_VALUE_LENGTH_LIMIT ??= "2048";
	// The image bakes in its commit SHA as APP_VERSION.
	if (process.env.APP_VERSION)
		process.env.OTEL_RESOURCE_ATTRIBUTES = [
			`service.version=${process.env.APP_VERSION}`,
			process.env.OTEL_RESOURCE_ATTRIBUTES,
		]
			.filter(Boolean)
			.join(",");

	const processors: SpanProcessor[] = [new RollupSpanProcessor()];
	// Export only when a backend is configured; locally the events stay in-process.
	if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) processors.push(new BatchSpanProcessor(new OTLPTraceExporter()));

	const sdk = new NodeSDK({
		spanProcessors: processors,
		instrumentations: [
			// Server spans come from @hono/otel. No http instrumentation: it suppresses tracing for
			// incoming requests it ignores. Outgoing fetch is covered by undici.
			new PgInstrumentation({ enhancedDatabaseReporting: false }),
			new UndiciInstrumentation(),
		],
	});
	sdk.start();
	process.once("SIGTERM", () => {
		sdk.shutdown().finally(() => process.exit(0));
	});
	return sdk;
}
