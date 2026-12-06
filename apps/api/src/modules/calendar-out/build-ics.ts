import ICAL from "ical.js";

export type FeedBlock = { id: string; name: string; start: Date; end: Date };

const utc = (d: Date) => ICAL.Time.fromJSDate(d, true);

/** An iCalendar feed of the owner's blocks (UTC times, stable UIDs so Proton updates rather than duplicates). */
export function buildIcs(blocks: FeedBlock[], now = new Date()) {
	const cal = new ICAL.Component("vcalendar");
	cal.addPropertyWithValue("version", "2.0");
	cal.addPropertyWithValue("prodid", "-//MyLife//Week plan//EN");
	cal.addPropertyWithValue("calscale", "GREGORIAN");
	cal.addPropertyWithValue("x-wr-calname", "MyLife²");
	for (const b of blocks) {
		const ev = new ICAL.Component("vevent");
		ev.addPropertyWithValue("uid", `${b.id}@mylife`);
		ev.addPropertyWithValue("dtstamp", utc(now));
		ev.addPropertyWithValue("dtstart", utc(b.start));
		ev.addPropertyWithValue("dtend", utc(b.end));
		ev.addPropertyWithValue("summary", b.name);
		ev.addPropertyWithValue("transp", "OPAQUE");
		cal.addSubcomponent(ev);
	}
	return cal.toString();
}
