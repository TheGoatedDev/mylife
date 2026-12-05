import {
	type Context,
	context,
	createContextKey,
	type Link,
	type Span,
	SpanStatusCode,
	trace,
} from "@opentelemetry/api";
import type { EventFields } from "./fields";

const ROOT = createContextKey("app.root_span");

export const rootSpanOf = (ctx: Context) => ctx.getValue(ROOT) as Span | undefined;

/** Adds fields to the unit of work's root span (the wide event), from any call depth. */
export const event = {
	set(fields: Partial<EventFields>) {
		rootSpanOf(context.active())?.setAttributes(fields);
	},
	/** Marks the event failed (5xx or unhandled error). */
	fail(err: unknown) {
		const span = rootSpanOf(context.active());
		if (!span) return;
		const error = err instanceof Error ? err : new Error(String(err));
		span.recordException(error);
		span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
		span.setAttribute("error.type", error.name);
	},
};

export const withRoot = <T>(span: Span, fn: () => T) => context.with(context.active().setValue(ROOT, span), fn);

const tracer = () => trace.getTracer("mylife");

/** One event for a unit of work that no instrumentation starts (cron, job, webhook). */
export function withEvent<T>(name: string, fields: Partial<EventFields>, fn: () => Promise<T>, links: Link[] = []) {
	return tracer().startActiveSpan(name, { root: true, links }, (span) =>
		withRoot(span, async () => {
			span.setAttributes(fields);
			try {
				return await fn();
			} catch (err) {
				event.fail(err);
				throw err;
			} finally {
				span.end();
			}
		}),
	);
}

/** Trace id of the active span, used as the request id when the client sends none. */
export const currentTraceId = () => trace.getActiveSpan()?.spanContext().traceId;
