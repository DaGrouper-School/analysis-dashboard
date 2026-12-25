import type {
	CreateLabInput,
	CurrentConditions,
	Device,
	ClockFlag,
	GeoPoint,
	Lab,
	Observation,
	ObservationInput,
	Reading,
	SyncRecordResult,
	User
} from '#lib/domain/types.ts';
import { alertsFor } from '#lib/domain/alerts.ts';
import { publicCutoff } from '#lib/domain/permissions.ts';
import {
	isValidGeoPoint,
	validateDevice,
	validateLab,
	validateReading
} from '#lib/domain/validation.ts';
import { checkObservation, withDeviceTemplates } from '#lib/features/measurements/observations.ts';
import { contributionBlock } from '#lib/domain/consent.ts';
import { coarsen } from '#lib/features/measurements/raw-data.ts';
import {
	everyDevice,
	newId,
	readDb,
	updateDb,
	type MockDbState,
	type StoredDevice
} from '#lib/data/mock-db.ts';
import { ServiceError, type LabService } from '../types';
import { canIn, currentUser } from './classrooms';
import { createMockAlerts, deviceRules } from './alerts';
import { classroomRows, memberClassroom } from './exports';

function classroomOf(state: MockDbState, lab: Lab) {
	return state.classrooms.find((c) => c.id === lab.classroomId)!;
}

function sourceIdFor(state: MockDbState, device: StoredDevice): string {
	const lab = state.labs.find((l) => l.id === device.labId)!;
	return `${classroomOf(state, lab).code}:${device.identifier}`;
}

/** `MAN-0003`: the next free identifier for a manual measurement in a classroom. */
function manualIdentifier(state: MockDbState, classroomId: string) {
	const labIds = new Set(state.labs.filter((l) => l.classroomId === classroomId).map((l) => l.id));
	const taken = new Set(state.devices.filter((d) => labIds.has(d.labId)).map((d) => d.identifier));
	let n = 1;
	while (taken.has(`MAN-${String(n).padStart(4, '0')}`)) n++;
	return `MAN-${String(n).padStart(4, '0')}`;
}

function toDevice(state: MockDbState, device: StoredDevice, showSource: boolean): Device {
	const lab = state.labs.find((l) => l.id === device.labId)!;
	return {
		id: device.id,
		labId: device.labId,
		labName: lab.name,
		name: device.name,
		type: device.type,
		identifier: device.identifier,
		samSourceId: showSource ? sourceIdFor(state, device) : null,
		registeredAt: device.registeredAt
	};
}

/**
 * Who recorded it, by participant ID always (AP-39), and their current name only when they took
 * credit.
 */
function credit(
	state: MockDbState,
	stored: { creditedToUserId: string | null; recordedByUserId: string | null }
) {
	const find = (id: string | null) => (id ? state.users.find((u) => u.id === id) : undefined);
	return {
		creditedTo: find(stored.creditedToUserId)?.fullName ?? null,
		recordedByParticipantId:
			find(stored.recordedByUserId ?? stored.creditedToUserId)?.participantId ?? null
	};
}

/**
 * The stored reading without the SAM source ID (it contains the classroom code), and with the
 * recorder's current name when they opted in to credit.
 */
function toReading(state: MockDbState, stored: MockDbState['readings'][number]): Reading {
	const reading: Partial<MockDbState['readings'][number]> = structuredClone(stored);
	delete reading.samSourceId;
	delete reading.creditedToUserId;
	delete reading.recordedByUserId;
	delete reading.clientId;
	delete reading.clockFlags;
	return {
		...(reading as Omit<Reading, 'creditedTo' | 'recordedByParticipantId'>),
		...credit(state, stored)
	};
}

/** A stored field observation, shown the same way as a reading. */
function toObservation(
	state: MockDbState,
	stored: MockDbState['observations'][number]
): Observation {
	return {
		id: stored.id,
		templateId: stored.templateId,
		deviceId: null,
		labId: stored.labId,
		classroomId: stored.classroomId,
		observedAt: stored.observedAt,
		receivedAt: stored.receivedAt,
		values: { ...stored.values },
		location: { ...stored.location },
		locationSource: stored.locationSource,
		...credit(state, stored)
	};
}

/** A minor sends nothing without a guardian's consent (AP-04). */
function checkConsent(user: User) {
	const blocked = contributionBlock(user);
	if (blocked) throw new ServiceError('forbidden', blocked);
}

/** A minor's own position is stored rounded, so it never pins down where they were. */
function minorSafe(state: MockDbState, user: User, point: GeoPoint): GeoPoint {
	return user.minor ? coarsen(point, state.privacy.minorCoordinateDecimals) : { ...point };
}

/** How far the device clock may be off the server's before it is flagged. */
const CLOCK_TOLERANCE_MS = 5 * 60_000;
/**
 * How far ahead a record may be dated. One rule for uploads, observations and offline batches:
 * a record dated ahead is stored, and SAM flags it, but SAM takes nothing more than a day ahead.
 */
const MAX_AHEAD_MS = 86_400_000;
const TOO_FAR_AHEAD = 'It is dated more than a day ahead.';
/** The most observations one sync batch may carry. */
export const SYNC_BATCH_LIMIT = 100;

function newestFirst(a: { observedAt: string }, b: { observedAt: string }) {
	return b.observedAt.localeCompare(a.observedAt);
}

function cleanLab(input: CreateLabInput) {
	return {
		name: input.name.trim(),
		placeName: input.placeName.trim(),
		country: input.country.trim(),
		location: { ...input.location },
		siteProfile: {
			setting: input.siteProfile.setting,
			description: input.siteProfile.description.trim(),
			researchQuestions: input.siteProfile.researchQuestions.map((q) => q.trim()).filter(Boolean)
		}
	};
}

function checkLab(input: CreateLabInput) {
	const errors = validateLab(input);
	if (Object.keys(errors).length) {
		throw new ServiceError('invalid_input', 'Check the highlighted fields.', errors);
	}
}

/** The lab plus what the user may do with it. Hidden labs read as not found. */
function accessLab(state: MockDbState, labId: string) {
	const user = currentUser(state);
	const lab = state.labs.find((l) => l.id === labId);
	const can = lab && canIn(state, user, lab.classroomId).can;
	if (!lab || !can?.view) throw new ServiceError('not_found', 'Lab not found.');
	return { user, lab, can, canManage: can.manageDevices };
}

/**
 * Every reading from devices in classrooms the user is a member of, newest first. Membership
 * only: admins and everyone else see nothing from classrooms they are not in.
 */
function memberReadings(state: MockDbState): CurrentConditions[] {
	const user = currentUser(state);
	const result: CurrentConditions[] = [];
	for (const device of state.devices) {
		const lab = state.labs.find((l) => l.id === device.labId)!;
		const { role, can } = canIn(state, user, lab.classroomId);
		if (role === null) continue;
		const shown = toDevice(state, device, can.seeCode);
		const classroomName = classroomOf(state, lab).name;
		for (const r of state.readings) {
			if (r.deviceId === device.id) {
				result.push({ device: shown, classroomName, reading: toReading(state, r), alerts: [] });
			}
		}
	}
	return result.sort((a, b) => newestFirst(a.reading, b.reading));
}

export function createMockLabs({
	delay,
	now
}: {
	delay: () => Promise<void>;
	now: () => number;
}): LabService {
	const iso = () => new Date(now()).toISOString();

	/**
	 * Readings the viewer may see: all of them for a member, and for anyone else, a platform admin
	 * included, only what the public sees.
	 */
	function visible(state: MockDbState, lab: Lab, seeUnreleased: boolean) {
		if (seeUnreleased) return () => true;
		const cutoff = publicCutoff(classroomOf(state, lab), now());
		return (r: { observedAt: string }) => cutoff !== null && r.observedAt <= cutoff;
	}

	/**
	 * Checks a manual observation and stores it (AP-16). The backend runs the template's checks
	 * again, tags it with the classroom and sends it to SAM: under the device for a device
	 * reading, under the classroom for a field observation. `errors` holds any found already.
	 * Throws a `ServiceError` before storing anything when it is refused.
	 */
	function recordObservation(
		state: MockDbState,
		input: ObservationInput,
		credit: boolean,
		errors: Record<string, string>,
		sync: { clientId: string; clockFlags: ClockFlag[] } | null = null
	): { observation: Observation } {
		if (input.location && !isValidGeoPoint(input.location)) {
			errors.location = 'That GPS position is not valid.';
		}
		const { user, lab, can } = accessLab(state, input.labId);
		if (!can.recordReadings) {
			throw new ServiceError(
				'forbidden',
				'You can read this classroom’s data but not record observations.'
			);
		}
		checkConsent(user);
		const templates = withDeviceTemplates(
			state.observationTemplates,
			state.deviceTypes,
			state.parameters
		);
		const template = templates.find((t) => t.id === input.templateId);
		if (!template) throw new ServiceError('not_found', 'That observation form no longer exists.');
		Object.assign(errors, checkObservation(template, state.parameters, input.values));
		// A device reading needs one of the lab's registered devices of that type. Devices are
		// never added from here: registering one is for facilitators, on the lab page.
		const device = template.deviceType
			? state.devices.find((d) => d.id === input.deviceId && d.labId === lab.id)
			: null;
		if (template.deviceType && device?.type !== template.deviceType) {
			errors.deviceId = 'Choose one of this lab’s registered devices of that type.';
		}
		if (!template.deviceType && input.deviceId) {
			errors.deviceId = 'A field observation is not read off a device.';
		}
		if (Object.keys(errors).length) {
			throw new ServiceError('invalid_input', 'Check the highlighted fields.', errors);
		}
		const base = {
			id: newId('obs'),
			labId: lab.id,
			classroomId: lab.classroomId,
			observedAt: new Date(input.observedAt).toISOString(),
			receivedAt: iso(),
			values: { ...input.values },
			// No GPS: stand in with the lab's location, and say so.
			location: input.location ? minorSafe(state, user, input.location) : { ...lab.location },
			locationSource: input.location ? ('device' as const) : ('lab' as const),
			creditedToUserId: credit && !user.minor ? user.id : null,
			recordedByUserId: user.id,
			templateId: template.id,
			...(sync && { clientId: sync.clientId, clockFlags: sync.clockFlags })
		};
		if (device) {
			// A device reading joins the device's readings and its SAM source.
			const stored = { ...base, deviceId: device.id, samSourceId: sourceIdFor(state, device) };
			state.readings.push(stored);
			return { observation: { ...toReading(state, stored), templateId: template.id } };
		}
		// A field observation goes to SAM under the classroom's own source.
		const stored = { ...base, deviceId: null, samSourceId: classroomOf(state, lab).code };
		state.observations.push(stored);
		return { observation: toObservation(state, stored) };
	}

	return {
		async listForClassroom(classroomId) {
			await delay();
			const state = readDb();
			const user = currentUser(state);
			if (!canIn(state, user, classroomId).can.view) {
				throw new ServiceError('not_found', 'Classroom not found.');
			}
			return state.labs.filter((l) => l.classroomId === classroomId);
		},

		async get(labId) {
			await delay();
			const state = readDb();
			const { lab, can, canManage } = accessLab(state, labId);
			const devices = state.devices.filter((d) => d.labId === lab.id);
			return {
				lab,
				classroomName: classroomOf(state, lab).name,
				devices: devices.map((d) => toDevice(state, d, can.seeCode)),
				// Readings of removed devices stay in SAM but leave the lab page.
				readings: state.readings
					.filter((r) => devices.some((d) => d.id === r.deviceId))
					.filter(visible(state, lab, can.seeUnreleased))
					.sort(newestFirst)
					.slice(0, 50)
					.map((r) => toReading(state, r)),
				observations: state.observations
					.filter((o) => o.labId === lab.id)
					.sort(newestFirst)
					.slice(0, 50)
					.map((o) => toObservation(state, o)),
				canManage,
				canRecord: can.recordReadings
			};
		},

		async create(classroomId, input) {
			await delay();
			checkLab(input);
			return updateDb((state) => {
				const user = currentUser(state);
				const { can } = canIn(state, user, classroomId);
				if (!state.classrooms.some((c) => c.id === classroomId) || !can.view) {
					throw new ServiceError('not_found', 'Classroom not found.');
				}
				if (!can.manageDevices) {
					throw new ServiceError(
						'forbidden',
						'Only facilitators and the institution head can add a lab.'
					);
				}
				const lab: Lab = {
					id: newId('lab'),
					classroomId,
					...cleanLab(input),
					createdAt: iso()
				};
				state.labs.push(lab);
				return lab;
			});
		},

		async update(labId, input) {
			await delay();
			checkLab(input);
			return updateDb((state) => {
				const { lab, canManage } = accessLab(state, labId);
				if (!canManage) {
					throw new ServiceError(
						'forbidden',
						'Only facilitators and the institution head can edit the lab.'
					);
				}
				Object.assign(lab, cleanLab(input));
				return lab;
			});
		},

		async registerDevice(labId, input) {
			await delay();
			return updateDb((state) => {
				const manual = state.deviceTypes.find((t) => t.id === input.type)?.manual === true;
				const errors = validateDevice(input, manual);
				if (Object.keys(errors).length) {
					throw new ServiceError('invalid_input', 'Check the highlighted fields.', errors);
				}
				const { lab, canManage } = accessLab(state, labId);
				if (!canManage) {
					throw new ServiceError(
						'forbidden',
						'Only facilitators and the institution head can register devices.'
					);
				}
				if (!state.deviceTypes.some((t) => t.id === input.type)) {
					const message = 'Pick a device type from the registry.';
					throw new ServiceError('invalid_input', message, { type: message });
				}
				const device: StoredDevice = {
					id: newId('dev'),
					labId: lab.id,
					name: input.name.trim(),
					type: input.type,
					// A manual measurement has no serial: it gets one, unique in its classroom.
					identifier: manual
						? manualIdentifier(state, lab.classroomId)
						: input.identifier.trim().toUpperCase(),
					registeredAt: iso()
				};
				// SAM source identity is the classroom code plus the device identifier (SAM-06).
				const sourceId = sourceIdFor(state, device);
				if (state.samSources.some((s) => s.sourceId === sourceId)) {
					const message = 'A device with this identifier is already registered for this classroom.';
					throw new ServiceError('conflict', message, { identifier: message });
				}
				state.devices.push(device);
				state.samSources.push({ sourceId, kind: 'device', registeredAt: device.registeredAt });
				return toDevice(state, device, true);
			});
		},

		async removeDevice(deviceId) {
			await delay();
			updateDb((state) => {
				const device = state.devices.find((d) => d.id === deviceId);
				if (!device) throw new ServiceError('not_found', 'Device not found.');
				const { canManage } = accessLab(state, device.labId);
				if (!canManage) throw new ServiceError('forbidden', 'You cannot remove this device.');
				const sourceId = sourceIdFor(state, device);
				state.devices = state.devices.filter((d) => d !== device);
				state.removedDevices.push(device);
				// SAM keeps past observations; the source just stops accepting new ones.
				state.samSources = state.samSources.filter((s) => s.sourceId !== sourceId);
			});
		},

		async uploadReadings(deviceId, inputs, options = { credit: false }) {
			await delay();
			inputs.forEach((input, i) => {
				const errors = validateReading(input);
				if (!errors.observedAt && Date.parse(input.observedAt) > now() + MAX_AHEAD_MS) {
					errors.observedAt = TOO_FAR_AHEAD;
				}
				if (Object.keys(errors).length) {
					throw new ServiceError(
						'invalid_input',
						`Reading ${i + 1}: ${Object.values(errors)[0]}`,
						errors
					);
				}
			});
			return updateDb((state) => {
				const device = state.devices.find((d) => d.id === deviceId);
				if (!device) throw new ServiceError('not_found', 'Device not found.');
				const { user, lab, can } = accessLab(state, device.labId);
				if (!can.recordReadings) {
					throw new ServiceError(
						'forbidden',
						'You can read this classroom’s data but not record readings.'
					);
				}
				checkConsent(user);
				const samSourceId = sourceIdFor(state, device);
				const receivedAt = iso();
				const stored = inputs.map((input) => ({
					id: newId('rdg'),
					deviceId: device.id,
					labId: lab.id,
					classroomId: lab.classroomId,
					observedAt: new Date(input.observedAt).toISOString(),
					receivedAt,
					values: { ...input.values },
					// No GPS from the device: stand in with the lab's location, and say so.
					location: input.location ? minorSafe(state, user, input.location) : { ...lab.location },
					locationSource: input.location ? ('device' as const) : ('lab' as const),
					samSourceId,
					// Credit goes to the person who recorded, and only if they asked for it. Never
					// to a minor: their name is not shown with their data.
					creditedToUserId: options.credit && !user.minor ? user.id : null,
					recordedByUserId: user.id
				}));
				// Stand-in for forwarding to SAM: the reading is stored under the device's source.
				state.readings.push(...stored);
				return stored.map((r) => toReading(state, r));
			});
		},

		async currentConditions() {
			await delay();
			const latest = new Map<string, CurrentConditions>();
			const state = readDb();
			// Entries come newest first, so the first one per device is its latest reading.
			for (const entry of memberReadings(state)) {
				if (latest.has(entry.device.id)) continue;
				const device = state.devices.find((d) => d.id === entry.device.id)!;
				const alerts = alertsFor(entry.reading, deviceRules(state, device), state.parameters);
				latest.set(entry.device.id, { ...entry, alerts });
			}
			return [...latest.values()];
		},

		async listClassroomDevices(classroomId) {
			await delay();
			const state = readDb();
			const user = currentUser(state);
			const { can } = canIn(state, user, classroomId);
			if (!can.view) throw new ServiceError('not_found', 'Classroom not found.');
			const labIds = new Set(
				state.labs.filter((l) => l.classroomId === classroomId).map((l) => l.id)
			);
			return state.devices
				.filter((d) => labIds.has(d.labId))
				.map((d) => toDevice(state, d, can.seeCode));
		},

		async deviceReadings(deviceId, limit = 100) {
			await delay();
			const state = readDb();
			const device = state.devices.find((d) => d.id === deviceId);
			if (!device) throw new ServiceError('not_found', 'Device not found.');
			const { lab, can } = accessLab(state, device.labId);
			return state.readings
				.filter((r) => r.deviceId === deviceId)
				.filter(visible(state, lab, can.seeUnreleased))
				.sort(newestFirst)
				.slice(0, limit)
				.map((r) => toReading(state, r));
		},

		async manualRecords(classroomId, limit = 200) {
			await delay();
			const state = readDb();
			const classroom = memberClassroom(state, classroomId);
			const manual = new Set(
				everyDevice(state)
					.filter((d) => state.deviceTypes.find((t) => t.id === d.type)?.manual)
					.map((d) => d.id)
			);
			return classroomRows(state, classroom.id)
				.filter((r) => r.sourceKind === 'field' || manual.has(r.sourceId))
				.sort((a, b) => b.observedAt.localeCompare(a.observedAt))
				.slice(0, limit);
		},

		async observationTargets() {
			await delay();
			const state = readDb();
			const user = currentUser(state);
			return state.labs
				.filter((lab) => {
					const { role, can } = canIn(state, user, lab.classroomId);
					// Membership only: admins record in classrooms they belong to, like everyone.
					return role !== null && can.recordReadings;
				})
				.map((lab) => {
					const { can } = canIn(state, user, lab.classroomId);
					return {
						lab,
						classroomName: classroomOf(state, lab).name,
						devices: state.devices
							.filter((d) => d.labId === lab.id)
							.map((d) => toDevice(state, d, can.seeCode))
					};
				});
		},

		async submitObservation(input, options = { credit: false }) {
			await delay();
			const errors: Record<string, string> = {};
			const at = Date.parse(input.observedAt);
			if (Number.isNaN(at)) errors.observedAt = 'Enter when you observed it.';
			else if (at > now() + MAX_AHEAD_MS) errors.observedAt = TOO_FAR_AHEAD;
			return updateDb(
				(state) => recordObservation(state, input, options.credit, errors).observation
			);
		},

		async syncObservations(batch) {
			await delay();
			if (batch.records.length > SYNC_BATCH_LIMIT) {
				throw new ServiceError(
					'invalid_input',
					`Send at most ${SYNC_BATCH_LIMIT} observations at a time.`
				);
			}
			const receivedAt = now();
			const sentAt = Date.parse(batch.sentAt);
			const clockOffsetMs = Number.isNaN(sentAt) ? 0 : receivedAt - sentAt;
			const clockOff = Number.isNaN(sentAt) || Math.abs(clockOffsetMs) > CLOCK_TOLERANCE_MS;
			return updateDb((state) => {
				currentUser(state);
				const results = batch.records.map((record): SyncRecordResult => {
					// A retry of a record already stored gets that record back, never a second copy.
					const existing =
						state.readings.find((r) => r.clientId === record.clientId) ??
						state.observations.find((o) => o.clientId === record.clientId);
					if (existing) {
						return {
							clientId: record.clientId,
							outcome: 'duplicate',
							observation:
								existing.deviceId === null
									? toObservation(state, existing as MockDbState['observations'][number])
									: { ...toReading(state, existing), templateId: existing.templateId ?? '' },
							error: null,
							fields: {},
							clockFlags: existing.clockFlags ?? []
						};
					}
					// Saved offline, so the time is the device's: flag a wrong clock rather than
					// refuse the observation.
					const errors: Record<string, string> = {};
					const at = Date.parse(record.observation.observedAt);
					if (Number.isNaN(at)) errors.observedAt = 'Enter when you observed it.';
					else if (at > receivedAt + MAX_AHEAD_MS) errors.observedAt = TOO_FAR_AHEAD;
					const clockFlags: ClockFlag[] = [
						...(clockOff ? (['device_clock_off'] as const) : []),
						...(!Number.isNaN(sentAt) && at > sentAt + CLOCK_TOLERANCE_MS
							? (['observed_after_sent'] as const)
							: [])
					];
					try {
						const { observation } = recordObservation(
							state,
							record.observation,
							record.credit,
							errors,
							{ clientId: record.clientId, clockFlags }
						);
						return {
							clientId: record.clientId,
							outcome: 'stored',
							observation,
							error: null,
							fields: {},
							clockFlags
						};
					} catch (e) {
						if (!(e instanceof ServiceError) || e.code === 'unauthenticated') throw e;
						return {
							clientId: record.clientId,
							outcome: 'rejected',
							observation: null,
							error: e.message,
							fields: e.fields,
							clockFlags
						};
					}
				});
				return { receivedAt: iso(), clockOffsetMs, results };
			});
		},

		...createMockAlerts({ delay, now })
	};
}
