import { createHash, randomBytes } from "node:crypto";
import { calendarOut, type Db } from "@mylife/db";
import { eq } from "drizzle-orm";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function findOut(db: Db, userId: string) {
	const [row] = await db.select().from(calendarOut).where(eq(calendarOut.userId, userId));
	return row;
}

/** Makes a new secret token (replacing any old one, which then stops working). Returns the plain token once. */
export async function rotateToken(db: Db, userId: string) {
	const token = randomBytes(32).toString("base64url");
	const values = { tokenHash: hashToken(token), createdAt: new Date() };
	const [row] = await db
		.insert(calendarOut)
		.values({ userId, ...values })
		.onConflictDoUpdate({ target: calendarOut.userId, set: values })
		.returning();
	if (!row) throw new Error("upsert returned no row");
	return { token, createdAt: row.createdAt };
}

export async function revoke(db: Db, userId: string) {
	await db.delete(calendarOut).where(eq(calendarOut.userId, userId));
}

export async function ownerOfToken(db: Db, token: string) {
	const [row] = await db
		.select()
		.from(calendarOut)
		.where(eq(calendarOut.tokenHash, hashToken(token)));
	return row?.userId;
}
