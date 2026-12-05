import type { Settings } from "@mylife/contracts";
import { type Db, settings } from "@mylife/db";
import { event } from "@mylife/telemetry";
import { eq } from "drizzle-orm";

const awake = { start: "07:00", end: "23:00" };
export const defaultSettings: Settings = {
	timezone: "Europe/London",
	awakeHours: { mon: awake, tue: awake, wed: awake, thu: awake, fri: awake, sat: awake, sun: awake },
};

export async function getOrCreateSettings(db: Db, userId: string): Promise<Settings> {
	const [row] = await db
		.insert(settings)
		.values({ userId, ...defaultSettings })
		.onConflictDoNothing()
		.returning();
	event.set({ "app.settings.created": Boolean(row) });
	if (row) return { timezone: row.timezone, awakeHours: row.awakeHours };
	const [existing] = await db.select().from(settings).where(eq(settings.userId, userId));
	if (!existing) throw new Error("settings row missing after insert");
	return { timezone: existing.timezone, awakeHours: existing.awakeHours };
}
