import type { Auth } from "@mylife/auth/server";
import type { Db } from "@mylife/db";

export type Config = { icsAllowHttp: boolean };
export type Deps = { db: Db; auth: Auth; config: Config };
export type SessionUser = Auth["$Infer"]["Session"]["user"];
export type AppEnv = { Variables: Deps & { requestId: string; user: SessionUser } };
