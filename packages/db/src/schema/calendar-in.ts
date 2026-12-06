import { createId } from "@paralleldrive/cuid2";
import { boolean, index, integer, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const feedStatus = pgEnum("feed_status", ["ok", "error"]);

/** A calendar's iCal link (any provider). The URL is a secret: the API never returns it in full. */
export const calendarFeeds = pgTable(
	"calendar_feeds",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		url: text("url").notNull(),
		lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
		lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
		lastStatus: feedStatus("last_status"),
		lastError: text("last_error"),
		eventCount: integer("event_count").notNull().default(0),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(t) => [index("calendar_feeds_user").on(t.userId)],
);

/** Busy time from a feed; a feed's rows are replaced wholesale on each successful fetch. */
export const busyEvents = pgTable(
	"busy_events",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		feedId: text("feed_id")
			.notNull()
			.references(() => calendarFeeds.id, { onDelete: "cascade" }),
		uid: text("uid").notNull(),
		/** The event's SUMMARY when the feed shares it (busy-only links don't). Never logged. */
		title: text("title"),
		startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
		endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
		allDay: boolean("all_day").notNull(),
	},
	(t) => [index("busy_events_user_starts").on(t.userId, t.startsAt)],
);
