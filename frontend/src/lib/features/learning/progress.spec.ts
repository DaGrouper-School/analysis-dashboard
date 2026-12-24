import { describe, expect, it } from 'vitest';
import type { LearningModule } from '#lib/domain/types.ts';
import { currentModuleId, progressText } from './progress';

const module = (id: string, ...done: boolean[]): LearningModule => ({
	id,
	title: id,
	summary: '',
	lessons: done.map((d, i) => ({
		id: `${id}_${i}`,
		title: '',
		minutes: 3,
		completedAt: d ? '2026-10-01T12:00:00.000Z' : null
	}))
});

describe('progress text', () => {
	it('counts what is done for a signed-in person, and only the lessons for a visitor', () => {
		expect(progressText({ lessons: 9, completed: 3 })).toBe('3 of 9 lessons done');
		expect(progressText({ lessons: 1, completed: 0 })).toBe('0 of 1 lesson done');
		expect(progressText({ lessons: 9, completed: null })).toBe('9 lessons');
	});
});

describe('the module to open first', () => {
	it('is the first with a lesson left', () => {
		expect(currentModuleId([module('a', true), module('b', true, false)])).toBe('b');
	});

	it('is the first module when all are done, and none when there are none', () => {
		expect(currentModuleId([module('a', true), module('b', true)])).toBe('a');
		expect(currentModuleId([])).toBeUndefined();
	});
});
