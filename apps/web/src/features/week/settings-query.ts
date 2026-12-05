import type { Settings } from "@mylife/contracts";
import { queryOptions } from "@tanstack/react-query";
import { getJson } from "@/lib/api";

export const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: () => getJson<Settings>("/v1/settings") });
