import { error } from '@sveltejs/kit';
import { services, ServiceError } from '#lib/services/index.ts';
import type { PageLoad } from './$types';

/** One theme of Learn (LP-01): its modules and lessons, in order. */
export const load: PageLoad = async ({ params, parent }) => {
	try {
		const [{ user }, content, theme] = await Promise.all([
			parent(),
			services.publicSite.content(),
			services.learning.theme(params.theme)
		]);
		return { user, content, theme };
	} catch (e) {
		if (e instanceof ServiceError && e.code === 'not_found') error(404, e.message);
		throw e;
	}
};
