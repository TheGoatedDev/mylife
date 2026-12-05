import type { BlockKind } from "@mylife/contracts";

/** Kind colours from DESIGN.md: body teal, mind lilac, care amber. */
export const kindStyle: Record<BlockKind, { label: string; fill: string; swatch: string }> = {
	body: { label: "Body", fill: "bg-tide text-tide-ink", swatch: "bg-tide" },
	mind: { label: "Mind", fill: "bg-lilac text-lilac-ink", swatch: "bg-lilac" },
	care: { label: "Care", fill: "bg-amber text-amber-ink", swatch: "bg-amber" },
};

export const formatMinutes = (min: number) => {
	const h = Math.floor(min / 60);
	const m = min % 60;
	return h && m ? `${h} h ${m} m` : h ? `${h} h` : `${m} m`;
};
