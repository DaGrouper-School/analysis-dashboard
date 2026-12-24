import type { MockDbState, StoredLearningTheme } from '#lib/data/mock-db.ts';
import { readDb } from '#lib/data/mock-db.ts';
import type { LearningHome, LearningThemePage, LearningThemeSummary } from '#lib/domain/types.ts';
import { ServiceError, type LearningService } from '../types';

/** When the signed-in person finished each lesson, by lesson id; null for a visitor. */
function completionsOf(state: MockDbState): Map<string, string> | null {
	const userId = state.session?.userId;
	if (!userId) return null;
	return new Map(
		state.lessonCompletions
			.filter((c) => c.userId === userId)
			.map((c) => [c.lessonId, c.completedAt])
	);
}

/** A theme's modules, each with its lessons, in order. */
function modulesOf(state: MockDbState, themeId: string) {
	return state.learningModules
		.filter((m) => m.themeId === themeId)
		.map((module) => ({
			module,
			lessons: state.learningLessons.filter((l) => l.moduleId === module.id)
		}));
}

function summarize(
	state: MockDbState,
	theme: StoredLearningTheme,
	done: Map<string, string> | null
): LearningThemeSummary {
	const lessons = modulesOf(state, theme.id).flatMap((m) => m.lessons);
	return {
		id: theme.id,
		title: theme.title,
		summary: theme.summary,
		icon: theme.icon,
		color: theme.color,
		required: theme.required,
		lessons: lessons.length,
		completed: done && lessons.filter((l) => done.has(l.id)).length
	};
}

/**
 * Where to go on: the first unfinished lesson of the theme they were last in, else of the required
 * themes, else of the rest. Null for a visitor, and once every lesson is done.
 */
function nextLesson(
	state: MockDbState,
	done: Map<string, string> | null
): LearningHome['continue'] {
	if (!done) return null;
	const all = state.learningThemes.flatMap((theme) =>
		modulesOf(state, theme.id).flatMap(({ module, lessons }) =>
			lessons.map((lesson) => ({ theme, module, lesson }))
		)
	);
	const last = all
		.filter((l) => done.has(l.lesson.id))
		// On the same moment, the later lesson in the theme is the last one.
		.reduce<(typeof all)[number] | null>(
			(a, b) => (a && done.get(a.lesson.id)! > done.get(b.lesson.id)! ? a : b),
			null
		);
	const todo = all.filter((l) => !done.has(l.lesson.id));
	const next =
		todo.find((l) => l.theme.id === last?.theme.id) ??
		todo.find((l) => l.theme.required) ??
		todo[0];
	if (!next) return null;
	return {
		theme: summarize(state, next.theme, done),
		moduleTitle: next.module.title,
		lesson: { id: next.lesson.id, title: next.lesson.title, minutes: next.lesson.minutes },
		lastLessonTitle: last?.lesson.title ?? null
	};
}

/** Learn (LP-01): open to visitors; progress belongs to the signed-in person. */
export function createMockLearning({ delay }: { delay: () => Promise<void> }): LearningService {
	return {
		async home() {
			await delay();
			const state = readDb();
			const done = completionsOf(state);
			return {
				themes: state.learningThemes.map((theme) => summarize(state, theme, done)),
				continue: nextLesson(state, done)
			};
		},

		async theme(themeId): Promise<LearningThemePage> {
			await delay();
			const state = readDb();
			const theme = state.learningThemes.find((t) => t.id === themeId);
			if (!theme) throw new ServiceError('not_found', 'Theme not found.');
			const done = completionsOf(state);
			return {
				...summarize(state, theme, done),
				modules: modulesOf(state, theme.id).map(({ module, lessons }) => ({
					id: module.id,
					title: module.title,
					summary: module.summary,
					lessons: lessons.map((l) => ({
						id: l.id,
						title: l.title,
						minutes: l.minutes,
						completedAt: done?.get(l.id) ?? null
					}))
				}))
			};
		}
	};
}
