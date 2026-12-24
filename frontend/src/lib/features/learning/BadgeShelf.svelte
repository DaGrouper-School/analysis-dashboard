<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { BadgeKind, ProfileBadge } from '#lib/domain/types.ts';
	import BadgeCard from './BadgeCard.svelte';
	import BadgeMedal from './BadgeMedal.svelte';

	/**
	 * A person's badges, grouped by where they come from. The same block on their own Settings and on
	 * their public contributor page, which passes earned badges only.
	 */
	let {
		badges,
		icon = 'award',
		title = 'Badges',
		action
	}: {
		badges: ProfileBadge[];
		icon?: string;
		title?: string;
		/** Under the count, such as the way to Learn on the person's own Settings. */
		action?: Snippet;
	} = $props();

	const GROUPS: { kind: BadgeKind; label: string; hint: string }[] = [
		{
			kind: 'required',
			label: 'Required to become a community scientist',
			hint: 'Earned in Learn. Everyone who records data passes these first.'
		},
		{
			kind: 'classroom',
			label: 'Classroom badges',
			hint: "From a classroom's own modules. A classroom can require its badge of contributors."
		},
		{
			kind: 'achievement',
			label: 'Achievements',
			hint: 'Milestones for learning and careful work, never for the number of readings.'
		}
	];

	const earned = $derived(badges.filter((b) => b.earnedAt !== null));
	const groups = $derived(
		GROUPS.map((g) => ({ ...g, badges: badges.filter((b) => b.kind === g.kind) })).filter(
			(g) => g.badges.length
		)
	);
</script>

<section class="card">
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h2 class="flex items-center gap-2 text-lg font-semibold">
				<Icon name={icon} class="size-5 text-muted" />
				{title}
			</h2>
			<p class="mt-1 text-sm text-muted">
				{earned.length} earned{badges.length > earned.length ? ` of ${badges.length}` : ''}
			</p>
			{#if action}<div class="mt-3">{@render action()}</div>{/if}
		</div>
		{#if earned.length}
			<!-- The earned medals at a glance, newest first. -->
			<ul class="flex flex-wrap gap-1.5" aria-label="Earned badges">
				{#each [...earned].sort( (a, b) => b.earnedAt!.localeCompare(a.earnedAt!) ) as badge (badge.id)}
					<li title={badge.name}>
						<BadgeMedal icon={badge.icon} color={badge.color} earned size="sm" />
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	{#each groups as group (group.kind)}
		<div class="mt-6">
			<h3 class="font-medium text-ink">{group.label}</h3>
			<p class="text-sm text-muted">{group.hint}</p>
			<ul class="mt-3 grid gap-3 sm:grid-cols-2">
				{#each group.badges as badge (badge.id)}
					<BadgeCard {badge} />
				{/each}
			</ul>
		</div>
	{:else}
		<p class="mt-4 text-sm text-muted">No badges yet. They show here once earned in Learn.</p>
	{/each}
</section>
