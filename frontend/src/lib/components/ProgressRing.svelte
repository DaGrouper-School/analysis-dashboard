<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';

	/**
	 * How much of something is done, as a ring that fills in `--accent` (teal without one). The
	 * percentage is in the middle, and a check once all of it is done.
	 */
	let {
		value,
		total,
		label,
		class: className
	}: {
		value: number;
		total: number;
		/** What is counted, for screen readers: "{value} of {total} {label}". */
		label: string;
		class?: string;
	} = $props();

	const share = $derived(total > 0 ? Math.min(value / total, 1) : 0);
	const complete = $derived(total > 0 && value >= total);
</script>

<span
	class={['relative grid size-14 shrink-0 place-items-center', className]}
	role="img"
	aria-label="{value} of {total} {label}"
>
	<svg viewBox="0 0 40 40" class="absolute inset-0 size-full -rotate-90" aria-hidden="true">
		<circle cx="20" cy="20" r="17" fill="none" stroke="var(--color-line-strong)" stroke-width="3" />
		{#if share > 0}
			<circle
				cx="20"
				cy="20"
				r="17"
				fill="none"
				stroke="var(--accent, var(--color-teal))"
				stroke-width="3"
				stroke-linecap="round"
				pathLength="100"
				stroke-dasharray="{share * 100} 100"
			/>
		{/if}
	</svg>
	{#if complete}
		<Icon name="check" class="size-5 text-ink" />
	{:else}
		<span class="text-xs font-semibold text-ink tabular-nums" aria-hidden="true"
			>{Math.floor(share * 100)}%</span
		>
	{/if}
</span>
