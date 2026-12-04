import { describe, expect, it, vi } from 'vitest';

import { addDays, DAY_MS, localDate, localTime, pad2 } from '@kokobrain/mod-core/dates';

describe('dates', () => {
	const date = new Date(2026, 0, 2, 3, 4, 5);

	it('formats local time with zero padding', () => {
		expect(pad2(7)).toBe('07');
		expect(pad2(12)).toBe('12');
		expect(localDate(date)).toBe('2026-01-02');
		expect(localTime(date)).toBe('03:04');
	});

	it('adds a calendar day across a clock change, which is not 24 hours', () => {
		vi.stubEnv('TZ', 'America/New_York');
		try {
			expect(localDate(addDays(new Date(2026, 2, 7, 23, 30), 1))).toBe('2026-03-08');
			expect(localDate(addDays(new Date(2026, 10, 1, 0, 30), 1))).toBe('2026-11-02');
		} finally {
			vi.unstubAllEnvs();
		}
	});

	it('adds calendar days across months without touching the input', () => {
		expect(localDate(addDays(new Date(2026, 10, 30), 1))).toBe('2026-12-01');
		expect(localDate(addDays(new Date(2026, 2, 1), -1))).toBe('2026-02-28');
		expect(localDate(date)).toBe('2026-01-02');
		const input = new Date(2026, 0, 2);
		addDays(input, 5);
		expect(input.getDate()).toBe(2);
	});

	it('defines a day in ms', () => {
		expect(DAY_MS).toBe(86_400_000);
	});
});
