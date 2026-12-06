import { z } from "zod";

export const blockKinds = ["body", "mind", "care"] as const;
export const blockKindSchema = z
	.enum(blockKinds)
	.meta({ id: "BlockKind", description: "Colour family: body (teal), mind (lilac), care (amber)" });
export type BlockKind = z.infer<typeof blockKindSchema>;

/** Fields the owner edits; shared by the form and the API. */
export const blockTypeInputSchema = z
	.object({
		name: z.string().trim().min(1, "Give it a name").max(40, "40 characters at most"),
		kind: blockKindSchema,
		defaultDurationMin: z
			.number()
			.int()
			.min(15, "At least 15 minutes")
			.max(720, "12 hours at most")
			.multipleOf(15, "Use steps of 15 minutes"),
		notify: z.boolean(),
		notifyLeadMin: z.number().int().min(0).max(120, "2 hours at most"),
		/** Prefills the kcal earned when a block is marked done; null (or absent) earns nothing. */
		kcalPerHour: z.number().int().min(1, "At least 1").max(3000, "3000 at most").nullable().optional(),
		/** A meal: "Plan week" keeps blocks of eating types out of planned fasts. */
		eating: z.boolean().optional(),
	})
	.meta({ id: "BlockTypeInput" });
export type BlockTypeInput = z.infer<typeof blockTypeInputSchema>;

export const blockTypePatchSchema = blockTypeInputSchema.partial().meta({ id: "BlockTypePatch" });
export type BlockTypePatch = z.infer<typeof blockTypePatchSchema>;

export const blockTypeSchema = blockTypeInputSchema
	.extend({ eating: z.boolean(), id: z.string(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() })
	.meta({ id: "BlockType" });
export type BlockType = z.infer<typeof blockTypeSchema>;
