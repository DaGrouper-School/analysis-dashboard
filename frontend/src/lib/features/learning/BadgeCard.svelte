<script lang="ts">
	import type { ProfileBadge } from '#lib/domain/types.ts';
	import BadgeMedal from './BadgeMedal.svelte';

	/** One badge on a profile: medal, name, what earns it, and when it was earned. */
	let { badge }: { badge: ProfileBadge } = $props();

	const earned = $derived(badge.earnedAt !== null);
	const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
</script>

<li
	class={['badge flex gap-4 rounded-md border p-4', !earned && 'locked']}
	style:--accent={badge.color}
>
	<BadgeMedal icon={badge.icon} color={badge.color} {earned} />
	<div class="min-w-0">
		<p class={['font-semibold', earned ? 'text-ink' : 'text-muted']}>{badge.name}</p>
		<p class="mt-0.5 text-sm text-muted">{badge.description}</p>
		<p class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
			{#if badge.earnedAt}
				<span>Earned {date.format(new Date(badge.earnedAt))}</span>
			{:else}
				<span>Still to earn</span>
			{/if}
			{#if badge.classroomName}
				<span class="chip">{badge.classroomName}</span>
			{/if}
			{#if badge.requiredByClassroom}
				<span class="chip">Required to contribute</span>
			{/if}
		</p>
	</div>
</li>

<style>
	.badge {
		border-color: color-mix(in oklab, var(--accent) 35%, var(--color-line));
		background: color-mix(in oklab, var(--accent) 6%, var(--color-surface));
	}
	.badge.locked {
		border-style: dashed;
		border-color: var(--color-line);
		background: var(--color-surface);
	}
</style>
