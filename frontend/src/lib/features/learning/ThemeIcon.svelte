<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';

	/** A theme's icon on a tile in its color. Both come from the theme's data. */
	let { icon, color }: { icon: string; color: string } = $props();
</script>

<span
	class="accent-tile grid size-11 shrink-0 place-items-center rounded-md border"
	style:--accent={color}
	aria-hidden="true"
>
	<span style:color><Icon name={icon} fallback="tag" class="size-6" /></span>
</span>
