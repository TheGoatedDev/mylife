import { createId } from "@paralleldrive/cuid2";
import { boolean, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/** One-off events ("Dentist 14:00"): no block type, ignored by rules and goals, busy time for the planner. */
export const events = pgTable(
	"events",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
		endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
		remind: boolean("remind").notNull().default(true),
		/** The start time a reminder was sent for; an event moved to a new start is reminded again. */
		notifiedStartsAt: timestamp("notified_starts_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(t) => [index("events_user_starts").on(t.userId, t.startsAt)],
);
