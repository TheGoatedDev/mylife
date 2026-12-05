import { z } from "zod";

// A bad ?week= falls back to the current week rather than erroring the route.
export const weekSearchSchema = z.object({ week: z.iso.date().optional().catch(undefined) });
