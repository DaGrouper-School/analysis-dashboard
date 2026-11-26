import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpServices } from './index';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('guardian consent over HTTP', () => {
	it('names the consent text version the link showed when deciding', async () => {
		const bodies: unknown[] = [];
		vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
			if (init.body) bodies.push(JSON.parse(init.body as string));
			return new Response(JSON.stringify({ status: 'given', version: 4 }), { status: 200 });
		});
		const services = createHttpServices('/api');
		await services.consent.get('tok');
		await services.consent.decide('tok', true);
		expect(bodies).toEqual([{ give: true, version: 4 }]);
	});

	it('asks for the version first when the link was not read', async () => {
		const calls: string[] = [];
		vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
			calls.push(`${init.method} ${init.body ?? ''}`);
			return new Response(JSON.stringify({ status: 'given', version: 2 }), { status: 200 });
		});
		await createHttpServices('/api').consent.decide('tok', false);
		expect(calls).toEqual(['GET ', 'POST {"give":false,"version":2}']);
	});
});
