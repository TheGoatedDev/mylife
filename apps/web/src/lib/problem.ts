import { type Problem, ResponseError } from "@mylife/api-client";

/** The API's problem+json, if the error came from the API. */
export function problemOf(err: unknown): Problem | undefined {
	return ResponseError.is(err) ? (err.data as Problem) : undefined;
}

/** One line for the owner: the field message, the detail, or the title. */
export function problemMessage(err: unknown, fallback = "Something went wrong. Try again.") {
	const p = problemOf(err);
	return p?.errors?.[0]?.message ?? p?.detail ?? p?.title ?? fallback;
}
