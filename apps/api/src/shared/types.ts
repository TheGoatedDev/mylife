import type { Auth } from "@mylife/auth/server";
import type { Db } from "@mylife/db";
import type { Pusher } from "@/modules/push/pusher";

export type Config = {
	icsAllowHttp: boolean;
	/** Origin the app is served from, for links such as the feed URL. */
	publicUrl: string;
};
/** `pusher` is absent when VAPID keys aren't set: push is off. */
export type Deps = { db: Db; auth: Auth; config: Config; pusher?: Pusher };
export type SessionUser = Auth["$Infer"]["Session"]["user"];
export type AppEnv = { Variables: Deps & { requestId: string; user: SessionUser } };
