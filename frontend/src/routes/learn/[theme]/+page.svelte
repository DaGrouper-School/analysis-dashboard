<script lang="ts">
	import { resolve } from '$app/paths';
	import Breadcrumbs from '#lib/components/Breadcrumbs.svelte';
	import ProgressRing from '#lib/components/ProgressRing.svelte';
	import PublicShell from '#lib/components/PublicShell.svelte';
	import SampleDataBadge from '#lib/components/SampleDataBadge.svelte';
	import ModuleCard from '#lib/features/learning/ModuleCard.svelte';
	import RequiredChip from '#lib/features/learning/RequiredChip.svelte';
	import ThemeIcon from '#lib/features/learning/ThemeIcon.svelte';
	import { currentModuleId, progressText } from '#lib/features/learning/progress.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const theme = $derived(data.theme);
	const section = $derived(data.content.sections.find((s) => s.id === 'learn'));
	const current = $derived(currentModuleId(theme.modules));
</script>

<svelte:head>
	<title>{theme.title} · {data.content.hero.eyebrow}</title>
	<meta name="description" content={theme.summary} />
</svelte:head>

<PublicShell content={data.content} user={data.user}>
	<Breadcrumbs
		items={[{ label: section?.label ?? 'Learn', href: resolve('/learn') }, { label: theme.title }]}
	/>
	<header class="mt-4 flex items-start gap-4" style:--accent={theme.color}>
		<ThemeIcon icon={theme.icon} color={theme.color} />
		<div class="min-w-0 flex-1">
			<h1 class="flex flex-wrap items-center gap-3 font-display text-4xl">
				{theme.title}
				<SampleDataBadge show={data.content.sampleData} label="Sample lessons" />
			</h1>
			<p class="mt-2 max-w-2xl text-muted">{theme.summary}</p>
			<p class="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
				{progressText(theme)}
				{#if theme.required}<RequiredChip />{/if}
			</p>
		</div>
		{#if theme.completed !== null}
			<ProgressRing value={theme.completed} total={theme.lessons} label="lessons done" />
		{/if}
	</header>

	<section class="mt-8" aria-labelledby="modules-title">
		<h2 id="modules-title" class="font-display text-2xl">Modules</h2>
		<p class="mt-1 text-sm text-muted">Lessons open here soon. For now, see what is coming.</p>
		<div class="mt-4 space-y-4">
			{#each theme.modules as module (module.id)}
				<ModuleCard {module} signedIn={data.user !== null} open={module.id === current} />
			{:else}
				<p class="card text-muted">No modules yet.</p>
			{/each}
		</div>
	</section>
</PublicShell>
