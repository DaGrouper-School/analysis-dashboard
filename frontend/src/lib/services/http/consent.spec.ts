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

	it('names the new version once the link is read again after the text changed', async () => {
		let version = 1;
		const decided: unknown[] = [];
		vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
			const body = init.body ? JSON.parse(init.body as string) : null;
			if (body && body.version !== version) {
				const refusal = { code: 'consent_text_changed', message: 'Read the new one.', fields: {} };
				return new Response(JSON.stringify(refusal), { status: 409 });
			}
			if (body) decided.push(body);
			return new Response(JSON.stringify({ version, text: { title: `v${version}` } }));
		});
		const { consent } = createHttpServices('/api');
		await consent.get('tok');
		version = 2;
		await expect(consent.decide('tok', true)).rejects.toMatchObject({
			code: 'consent_text_changed'
		});
		expect((await consent.get('tok')).text?.title).toBe('v2');
		await consent.decide('tok', true);
		expect(decided).toEqual([{ give: true, version: 2 }]);
	});
});
