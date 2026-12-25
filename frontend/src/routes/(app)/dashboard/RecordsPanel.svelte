<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import Pagination from '#lib/components/Pagination.svelte';
	import { Pager } from '#lib/components/pager.svelte.ts';
	import type { Parameter, RawRow } from '#lib/domain/types.ts';
	import { formatValue } from '#lib/features/measurements/key-values.ts';
	import { errorMessage, services } from '#lib/services/index.ts';
	import PanelHead from './PanelHead.svelte';

	/**
	 * The Manual records section (AP-45): readings entered by hand and field observations, newest
	 * first. Loaded when the section opens, the latest RECORDS of them, then paged ten at a time.
	 */
	let {
		classroomId,
		canRecord,
		parameters
	}: {
		classroomId: string;
		canRecord: boolean;
		parameters: ReadonlyMap<string, Parameter>;
	} = $props();

	const RECORDS = 200;
	let records = $state<RawRow[] | null>(null);
	let loadError = $state('');

	$effect(() => {
		const asked = classroomId;
		records = null;
		loadError = '';
		services.labs
			.manualRecords(asked, RECORDS)
			.then((rows) => {
				if (asked === classroomId) records = rows;
			})
			.catch((e) => {
				if (asked === classroomId) loadError = errorMessage(e);
			});
	});

	const pager = new Pager(() => records ?? []);
	const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

<div class="flex flex-wrap items-end justify-between gap-3">
	<div>
		<PanelHead
			title="Manual records"
			sub="Readings entered by hand and field observations in this classroom, newest first."
		/>
	</div>
	{#if canRecord}
		<a class="btn btn-accent" href={resolve('/(app)/observe')}
			><Icon name="plus" class="size-4" /> Record observation</a
		>
	{/if}
</div>
{#if loadError}
	<p class="mt-4 text-danger" role="alert">{loadError}</p>
{:else if records === null}
	<p class="mt-4 text-muted" aria-live="polite">Loading the records…</p>
{:else if records.length}
	<div class="card mt-5 overflow-x-auto px-5 py-1">
		<table class="w-full min-w-[36rem] text-sm">
			<thead>
				<tr class="border-b border-line text-left text-xs text-muted">
					<th class="py-2.5 pr-3 font-medium">When</th>
					<th class="py-2.5 pr-3 font-medium">What</th>
					<th class="py-2.5 pr-3 font-medium">Value</th>
					<th class="py-2.5 font-medium">From</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each pager.rows as row (row.id)}
					{@const param = parameters.get(row.parameterId)}
					<tr>
						<td class="py-3 pr-3 whitespace-nowrap text-muted tabular-nums"
							>{dateTime.format(new Date(row.observedAt))}</td
						>
						<td class="py-3 pr-3 text-ink">{param?.label ?? row.parameterId}</td>
						<td class="py-3 pr-3 font-mono whitespace-nowrap text-ink"
							>{formatValue(row.value, param?.unit, param?.valueType)}</td
						>
						<td class="py-3">
							{row.sourceKind === 'field' ? 'Field observation' : row.sourceName}{row.contributorId
								? ` · participant ${row.contributorId}`
								: ''}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<Pagination class="mt-3" {pager} />
{:else}
	<p class="mt-4 text-muted">Nothing has been recorded by hand yet.</p>
{/if}
