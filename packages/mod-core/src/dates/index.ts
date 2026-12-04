// Local time throughout: a daily note's path and a note's dates follow the user's calendar, not UTC.

/** One day in ms */
export const DAY_MS = 86_400_000;

/** A number as at least two digits */
export function pad2(n: number): string {
	return String(n).padStart(2, '0');
}

/** `YYYY-MM-DD` */
export function localDate(d: Date): string {
	return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** `HH:mm` */
export function localTime(d: Date): string {
	return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** `d` plus `n` calendar days, in a new Date; safe across daylight saving changes */
export function addDays(d: Date, n: number): Date {
	const next = new Date(d);
	next.setDate(next.getDate() + n);
	return next;
}
