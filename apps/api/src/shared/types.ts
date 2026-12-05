import type { Db } from "@mylife/db";
import type { Auth } from "./auth";

export type Deps = { db: Db; auth: Auth };
export type SessionUser = Auth["$Infer"]["Session"]["user"];
export type AppEnv = { Variables: Deps & { requestId: string; user: SessionUser } };
