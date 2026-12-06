import type { Auth } from "@mylife/auth/server";
import type { Db } from "@mylife/db";
import type { Pusher } from "@/modules/push/pusher";
import type { Mailer } from "@/modules/rewards/mailer";

export type Config = {
	icsAllowHttp: boolean;
	/** Origin the app is served from, for links such as the feed URL. */
	publicUrl: string;
};
/** `pusher` is absent when VAPID keys aren't set: push is off. `mailer` is absent without a Resend key: email is off. */
export type Deps = { db: Db; auth: Auth; config: Config; pusher?: Pusher; mailer?: Mailer };
export type SessionUser = Auth["$Infer"]["Session"]["user"];
/** `mcpUser`: set only by in-process calls from the MCP server (`app.request(…, …, { mcpUser })`); HTTP can't set it. */
export type AppEnv = {
	Bindings: { mcpUser?: SessionUser };
	Variables: Deps & { requestId: string; user: SessionUser };
};
