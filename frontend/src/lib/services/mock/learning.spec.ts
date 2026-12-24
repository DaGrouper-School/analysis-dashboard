import { beforeEach, describe, expect, it } from 'vitest';
import { readDb, resetDb, updateDb } from '#lib/data/mock-db.ts';
import { createMockServices } from './index';

const services = createMockServices({ latency: 0 });
const signInAs = (userId: string) =>
	updateDb((state) => {
		state.session = { token: 'test', userId };
	});
const finish = (userId: string, lessonId: string, completedAt: string) =>
	updateDb((state) => {
		state.lessonCompletions.push({ userId, lessonId, completedAt });
	});

beforeEach(() => resetDb());

describe('Learn home', () => {
	it('lets a visitor browse every theme, without progress', async () => {
		await services.auth.signOut();
		const home = await services.learning.home();
		expect(home.themes.filter((t) => t.required).map((t) => t.id)).toEqual([
			'science',
			'measurements'
		]);
		expect(home.themes.every((t) => t.completed === null && t.lessons > 0)).toBe(true);
		expect(home.continue).toBeNull();
	});

	it('starts someone new on the first lesson of a required theme', async () => {
		signInAs('usr_marcus');
		updateDb((state) => {
			state.lessonCompletions = [];
		});
		const next = (await services.learning.home()).continue!;
		expect(next.theme).toMatchObject({ id: 'science', completed: 0 });
		expect(next.lesson.id).toBe('les_water_1');
		expect(next.lastLessonTitle).toBeNull();
	});

	it('goes on in the theme they were last in', async () => {
		signInAs('usr_sarah');
		const next = (await services.learning.home()).continue!;
		expect(next.theme.id).toBe('history');
		expect(next.lesson.id).toBe('les_observers_2');
		expect(next.lastLessonTitle).toBe('Records before instruments');
	});

	it('goes on to a required theme once the last theme is done', async () => {
		signInAs('usr_marcus');
		updateDb((state) => {
			state.lessonCompletions = [];
		});
		finish('usr_marcus', 'les_songs_1', '2026-10-01T12:00:00.000Z');
		finish('usr_marcus', 'les_songs_2', '2026-10-02T12:00:00.000Z');
		expect((await services.learning.home()).continue!.theme.id).toBe('science');
	});

	it('has nothing to go on with once every lesson is done', async () => {
		signInAs('usr_marcus');
		for (const lesson of readDb().learningLessons) {
			finish('usr_marcus', lesson.id, '2026-10-01T12:00:00.000Z');
		}
		const home = await services.learning.home();
		expect(home.continue).toBeNull();
		expect(home.themes.every((t) => t.completed === t.lessons)).toBe(true);
	});
});

describe('a theme', () => {
	it('lists its modules and lessons in order, with what the person finished', async () => {
		signInAs('usr_marcus');
		const theme = await services.learning.theme('measurements');
		expect(theme.modules.map((m) => m.title)).toEqual([
			'Manual rain gauge',
			'Weather station',
			'Lab in a Bag'
		]);
		expect(theme.completed).toBe(2);
		expect(theme.modules[0].lessons.map((l) => l.completedAt !== null)).toEqual([
			true,
			true,
			false,
			false
		]);
	});

	it('does not exist under an unknown id', async () => {
		await expect(services.learning.theme('nope')).rejects.toMatchObject({ code: 'not_found' });
	});
});

describe('the seed', () => {
	it('agrees with the badges: a theme or module badge means its lessons are done, and only then', () => {
		const state = readDb();
		const users = state.users.map((u) => u.id);
		const done = (userId: string, moduleIds: string[]) =>
			state.learningLessons
				.filter((l) => moduleIds.includes(l.moduleId))
				.every((l) =>
					state.lessonCompletions.some((c) => c.userId === userId && c.lessonId === l.id)
				);
		const awards = [
			...state.learningModules.map((m) => ({ badgeId: m.badgeId, modules: [m.id] })),
			...state.learningThemes.map((t) => ({
				badgeId: t.badgeId,
				modules: state.learningModules.filter((m) => m.themeId === t.id).map((m) => m.id)
			}))
		].filter((a) => a.badgeId);
		for (const { badgeId, modules } of awards) {
			const earned = users.filter((id) =>
				state.earnedBadges.some((e) => e.userId === id && e.badgeId === badgeId)
			);
			expect(users.filter((id) => done(id, modules))).toEqual(earned);
		}
	});

	it('records each lesson once per person', () => {
		const keys = readDb().lessonCompletions.map((c) => `${c.userId} ${c.lessonId}`);
		expect(new Set(keys).size).toBe(keys.length);
	});
});
