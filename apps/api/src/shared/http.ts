import type { Hook } from "@hono/zod-openapi";
import { event } from "@mylife/telemetry";
import type { Context, ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppEnv } from "./types";

type ProblemExtras = { code: string; detail?: string; errors?: { path: string; message: string }[] };

// RFC 9457 problem+json; `instance` is the request id.
export function problem(c: Context<AppEnv>, status: ContentfulStatusCode, title: string, extras: ProblemExtras) {
	event.set({ "app.error.code": extras.code, ...(status < 500 && { "error.type": String(status) }) });
	return c.body(
		JSON.stringify({ type: "about:blank", title, status, instance: c.get("requestId"), ...extras }),
		status,
		{ "Content-Type": "application/problem+json" },
	);
}

export const validationHook: Hook<unknown, AppEnv, string, unknown> = (result, c) => {
	if (!result.success) {
		return problem(c, 422, "Validation failed", {
			code: "validation_failed",
			errors: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
		});
	}
};

/** Throw from a handler to answer with problem+json; onError renders it. */
export class ProblemError extends Error {
	constructor(
		readonly status: ContentfulStatusCode,
		readonly title: string,
		readonly extras: ProblemExtras,
	) {
		super(title);
	}
}

export const onError: ErrorHandler<AppEnv> = (err, c) => {
	if (err instanceof ProblemError) return problem(c, err.status, err.title, err.extras);
	if (err instanceof HTTPException)
		return problem(c, err.status, err.message || "Request failed", { code: "http_error" });
	event.fail(err);
	return problem(c, 500, "Internal server error", { code: "internal_error" });
};
