import { createId } from "@paralleldrive/cuid2";
import { boolean, index, integer, pgEnum, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const blockKind = pgEnum("block_kind", ["body", "mind", "care"]);
export const blockSource = pgEnum("block_source", ["manual", "solver"]);

const timestamps = {
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
};

export const blockTypes = pgTable(
	"block_types",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		kind: blockKind("kind").notNull(),
		defaultDurationMin: integer("default_duration_min").notNull(),
		notify: boolean("notify").notNull().default(true),
		notifyLeadMin: integer("notify_lead_min").notNull().default(5),
		/** Prefills the kcal earned when a block of this type is marked done; null earns nothing. */
		kcalPerHour: integer("kcal_per_hour"),
		/** A meal: planned fasts keep blocks of this type out. */
		eating: boolean("eating").notNull().default(false),
		...timestamps,
	},
	(t) => [unique("block_types_user_name").on(t.userId, t.name)],
);

export const blocks = pgTable(
	"blocks",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		blockTypeId: text("block_type_id")
			.notNull()
			.references(() => blockTypes.id, { onDelete: "restrict" }),
		startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
		endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
		pinned: boolean("pinned").notNull().default(true),
		source: blockSource("source").notNull().default("manual"),
		/** The start time a reminder was sent for; a block moved to a new start is reminded again. */
		notifiedStartsAt: timestamp("notified_starts_at", { withTimezone: true }),
		/** Set when the owner marks the block done; `kcal` is what it earned. */
		doneAt: timestamp("done_at", { withTimezone: true }),
		kcal: integer("kcal"),
		...timestamps,
	},
	(t) => [index("blocks_user_starts").on(t.userId, t.startsAt)],
);
