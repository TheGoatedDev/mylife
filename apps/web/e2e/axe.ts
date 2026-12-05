import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** WCAG 2.2 A/AA axe scan; fails with a readable list of violations. Axe covers only part of WCAG. */
export async function expectNoAxeViolations(page: Page, label: string) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
		.analyze();
	const report = violations.map(
		(v) =>
			`${v.impact} ${v.id}: ${v.help} (${v.nodes
				.map((n) => n.target.join(" "))
				.slice(0, 3)
				.join(", ")})`,
	);
	expect(report, `axe violations on ${label}`).toEqual([]);
}
