<script lang="ts">
	import AccordionCard from '#lib/components/AccordionCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { LearningModule } from '#lib/domain/types.ts';
	import { progressText } from './progress.ts';

	/** One module of a theme: opens to its lessons, in order, with the finished ones checked. */
	let {
		module,
		signedIn,
		open = false
	}: { module: LearningModule; signedIn: boolean; open?: boolean } = $props();

	const progress = $derived(
		progressText({
			lessons: module.lessons.length,
			completed: signedIn ? module.lessons.filter((l) => l.completedAt).length : null
		})
	);
</script>

<AccordionCard
	id={module.id}
	label="{module.title} module"
	sub="{progress} · {module.summary}"
	{open}
>
	{#snippet heading()}{module.title}{/snippet}
	<ol class="mt-4 -mb-3 divide-y divide-line border-t border-line">
		{#each module.lessons as lesson, i (lesson.id)}
			<li class="flex items-center gap-3 py-3">
				<span
					class={[
						'grid size-7 shrink-0 place-items-center rounded-full border text-xs tabular-nums',
						lesson.completedAt ? 'border-lime text-lime' : 'border-line-strong text-muted'
					]}
				>
					{#if lesson.completedAt}<Icon name="check" label="Done" class="size-4" />{:else}{i +
							1}{/if}
				</span>
				<span class="min-w-0 flex-1 text-ink">{lesson.title}</span>
				<span class="shrink-0 text-sm text-muted">{lesson.minutes} min</span>
			</li>
		{/each}
	</ol>
</AccordionCard>
