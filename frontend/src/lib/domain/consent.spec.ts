import { describe, expect, it } from 'vitest';
import { validatePaperConsent } from './consent';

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
