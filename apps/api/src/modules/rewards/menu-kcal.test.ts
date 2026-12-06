import { describe, expect, it } from "vitest";
import { kcalIn } from "./menu-kcal";

describe("kcalIn", () => {
	it("reads schema.org calories", () => {
		expect(kcalIn(`<script type="application/ld+json">{"nutrition":{"calories":"1,234 kcal"}}</script>`)).toBe(1234);
		expect(kcalIn(`{"calories": 563}`)).toBe(563);
	});

	it("reads text with the number before or after kcal", () => {
		expect(kcalIn("<p>Big burger</p><span>563</span>&nbsp;<span>kcal</span>")).toBe(563);
		expect(kcalIn("<dt>Energy</dt><dd>kcal: 820</dd>")).toBe(820);
		expect(kcalIn('<li>Margherita 12" · 1,640.5 kcal</li>')).toBe(1641);
	});

	it("ignores scripts and styles and gives null when nothing fits", () => {
		expect(kcalIn("<style>.kcal{}</style><script>var x='99 kcal'</script><p>No numbers</p>")).toBeNull();
		expect(kcalIn("<p>0 kcal</p>")).toBeNull();
	});
});
