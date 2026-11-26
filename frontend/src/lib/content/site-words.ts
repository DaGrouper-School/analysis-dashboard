import type { SiteContent } from '#lib/domain/types.ts';

/** The site content the front end keeps: everything but what the backend configures. */
export type SiteWords = Omit<SiteContent, 'stages' | 'regions' | 'sampleData'>;

/**
 * The public site's words (AP-20). Draft copy for the content team to replace; pages read it
 * from here, never from their own markup. The backend keeps only the stages and regions, which
 * platform admins configure; these stay with the front end on either data source.
 */
export const SITE_WORDS: SiteWords = {
	hero: {
		eyebrow: 'Da Grouper School',
		title: 'Communities that measure the world around them',
		body: 'Global Classrooms run a Lab in a Bag: weather, rain, soil and reef measurements taken by students and community scientists, checked, and shared openly with researchers.'
	},
	programme: 'Da Grouper School · Global Classrooms programme',
	hosting: {
		title: 'Host a Global Classroom',
		intro:
			'Tell us about your institution, how ready you are and the place you would study. We review every application before a classroom is set up.',
		submitted: 'Your application is in. Keep this page’s link to check its status.'
	},
	joinClassroom: {
		title: 'Join this classroom',
		body: 'People join a classroom by invitation from its facilitators. Sign in with the email your invitation was sent to.',
		action: 'Sign in to join'
	},
	consentSheet: {
		title: 'Guardian consent for a young contributor',
		intro:
			'{institution} runs {classroom}, a Global Classroom of the Da Grouper School programme. Students take weather, rain, soil and reef measurements and share them openly with researchers. Anyone under 18 needs a parent or guardian’s consent before they send any measurement.',
		sections: [
			{
				heading: 'What your child will do',
				body: 'Take measurements with the classroom’s kit, with a facilitator present, and send them through the DaGrouper app.'
			},
			{
				heading: 'What we keep',
				body: 'The measurements and when they were taken. Your child’s name is never shown with their measurements. A position from their phone is rounded to {decimals} decimal places before it is stored.'
			},
			{
				heading: 'Changing your mind',
				body: 'You can withdraw consent at any time. Tell a facilitator at {institution} or fill in a new sheet. From then on, your child cannot send measurements.'
			}
		],
		choices: {
			give: 'I give consent for my child to take part and send measurements.',
			withdraw: 'I do not give consent, or I withdraw consent I gave before.'
		},
		contributorField: 'Young contributor’s full name',
		fields: [
			'Parent or guardian’s full name',
			'Relationship to the contributor',
			'Phone or email (optional)',
			'Signature',
			'Date'
		],
		officeNote:
			'For the classroom: keep this sheet. The institution head or a facilitator records it in the app under the classroom’s Consent tab.'
	},
	sections: [
		{
			id: 'classrooms',
			label: 'Classrooms',
			description:
				'Every classroom on the map: what it measures, who runs it, and how to host one.',
			href: '/classrooms'
		},
		{ id: 'learn', label: 'Learn', description: 'What the measurements mean.', href: null },
		{
			id: 'cop32',
			label: 'COP32 Addis',
			description: 'The network on its way to COP32 in Addis Ababa.',
			href: null
		},
		{ id: 'give', label: 'Give', description: 'Fund a Lab in a Bag for a classroom.', href: null }
	],
	policies: [
		{ id: 'data-terms', label: 'Data terms', description: 'How the data may be used.', href: null },
		{
			id: 'privacy',
			label: 'Privacy and consent',
			description: 'What we keep about people, and how consent works.',
			href: null
		},
		{
			id: 'safeguarding',
			label: 'Safeguarding',
			description: 'How young contributors are kept safe.',
			href: null
		}
	],
	languages: [
		{ code: 'en', label: 'English', ready: true },
		{ code: 'am', label: 'አማርኛ', ready: false },
		{ code: 'so', label: 'Soomaali', ready: false },
		{ code: 'fr', label: 'Français', ready: false }
	]
};

/** The backend's part of the site content: its stages and regions. */
export type BackendContent = Pick<SiteContent, 'stages' | 'regions'>;

/** The whole site content: these words with the stages and regions the backend sends. */
export function withSiteWords(content: BackendContent, sampleData = false): SiteContent {
	return { ...SITE_WORDS, sampleData, stages: content.stages, regions: content.regions };
}
