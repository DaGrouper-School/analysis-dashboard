<script lang="ts">
	import { resolve } from '$app/paths';
	import LinkArrow from '#lib/components/LinkArrow.svelte';
	import ProgressRing from '#lib/components/ProgressRing.svelte';
	import type { LearningThemeSummary } from '#lib/domain/types.ts';
	import RequiredChip from './RequiredChip.svelte';
	import ThemeIcon from './ThemeIcon.svelte';
	import { progressText } from './progress.ts';

	/** One theme on the Learn home; the whole card opens it. */
	let { theme }: { theme: LearningThemeSummary } = $props();
</script>

<a
	href={resolve('/learn/[theme]', { theme: theme.id })}
	class="group card flex h-full flex-col transition hover:border-line-strong"
	style:--accent={theme.color}
>
	<span class="flex items-start justify-between gap-3">
		<ThemeIcon icon={theme.icon} color={theme.color} />
		{#if theme.completed !== null}
			<ProgressRing value={theme.completed} total={theme.lessons} label="lessons done" />
		{/if}
	</span>
	<span class="mt-4 text-lg font-semibold text-ink"><LinkArrow text={theme.title} /></span>
	<span class="mt-1 text-sm text-muted">{theme.summary}</span>
	<span class="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-muted">
		{progressText(theme)}
		{#if theme.required}<RequiredChip />{/if}
	</span>
</a>
