import { describe, expect, it } from 'vitest';
import { SITE_WORDS, withSiteWords } from './site-words.ts';

describe('site words', () => {
	it('takes the stages and regions from the backend and keeps its own words', () => {
		const stages = [{ id: 'pilot', label: 'Pilot', description: 'Measuring.', color: '#00bdff' }];
		const regions = [{ id: 'east_africa', label: 'East Africa' }];
		const content = withSiteWords({ stages, regions });
		expect(content.stages).toBe(stages);
		expect(content.regions).toBe(regions);
		expect(content.hero).toEqual(SITE_WORDS.hero);
		expect(content.sampleData).toBe(false);
	});
});
