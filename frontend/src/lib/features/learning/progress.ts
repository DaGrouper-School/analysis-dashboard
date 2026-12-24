import type { LearningModule, LearningThemeSummary } from '#lib/domain/types.ts';

export function lessonCount(count: number): string {
	return `${count} ${count === 1 ? 'lesson' : 'lessons'}`;
}

/** "3 of 9 lessons done", or just how many there are for a visitor. */
export function progressText({
	lessons,
	completed
}: Pick<LearningThemeSummary, 'lessons' | 'completed'>): string {
	return completed === null ? lessonCount(lessons) : `${completed} of ${lessonCount(lessons)} done`;
}

/** The module to open first: the first with a lesson left, else the first. */
export function currentModuleId(modules: LearningModule[]): string | undefined {
	return (modules.find((m) => m.lessons.some((l) => !l.completedAt)) ?? modules[0])?.id;
}
