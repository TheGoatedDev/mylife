import { z } from "@hono/zod-openapi";

export const problemSchema = z
	.object({
		type: z.string(),
		title: z.string(),
		status: z.number(),
		code: z.string(),
		detail: z.string().optional(),
		instance: z.string().optional(),
		errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
	})
	.openapi("Problem");

const problem = (description: string) => ({
	description,
	content: { "application/problem+json": { schema: problemSchema } },
});

export const errors = {
	401: problem("Not signed in"),
	404: problem("Not found"),
	409: problem("Conflicts with current state"),
	422: problem("Validation failed"),
} as const;

/** Cursor-paginated list shape (one page today: nextCursor is always null). */
export const listOf = <T extends z.ZodType>(item: T, id: string) =>
	z.object({ data: z.array(item), nextCursor: z.string().nullable() }).openapi(id);

export const idParam = z.object({ id: z.string().openapi({ param: { name: "id", in: "path" } }) });

export const json = <T extends z.ZodType>(schema: T) => ({ content: { "application/json": { schema } } });
export const mergePatch = <T extends z.ZodType>(schema: T) => ({
	required: true,
	content: { "application/merge-patch+json": { schema } },
});
