import type { Context } from "@opentelemetry/api";
import { SpanKind } from "@opentelemetry/api";
import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { rootSpanOf } from "./event";

type Counters = { db: number; dbMs: number; http: number; httpMs: number };

/** Writes app.db.* and app.http_client.* rollups from child client spans onto the root event. */
export class RollupSpanProcessor implements SpanProcessor {
	#roots = new Map<string, Span>();
	#counters = new WeakMap<object, Counters>();

	onStart(span: Span, parent: Context) {
		const root = rootSpanOf(parent) as Span | undefined;
		if (root && root !== span) this.#roots.set(span.spanContext().spanId, root);
	}

	onEnd(span: ReadableSpan) {
		const id = span.spanContext().spanId;
		const root = this.#roots.get(id);
		this.#roots.delete(id);
		if (!root || span.kind !== SpanKind.CLIENT) return;
		const ms = span.duration[0] * 1e3 + span.duration[1] / 1e6;
		const c = this.#counters.get(root) ?? { db: 0, dbMs: 0, http: 0, httpMs: 0 };
		this.#counters.set(root, c);
		// Count statements only; pool connect spans also carry db.system.
		if (span.attributes["db.statement"] || span.attributes["db.query.text"]) {
			c.db += 1;
			c.dbMs += ms;
			root.setAttributes({ "app.db.query_count": c.db, "app.db.duration_ms": Math.round(c.dbMs) });
		} else if (span.attributes["http.request.method"]) {
			c.http += 1;
			c.httpMs += ms;
			root.setAttributes({ "app.http_client.call_count": c.http, "app.http_client.duration_ms": Math.round(c.httpMs) });
		}
	}

	forceFlush() {
		return Promise.resolve();
	}
	shutdown() {
		return Promise.resolve();
	}
}
