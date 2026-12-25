import type { RawPage, RawQuery, RawRow } from '#lib/domain/types.ts';
import { everyDevice, newId, readDb, type MockDbState } from '#lib/data/mock-db.ts';
import {
	FIELD_SOURCE,
	coarsen,
	csvFilename,
	filterRows,
	sortRows,
	toCsv
} from '#lib/features/measurements/raw-data.ts';
import { contributorUrl } from '#lib/utils/contributor-url.ts';
import { ServiceError, type ExportService } from '../types';
import { currentUser, roleIn } from './classrooms';

/**
 * The classroom when the user belongs to it. Membership only, as for current conditions:
 * a platform admin who is not a member exports nothing, and a hidden classroom reads as not found.
 */
export function memberClassroom(state: MockDbState, classroomId: string) {
	const user = currentUser(state);
	const classroom = state.classrooms.find((c) => c.id === classroomId);
	if (!classroom || roleIn(state, classroomId, user.id) === null) {
		throw new ServiceError('not_found', 'Classroom not found.');
	}
	return classroom;
}

/** Every value the classroom's devices and field observations sent, one row each. */
export function classroomRows(state: MockDbState, classroomId: string): RawRow[] {
	const { terms } = state.classrooms.find((c) => c.id === classroomId)!;
	const labs = new Map(
		state.labs.filter((l) => l.classroomId === classroomId).map((l) => [l.id, l])
	);
	const devices = new Map(
		everyDevice(state)
			.filter((d) => labs.has(d.labId))
			.map((d) => [d.id, d])
	);
	// SAM knows a contributor by participant ID only (AP-39).
	const participantOf = (userId: string | null) =>
		userId ? (state.users.find((u) => u.id === userId)?.participantId ?? null) : null;
	const records = [
		...state.readings.filter((r) => devices.has(r.deviceId)),
		...state.observations.filter((o) => labs.has(o.labId))
	];
	return records.flatMap((record) => {
		const device = record.deviceId ? devices.get(record.deviceId) : undefined;
		const location = coarsen(record.location, terms.coordinateDecimals);
		return Object.entries(record.values).map(([parameterId, value]): RawRow => ({
			id: `${record.id}:${parameterId}`,
			observedAt: record.observedAt,
			receivedAt: record.receivedAt,
			parameterId,
			value,
			sourceId: device?.id ?? FIELD_SOURCE,
			sourceName: device?.name ?? 'Field observation',
			sourceKind: device ? 'device' : 'field',
			labId: record.labId,
			siteName: labs.get(record.labId)!.name,
			location,
			locationSource: record.locationSource,
			contributorId: participantOf(record.recordedByUserId ?? record.creditedToUserId)
		}));
	});
}

/** The source's name even when no row matched: the device's, or field observations. */
function sourceName(state: MockDbState, sourceId: string) {
	return sourceId === FIELD_SOURCE
		? 'Field observation'
		: (everyDevice(state).find((d) => d.id === sourceId)?.name ?? sourceId);
}

function matching(state: MockDbState, query: RawQuery) {
	const classroom = memberClassroom(state, query.classroomId);
	const all = classroomRows(state, classroom.id);
	const labels = new Map(state.parameters.map((p) => [p.id, p.label]));
	const rows = sortRows(filterRows(all, query), query, (id) => labels.get(id) ?? id);
	return { classroom, all, rows };
}

export function createMockExports({
	delay,
	now
}: {
	delay: () => Promise<void>;
	now: () => number;
}): ExportService {
	return {
		async rawValues(query, { page, pageSize }) {
			await delay();
			const state = readDb();
			const { classroom, all, rows } = matching(state, query);
			const sources = new Map<string, RawPage['options']['sources'][number]>();
			const sites = new Map<string, string>();
			// The filters narrow in order, site then source then parameter: each offers only what
			// the ones before it leave.
			const inSite = all.filter((r) => !query.labId || r.labId === query.labId);
			const inSource = inSite.filter((r) => !query.sourceId || r.sourceId === query.sourceId);
			for (const row of all) sites.set(row.labId, row.siteName);
			for (const row of inSite) {
				sources.set(row.sourceId, { id: row.sourceId, name: row.sourceName, kind: row.sourceKind });
			}
			const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
			// The days the other filters' values span, for the date filters to start from.
			const days = filterRows(all, { ...query, from: undefined, to: undefined })
				.map((r) => r.observedAt.slice(0, 10))
				.sort();
			return {
				classroomId: classroom.id,
				classroomName: classroom.name,
				rows: structuredClone(rows.slice((page - 1) * pageSize, page * pageSize)),
				total: rows.length,
				page,
				pageSize,
				terms: structuredClone(classroom.terms),
				options: {
					parameterIds: [...new Set(inSource.map((r) => r.parameterId))],
					sources: [...sources.values()].sort(byName),
					sites: [...sites].map(([id, name]) => ({ id, name })).sort(byName),
					days: days.length ? { first: days[0], last: days[days.length - 1] } : null
				}
			};
		},

		async rawCsv(query) {
			await delay();
			const state = readDb();
			const { classroom, rows } = matching(state, query);
			const parameters = new Map(state.parameters.map((p) => [p.id, p]));
			return {
				filename: csvFilename(
					classroom.name,
					query.sourceId ? (rows[0]?.sourceName ?? sourceName(state, query.sourceId)) : null,
					new Date(now()),
					newId('exp').slice(4, 10)
				),
				content: toCsv(rows, classroom.name, classroom.terms, parameters, contributorUrl),
				rows: rows.length
			};
		}
	};
}
