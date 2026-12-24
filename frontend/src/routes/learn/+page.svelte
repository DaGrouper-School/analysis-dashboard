<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import PublicShell from '#lib/components/PublicShell.svelte';
	import SampleDataBadge from '#lib/components/SampleDataBadge.svelte';
	import ContinueCard from '#lib/features/learning/ContinueCard.svelte';
	import ThemeCard from '#lib/features/learning/ThemeCard.svelte';
	import type { PageProps } from './$types';

	/** Learn (LP-01) has one job: go on with the last lesson, or pick a theme. */
	let { data }: PageProps = $props();

	const section = $derived(data.content.sections.find((s) => s.id === 'learn'));
	const title = $derived(section?.label ?? 'Learn');
</script>

<svelte:head>
	<title>{title} · {data.content.hero.eyebrow}</title>
	<meta name="description" content={section?.description} />
</svelte:head>

<PublicShell content={data.content} user={data.user}>
	<header>
		<h1 class="flex flex-wrap items-center gap-3 font-display text-4xl">
			{title}
			<SampleDataBadge show={data.content.sampleData} label="Sample lessons" />
		</h1>
		{#if section}<p class="mt-2 max-w-2xl text-muted">{section.description}</p>{/if}
	</header>

	<div class="mt-8">
		{#if data.home.continue}
			<ContinueCard next={data.home.continue} />
		{:else if data.user}
			<p class="card">You finished every lesson. New ones show here.</p>
		{:else}
			<div class="card flex flex-wrap items-center justify-between gap-4">
				<p>Look around freely. Sign in to keep your progress and earn badges.</p>
				<a href={resolve('/(auth)/signup')} class="btn btn-primary"
					><Icon name="user" class="size-4" /> Sign in</a
				>
			</div>
		{/if}
	</div>

	<section class="mt-10" aria-labelledby="themes-title">
		<h2 id="themes-title" class="font-display text-2xl">Themes</h2>
		<ul class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.home.themes as theme (theme.id)}
				<li><ThemeCard {theme} /></li>
			{/each}
		</ul>
	</section>
</PublicShell>
