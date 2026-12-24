<script lang="ts">
	/** "Sample data" wherever sample data is shown (AP-21), while the site content says so. `label` names
	 * another kind of sample, such as placeholder lessons. */
	let { show, label = 'Sample data' }: { show: boolean; label?: string } = $props();
</script>

{#if show}
	<span class="chip shrink-0 border-orange/50 text-xs text-orange">{label}</span>
{/if}
