import type { RuleParams } from "@mylife/contracts";
import { createId } from "@paralleldrive/cuid2";
import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const rules = pgTable(
	"rules",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		params: jsonb("params").$type<RuleParams>().notNull(),
		/** Block types the rule mentions, so deleting a type can find the rules that use it. */
		blockTypeIds: text("block_type_ids").array().notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index("rules_user").on(t.userId)],
);
