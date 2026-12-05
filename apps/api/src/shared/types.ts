import type { Auth } from "@mylife/auth/server";
import type { Db } from "@mylife/db";

export type Deps = { db: Db; auth: Auth };
export type SessionUser = Auth["$Infer"]["Session"]["user"];
export type AppEnv = { Variables: Deps & { requestId: string; user: SessionUser } };
