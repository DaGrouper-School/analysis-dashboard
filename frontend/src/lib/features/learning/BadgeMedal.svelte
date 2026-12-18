<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';

	/**
	 * A badge's medal: its icon on a disc in its color. Still to earn, it is greyed out with a lock.
	 * Colors come from the badge's data, never from here.
	 */
	let {
		icon,
		color,
		earned,
		size = 'md'
	}: { icon: string; color: string; earned: boolean; size?: 'sm' | 'md' } = $props();
</script>

<span class={['medal', size, !earned && 'locked']} style:--accent={color} aria-hidden="true">
	<Icon name={icon} fallback="tag" class={size === 'sm' ? 'size-4' : 'size-6'} />
	{#if !earned}
		<span class="lock"><Icon name="lock" class="size-3" /></span>
	{/if}
</span>

<style>
	.medal {
		position: relative;
		display: grid;
		flex: none;
		place-items: center;
		border-radius: 9999px;
		border: 2px solid color-mix(in oklab, var(--accent) 70%, var(--color-line));
		background: radial-gradient(
			circle at 35% 30%,
			color-mix(in oklab, var(--accent) 30%, var(--color-surface)),
			color-mix(in oklab, var(--accent) 12%, var(--color-raised)) 70%
		);
		box-shadow:
			inset 0 0 0 3px var(--color-surface),
			0 1px 2px color-mix(in oklab, var(--accent) 25%, transparent);
		color: var(--accent);
	}
	.md {
		width: 3.25rem;
		height: 3.25rem;
	}
	.sm {
		width: 2rem;
		height: 2rem;
		box-shadow: inset 0 0 0 2px var(--color-surface);
	}
	.locked {
		border-style: dashed;
		border-color: var(--color-line-strong);
		background: var(--color-raised);
		box-shadow: none;
		color: var(--color-muted);
		opacity: 0.75;
	}
	.lock {
		position: absolute;
		right: -0.25rem;
		bottom: -0.25rem;
		display: grid;
		width: 1.25rem;
		height: 1.25rem;
		place-items: center;
		border: 1px solid var(--color-line);
		border-radius: 9999px;
		background: var(--color-surface);
		color: var(--color-muted);
	}
</style>
