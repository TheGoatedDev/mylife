// Writes the OpenAPI spec from the route definitions; no server or database needed.
import { writeFileSync } from "node:fs";
import { createApp, openApiInfo } from "@/app";
import type { Deps } from "@/shared/types";

const out = process.argv[2];
if (!out) throw new Error("usage: export-openapi <out.json>");
const spec = createApp({} as Deps).getOpenAPI31Document(openApiInfo);
writeFileSync(out, `${JSON.stringify(spec, null, 2)}\n`);
console.log(`wrote ${out}`);
