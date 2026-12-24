<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import ProgressRing from '#lib/components/ProgressRing.svelte';
	import type { LearningHome } from '#lib/domain/types.ts';
	import { progressText } from './progress.ts';

	/** Where to go on in Learn: the next lesson, its theme's progress and the way there. */
	let { next }: { next: NonNullable<LearningHome['continue']> } = $props();

	const started = $derived(next.lastLessonTitle !== null);
</script>

<section
	class="accent-panel flex flex-wrap items-center gap-x-6 gap-y-4 rounded-md border p-6"
	style:--accent={next.theme.color}
	aria-labelledby="continue-title"
>
	<ProgressRing
		value={next.theme.completed ?? 0}
		total={next.theme.lessons}
		label="lessons done in {next.theme.title}"
	/>
	<div class="min-w-0 flex-1 basis-56">
		<p class="eyebrow">{started ? 'Continue' : 'Start here'}</p>
		<h2 id="continue-title" class="mt-1 text-xl font-semibold">{next.lesson.title}</h2>
		<p class="mt-1 text-sm text-muted">
			{next.theme.title} · {next.moduleTitle} · {next.lesson.minutes}&nbsp;min
		</p>
		<p class="mt-1 text-sm text-muted">
			{progressText(next.theme)}{#if started}. Last lesson: {next.lastLessonTitle}{/if}
		</p>
	</div>
	<a href={resolve('/learn/[theme]', { theme: next.theme.id })} class="btn btn-primary">
		<Icon name="arrow" class="size-4" />
		{started ? 'Continue' : 'Start'}
	</a>
</section>
