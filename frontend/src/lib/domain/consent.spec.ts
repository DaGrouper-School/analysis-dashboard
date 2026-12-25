import { describe, expect, it } from 'vitest';
import { localDay, sheetCounts, validatePaperConsent } from './consent';

describe('a paper consent record', () => {
	const today = '2026-12-22';
	const sheet = { give: true, guardianName: 'Almaz A.', signedOn: '2026-12-20' };

	it('names the version printed on the sheet where the consent text has versions', () => {
		const check = (version?: number) =>
			validatePaperConsent({ ...sheet, version }, today, { versioned: true });
		expect(check(1)).toEqual({});
		for (const version of [undefined, 0, -1, 1.5, NaN]) {
			expect(check(version)).toEqual({ version: expect.stringContaining('bottom of the sheet') });
		}
	});

	it('needs no version where the consent text has none', () => {
		expect(validatePaperConsent(sheet, today)).toEqual({});
	});
});

describe('whether a paper sheet counts', () => {
	const at = new Date(2026, 11, 10, 9);
	const day = (n: number) => localDay(new Date(2026, 11, n));
	const byLink = (status: 'given' | 'withdrawn') =>
		({ status, method: 'link', signedOn: null, decidedAt: at.toISOString() }) as const;

	it('counts when it was signed after the guardian answered by link, not before', () => {
		for (const status of ['given', 'withdrawn'] as const) {
			expect(sheetCounts(day(11), byLink(status))).toBe(true);
			expect(sheetCounts(day(5), byLink(status))).toBe(false);
		}
	});

	it('leaves a withdrawal made on the day it was signed', () => {
		expect(sheetCounts(day(10), byLink('withdrawn'))).toBe(false);
		expect(sheetCounts(day(10), byLink('given'))).toBe(true);
	});

	it('counts over an older sheet or one of the same day, and over no decision', () => {
		const onPaper = {
			status: 'given',
			method: 'paper',
			signedOn: day(8),
			decidedAt: at.toISOString()
		} as const;
		expect([7, 8, 9].map((n) => sheetCounts(day(n), onPaper))).toEqual([false, true, true]);
		expect(sheetCounts(day(1), { ...byLink('given'), status: 'pending', decidedAt: null })).toBe(
			true
		);
	});
});
