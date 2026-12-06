import { createId } from "@paralleldrive/cuid2";
import { boolean, index, integer, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const fastSource = pgEnum("fast_source", ["manual", "solver"]);

/**
 * A fast. Solver fasts are written with starts/ends equal to the plan and count as done unless the owner edits
 * them; manual fasts have no plan and a null `endsAt` while running.
 */
export const fasts = pgTable(
	"fasts",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
		endsAt: timestamp("ends_at", { withTimezone: true }),
		plannedStartsAt: timestamp("planned_starts_at", { withTimezone: true }),
		plannedEndsAt: timestamp("planned_ends_at", { withTimezone: true }),
		goalMin: integer("goal_min").notNull(),
		source: fastSource("source").notNull(),
		/** Manual and owner-edited fasts; "Plan week" keeps them. */
		pinned: boolean("pinned").notNull().default(true),
		goalNotifiedAt: timestamp("goal_notified_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(t) => [index("fasts_user_starts").on(t.userId, t.startsAt)],
);
