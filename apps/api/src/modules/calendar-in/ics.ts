import ICAL from "ical.js";

export type BusyInterval = { uid: string; start: Date; end: Date; allDay: boolean; title?: string };

const MAX_OCCURRENCES = 2000; // per recurring event, guards against unbounded rules

/** All-day dates are stored as UTC midnight so the client can read the calendar date back exactly. */
const toInstant = (t: ICAL.Time) => (t.isDate ? new Date(Date.UTC(t.year, t.month - 1, t.day)) : t.toJSDate());

const isBusy = (c: ICAL.Component) =>
	c.getFirstPropertyValue("status")?.toString().toUpperCase() !== "CANCELLED" &&
	c.getFirstPropertyValue("transp")?.toString().toUpperCase() !== "TRANSPARENT";

/** The event's title; busy-only links (Proton) send "Busy" or nothing, which reads as no title. */
const titleOf = (c: ICAL.Component) => {
	const t = c.getFirstPropertyValue("summary")?.toString().trim();
	return t && t.toLowerCase() !== "busy" ? t : undefined;
};

/**
 * Busy intervals overlapping [from, to) from an iCalendar feed: recurring events expanded
 * (EXDATE and RECURRENCE-ID overrides applied), free and cancelled events skipped.
 * shortcut: TZIDs need a VTIMEZONE in the feed (Proton includes them); bare IANA ids read as floating time.
 */
export function parseBusy(text: string, from: Date, to: Date) {
	const root = new ICAL.Component(ICAL.parse(text) as unknown as ICAL.Component["jCal"]);
	if (root.name !== "vcalendar") throw new Error("not an iCalendar feed");
	for (const tz of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(new ICAL.Timezone(tz));

	const vevents = root.getAllSubcomponents("vevent");
	const masters = new Map<string, ICAL.Event>();
	const exceptions: ICAL.Component[] = [];
	for (const v of vevents) {
		if (v.hasProperty("recurrence-id")) exceptions.push(v);
		else masters.set(String(v.getFirstPropertyValue("uid")), new ICAL.Event(v));
	}
	const orphans: ICAL.Event[] = [];
	for (const ex of exceptions) {
		const master = masters.get(String(ex.getFirstPropertyValue("uid")));
		if (master) master.relateException(ex);
		else orphans.push(new ICAL.Event(ex));
	}

	const intervals: BusyInterval[] = [];
	let recurringExpanded = 0;
	const push = (uid: string, start: ICAL.Time, end: ICAL.Time, c: ICAL.Component) => {
		const s = toInstant(start);
		const e = toInstant(end);
		const title = titleOf(c);
		if (s < to && e > from) intervals.push({ uid, start: s, end: e, allDay: start.isDate, ...(title && { title }) });
	};

	for (const event of [...masters.values(), ...orphans]) {
		if (!isBusy(event.component)) continue;
		if (!event.isRecurring() || event.isRecurrenceException()) {
			push(event.uid, event.startDate, event.endDate, event.component);
			continue;
		}
		const it = event.iterator();
		for (let i = 0, next = it.next(); next && i < MAX_OCCURRENCES; i++, next = it.next()) {
			const occ = event.getOccurrenceDetails(next);
			if (toInstant(occ.startDate) >= to && toInstant(next) >= to) break;
			if (!isBusy(occ.item.component)) continue;
			const before = intervals.length;
			push(event.uid, occ.startDate, occ.endDate, occ.item.component);
			if (intervals.length > before) recurringExpanded++;
		}
	}

	intervals.sort((a, b) => a.start.getTime() - b.start.getTime());
	return { intervals, recurringExpanded };
}
