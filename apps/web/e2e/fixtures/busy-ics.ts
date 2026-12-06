// A Proton-like busy feed with dates relative to today, so E2E never goes stale.
const VTIMEZONE = `BEGIN:VTIMEZONE
TZID:Europe/London
BEGIN:DAYLIGHT
TZOFFSETFROM:+0000
TZOFFSETTO:+0100
TZNAME:BST
DTSTART:19700329T010000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0100
TZOFFSETTO:+0000
TZNAME:GMT
DTSTART:19701025T020000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE`;

const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Monday of next week (London calendar date) as a UTC-midnight Date. */
export function nextMonday(now = new Date()) {
	const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now).split("-").map(Number);
	const today = new Date(Date.UTC(y as number, (m as number) - 1, d));
	const dow = (today.getUTCDay() + 6) % 7; // Mon = 0
	return addDays(today, 7 - dow);
}

export function buildBusyIcs(monday = nextMonday()) {
	const day = (n: number) => ymd(addDays(monday, n));
	const event = (lines: string[]) => [
		"BEGIN:VEVENT",
		"DTSTAMP:20260101T000000Z",
		...lines,
		"SUMMARY:Busy",
		"END:VEVENT",
	];
	return [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//MyLife//e2e//EN",
		VTIMEZONE,
		...event([
			"UID:single@e2e",
			`DTSTART;TZID=Europe/London:${day(0)}T150000`,
			`DTEND;TZID=Europe/London:${day(0)}T160000`,
		]),
		...event([
			"UID:standup@e2e",
			`DTSTART;TZID=Europe/London:${day(1)}T093000`,
			`DTEND;TZID=Europe/London:${day(1)}T100000`,
			"RRULE:FREQ=WEEKLY;COUNT=3",
		]),
		...event(["UID:holiday@e2e", `DTSTART;VALUE=DATE:${day(4)}`, `DTEND;VALUE=DATE:${day(5)}`]),
		...event([
			"UID:free@e2e",
			`DTSTART;TZID=Europe/London:${day(2)}T120000`,
			`DTEND;TZID=Europe/London:${day(2)}T130000`,
			"TRANSP:TRANSPARENT",
		]),
		"END:VCALENDAR",
		"",
	].join("\r\n");
}

/** A Google-style feed that shares titles: one meeting on Thursday of next week. */
export function buildTitledIcs(monday = nextMonday()) {
	const thu = ymd(addDays(monday, 3));
	return [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//MyLife//e2e-work//EN",
		VTIMEZONE,
		"BEGIN:VEVENT",
		"DTSTAMP:20260101T000000Z",
		"UID:team-standup@e2e",
		`DTSTART;TZID=Europe/London:${thu}T110000`,
		`DTEND;TZID=Europe/London:${thu}T113000`,
		"SUMMARY:Team standup",
		"END:VEVENT",
		"END:VCALENDAR",
		"",
	].join("\r\n");
}
