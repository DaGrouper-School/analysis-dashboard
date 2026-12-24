import { services } from '#lib/services/index.ts';
import type { PageLoad } from './$types';

/** The Learn home (LP-01): open to everyone; signed-in people also see their progress. */
export const load: PageLoad = async ({ parent }) => {
	const [{ user }, content, home] = await Promise.all([
		parent(),
		services.publicSite.content(),
		services.learning.home()
	]);
	return { user, content, home };
};
