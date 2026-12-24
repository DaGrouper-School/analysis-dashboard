import type {
	StoredLearningLesson,
	StoredLearningModule,
	StoredLearningTheme,
	StoredLessonCompletion
} from './mock-db';

/**
 * Sample content for Learn (LP-01): themes, their modules and lessons, in display order. It is
 * placeholder text until instructors write the real lessons, and the pages say so.
 */
export const learningThemes: StoredLearningTheme[] = [
	{
		id: 'science',
		title: 'Science',
		summary: 'The water cycle, weather and climate, and how we know what we know.',
		icon: 'flask',
		color: '#2f7ff0',
		required: true,
		badgeId: 'bdg_science'
	},
	{
		id: 'measurements',
		title: 'Measurements',
		summary: 'Take a reading the same way as every other classroom, and know what it means.',
		icon: 'gauge',
		color: '#3cc04b',
		required: true,
		badgeId: 'bdg_measurements'
	},
	{
		id: 'history',
		title: 'History',
		summary: 'How people have watched, recorded and lived with their environment.',
		icon: 'history',
		color: '#a0612a',
		required: false,
		badgeId: null
	},
	{
		id: 'languages',
		title: 'Languages',
		summary: 'The words communities use for rain, soil, sea and seasons.',
		icon: 'languages',
		color: '#7a5af5',
		required: false,
		badgeId: null
	},
	{
		id: 'music',
		title: 'Music',
		summary: 'Songs and sounds that carry knowledge about the land and the sea.',
		icon: 'music',
		color: '#e8457a',
		required: false,
		badgeId: null
	},
	{
		id: 'movement',
		title: 'Movement',
		summary: 'Dance, work and play as ways of knowing a place.',
		icon: 'movement',
		color: '#f6921e',
		required: false,
		badgeId: null
	}
];

/** One module as written below: its lessons are title, minutes and opening text. */
interface ModuleSeed extends Omit<StoredLearningModule, 'id'> {
	key: string;
	lessons: [title: string, minutes: number, text: string][];
}

const MODULES: ModuleSeed[] = [
	{
		key: 'water',
		themeId: 'science',
		title: 'The water cycle',
		summary: 'Where rain comes from and where it goes.',
		badgeId: null,
		lessons: [
			['Water is always moving', 3, 'Water moves between the sea, the air and the land.'],
			['How rain forms', 4, 'Air cools as it rises, and the water in it turns into drops.'],
			['Where rain goes', 3, 'Rain soaks in, runs off or returns to the air.']
		]
	},
	{
		key: 'climate',
		themeId: 'science',
		title: 'Weather and climate',
		summary: 'One rainy day is weather. Thirty years of rain is climate.',
		badgeId: null,
		lessons: [
			['Weather or climate?', 3, 'Weather is today. Climate is the pattern over many years.'],
			['Seasons where you live', 4, 'Each place has its own wet, dry, warm and cool times.']
		]
	},
	{
		key: 'evidence',
		themeId: 'science',
		title: 'How we know',
		summary: 'Asking a question, taking measurements and checking them.',
		badgeId: null,
		lessons: [
			['Ask a question you can measure', 3, 'A good question tells you what to measure.'],
			['Why we repeat a measurement', 3, 'Repeating shows how much a value changes by chance.']
		]
	},
	{
		key: 'rain_gauge',
		themeId: 'measurements',
		title: 'Manual rain gauge',
		summary: 'Place it, read it every day, and check it.',
		badgeId: null,
		lessons: [
			['Where to place the gauge', 4, 'Choose open, level ground away from trees and walls.'],
			['Read it at eye level', 3, 'Read the bottom of the curve in the water, at eye level.'],
			['Same time, every day', 2, 'Read the gauge at the same time each day, then empty it.'],
			['Check your gauge', 3, 'Look for leaks, dirt and tilt before you trust a reading.']
		]
	},
	{
		key: 'weather_station',
		themeId: 'measurements',
		title: 'Weather station',
		summary: 'Where a station stands, and what each reading means.',
		badgeId: 'bdg_station_keeper',
		lessons: [
			['Choose the site', 4, 'A station needs open air around it and safe access.'],
			['Shade and air temperature', 3, 'Air temperature is measured in the shade.'],
			['What each reading means', 4, 'Each sensor on the station answers one question.']
		]
	},
	{
		key: 'lab_in_a_bag',
		themeId: 'measurements',
		title: 'Lab in a Bag',
		summary: 'Look after the kit in the field and spot a fault early.',
		badgeId: 'bdg_lab_in_a_bag',
		lessons: [
			['What is in the bag', 3, 'Know each sensor in the kit and what it measures.'],
			['Power in the field', 3, 'Check the battery before you leave and when you arrive.'],
			['Spot and report a fault', 3, 'A value that never changes can mean a faulty sensor.']
		]
	},
	{
		key: 'observers',
		themeId: 'history',
		title: 'People who watched the weather',
		summary: 'Farmers, sailors and elders kept records long before sensors.',
		badgeId: null,
		lessons: [
			['Records before instruments', 4, 'People remembered seasons through stories and marks.'],
			['Keeping a community record', 3, 'A record kept together lasts longer than one person.']
		]
	},
	{
		key: 'words',
		themeId: 'languages',
		title: 'Words for rain',
		summary: 'One language can have many words for rain.',
		badgeId: null,
		lessons: [
			['Kinds of rain', 3, 'Words can tell light rain from heavy, and early from late.'],
			['Collect words at home', 3, 'Ask someone older which words they use for the seasons.']
		]
	},
	{
		key: 'songs',
		themeId: 'music',
		title: 'Songs that remember',
		summary: 'How a song can hold a season, a route or a warning.',
		badgeId: null,
		lessons: [
			['Listen for the place', 3, 'Listen for the land, the weather and the work in a song.'],
			['Sounds of a season', 3, 'Each season has its own birds, insects, wind and water.']
		]
	},
	{
		key: 'dance',
		themeId: 'movement',
		title: 'Moving with the seasons',
		summary: 'Planting, fishing and harvest in dance and play.',
		badgeId: null,
		lessons: [
			['Work in the dance', 3, 'Many dances repeat the movements of work on land and sea.'],
			['Walk your place', 4, 'Walk slowly and notice slope, shade, wind and water.']
		]
	}
];

export const learningModules: StoredLearningModule[] = MODULES.map(
	({ key, lessons: _lessons, ...module }) => {
		void _lessons;
		return { id: `mod_${key}`, ...module };
	}
);

export const learningLessons: StoredLearningLesson[] = MODULES.flatMap(({ key, lessons }) =>
	lessons.map(([title, minutes, text], i) => ({
		id: `les_${key}_${i + 1}`,
		moduleId: `mod_${key}`,
		title,
		minutes,
		blocks: [{ type: 'text' as const, text }]
	}))
);

/** Lessons done by people who have not finished the theme yet. */
const STARTED: Record<string, Record<string, string>> = {
	usr_sarah: { les_observers_1: '2026-10-12' },
	usr_marcus: { les_rain_gauge_1: '2026-09-11', les_rain_gauge_2: '2026-09-12' }
};

/**
 * Who finished which lesson. A badge earned for a module or a theme means its lessons are done, so
 * those follow from the badges and the two never disagree.
 */
export function seedLessonCompletions(
	earned: { userId: string; badgeId: string; earnedAt: string }[]
): StoredLessonCompletion[] {
	const fromBadges = earned.flatMap(({ userId, badgeId, earnedAt }) => {
		const ownBadge = new Set(
			earned.filter((e) => e.userId === userId && e.badgeId !== badgeId).map((e) => e.badgeId)
		);
		const theme = learningThemes.find((t) => t.badgeId === badgeId);
		const modules = learningModules.filter(
			(m) =>
				m.badgeId === badgeId || (m.themeId === theme?.id && !ownBadge.has(m.badgeId ?? 'none'))
		);
		return learningLessons
			.filter((l) => modules.some((m) => m.id === l.moduleId))
			.map((l) => ({ userId, lessonId: l.id, completedAt: earnedAt }));
	});
	const started = Object.entries(STARTED).flatMap(([userId, lessons]) =>
		Object.entries(lessons).map(([lessonId, day]) => ({
			userId,
			lessonId,
			completedAt: `${day}T12:00:00.000Z`
		}))
	);
	return [...fromBadges, ...started];
}
