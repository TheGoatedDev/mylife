import { httpInstrumentationMiddleware } from "@hono/otel";
import { trace } from "@opentelemetry/api";
import type { MiddlewareHandler } from "hono";
import { event, withRoot } from "./event";

const header = (v: string | undefined) => (v ? v.slice(0, 200) : undefined);

/** First middleware: one server span per request (the wide event) plus baseline fields. */
export function telemetry(): [serverSpan: MiddlewareHandler, rootEvent: MiddlewareHandler] {
	const root: MiddlewareHandler = async (c, next) => {
		const span = trace.getActiveSpan();
		if (!span) return next();
		return withRoot(span, async () => {
			const fields = {
				"app.request.id": c.get("requestId") as string | undefined,
				"app.slo.class": "standard" as const,
				"app.posthog.session_id": header(c.req.header("x-posthog-session-id")),
				"app.posthog.distinct_id": header(c.req.header("x-posthog-distinct-id")),
				"app.client.version": header(c.req.header("x-client-version")),
				"app.client.platform": header(c.req.header("x-client-platform")),
			};
			event.set(Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)));
			await next();
		});
	};
	return [
		httpInstrumentationMiddleware({
			captureRequestHeaders: ["user-agent", "content-type", "content-length"],
			// Origin and path only: query strings never reach the backend.
			getUrlFull: (c) => {
				const url = new URL(c.req.url);
				// The feed token in /ics/<token>.ics is a credential: never send it to the telemetry backend.
				return `${url.origin}${url.pathname.replace(/^\/ics\/[^/]+/, "/ics/{token}")}`;
			},
		}),
		root,
	];
}
