import type {
	DialCode,
	InstitutionInfo,
	HostApplication,
	HostApplicationInput,
	HostApplicationReceipt,
	HostQuestion,
	BackendConsentRequest,
	ConsentSheet,
	GuardianConsent,
	MemberConsent,
	AlertRule,
	Address,
	CalculationDetails,
	DeviceAlerts,
	ClassroomDetail,
	ClassroomSummary,
	ReleaseReview,
	SharingInput,
	Invitation,
	InvitationPreview,
	AuthResult,
	DemoGoogleAccount,
	DeviceTypeDefinition,
	DomainDefinition,
	Parameter,
	RegistryChange,
	PhoneChallenge,
	PlaceSuggestion,
	ProfileBadge,
	ProfileInput,
	CurrentConditions,
	CsvExport,
	PublicHome,
	PublicClassroomProfile,
	PublicContributor,
	PublicParameterPage,
	PublicStation,
	RawPage,
	RawRow,
	Device,
	Lab,
	LabDetail,
	Observation,
	SyncBatchResult,
	ObservationTarget,
	ObservationTemplate,
	Reading,
	User
} from '#lib/domain/types.ts';
import { ServiceError, type ServiceErrorCode, type Services } from '../types';
import { withSiteWords, type BackendContent } from '#lib/content/site-words.ts';

/**
 * The real implementation: same interfaces, backed by the DaGrouper School backend, which
 * calls SAM. Every call is listed in `routes.ts`, which generates `backend/openapi.yaml`.
 * The paths are a proposal for the backend team (BE-01), not an agreed contract yet.
 * The session lives in an HTTP-only cookie, so requests send credentials and the
 * front end never handles tokens.
 */
export function createHttpServices(baseUrl: string): Services {
	/** The consent text version each guardian link last showed, which a decision names. */
	const consentVersions = new Map<string, number>();
	/** A public page with the site's words, which the backend leaves to the front end. */
	const withWords = <T extends { content: unknown }>(page: T): T =>
		page && { ...page, content: withSiteWords(page.content as BackendContent) };

	async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
		let response: Response;
		try {
			response = await fetch(`${baseUrl}${path}`, {
				method,
				credentials: 'include',
				headers: body === undefined ? undefined : { 'content-type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body)
			});
		} catch {
			throw new ServiceError('network', 'Could not reach the server. Check your connection.');
		}
		if (response.status === 204) return undefined as T;
		const data = await response.json().catch(() => ({}));
		if (!response.ok) {
			const code: ServiceErrorCode =
				data.code ?? (response.status === 401 ? 'unauthenticated' : 'invalid_input');
			throw new ServiceError(code, data.message ?? 'Request failed.', data.fields);
		}
		return data as T;
	}

	return {
		auth: {
			getCurrentUser: () =>
				request<User>('GET', '/auth/me').catch((e) => {
					if (e instanceof ServiceError && e.code === 'unauthenticated') return null;
					throw e;
				}),
			signInWithGoogle: (idToken) => request<AuthResult>('POST', '/auth/google', { idToken }),
			requestPhoneCode: (phone) => request<PhoneChallenge>('POST', '/auth/phone/start', { phone }),
			verifyPhoneCode: (requestId, code) =>
				request<AuthResult>('POST', '/auth/phone/verify', { requestId, code }),
			signOut: () => request<void>('POST', '/auth/sign-out'),
			demoGoogleAccounts: () => request<DemoGoogleAccount[]>('GET', '/auth/demo-accounts')
		},
		profile: {
			updateProfile: (input: ProfileInput) => request<User>('PATCH', '/me/profile', input),
			startPhoneVerification: (phone) =>
				request<PhoneChallenge>('POST', '/me/phone/start', { phone }),
			confirmPhoneVerification: (requestId, code) =>
				request<User>('POST', '/me/phone/verify', { requestId, code }),
			updateAddress: (address: Address) => request<User>('PUT', '/me/address', address),
			completeOnboarding: () => request<User>('POST', '/me/onboarding/complete'),
			setPublicProfile: (show) => request<User>('PUT', '/me/public-profile', { show }),
			// A backend that keeps no badges answers not found: the profile shows none.
			badges: () =>
				request<ProfileBadge[]>('GET', '/me/badges').catch((e) => {
					if (e instanceof ServiceError && e.code === 'not_found') return [];
					throw e;
				}),
			// The backend sends the guardian their link; it is never returned to the minor.
			requestGuardianConsent: (input) =>
				request<GuardianConsent>('POST', '/me/guardian-consent', input),
			markMinor: () => request<User>('POST', '/me/minor'),
			getGuardianConsent: () => request<GuardianConsent | null>('GET', '/me/guardian-consent')
		},
		classrooms: {
			listMine: () => request<ClassroomSummary[]>('GET', '/classrooms'),
			get: (id) => request<ClassroomDetail>('GET', `/classrooms/${encodeURIComponent(id)}`),
			create: (input) => request<ClassroomSummary>('POST', '/classrooms', input),
			update: (id, input) =>
				request<ClassroomSummary>('PATCH', `/classrooms/${encodeURIComponent(id)}`, input),
			setInstitutionPhoto: (id, input) =>
				request<InstitutionInfo>(
					'PUT',
					`/classrooms/${encodeURIComponent(id)}/institution/photo`,
					input
				),
			updateSharing: (id, input) =>
				request<SharingInput>('PUT', `/classrooms/${encodeURIComponent(id)}/sharing`, input),
			releaseReview: (id) =>
				request<ReleaseReview>('GET', `/classrooms/${encodeURIComponent(id)}/release`),
			releaseData: (id, through) =>
				request<ReleaseReview>('POST', `/classrooms/${encodeURIComponent(id)}/release`, {
					through
				}),
			invite: (id, emails, role) =>
				request<Invitation[]>('POST', `/classrooms/${encodeURIComponent(id)}/invitations`, {
					emails,
					role
				}),
			revokeInvitation: (invitationId) =>
				request<void>('DELETE', `/invitations/${encodeURIComponent(invitationId)}`),
			setMemberRole: (id, userId, role) =>
				request<void>(
					'PATCH',
					`/classrooms/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`,
					{ role }
				),
			removeMember: (id, userId) =>
				request<void>(
					'DELETE',
					`/classrooms/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`
				),
			// Paper guardian consent (AP-38). Each decision is asserted to SAM as `consent`.
			listConsent: (id) =>
				request<MemberConsent[]>('GET', `/classrooms/${encodeURIComponent(id)}/consent`),
			recordPaperConsent: (id, userId, input) =>
				request<MemberConsent>(
					'PUT',
					`/classrooms/${encodeURIComponent(id)}/consent/${encodeURIComponent(userId)}`,
					input
				),
			consentSheet: (id) =>
				request<ConsentSheet>('GET', `/classrooms/${encodeURIComponent(id)}/consent-sheet`),
			getInvitation: (token) =>
				request<InvitationPreview>('GET', `/invitations/by-token/${encodeURIComponent(token)}`),
			listMyInvitations: () => request<InvitationPreview[]>('GET', '/me/invitations'),
			acceptInvitation: (token) =>
				request<ClassroomSummary>(
					'POST',
					`/invitations/by-token/${encodeURIComponent(token)}/accept`
				),
			acceptMyInvitation: (id) =>
				request<ClassroomSummary>('POST', `/me/invitations/${encodeURIComponent(id)}/accept`)
		},
		// SAM's export service filters, sorts and applies each classroom's terms on the server.
		exports: {
			rawValues: (query, paging) =>
				request<RawPage>('POST', '/exports/raw', { ...query, ...paging }),
			rawCsv: (query) => request<CsvExport>('POST', '/exports/raw.csv', query)
		},
		// Open to visitors: the backend serves these without a session, released data only.
		// Public: the guardian's link. Each decision is asserted to SAM as `consent`.
		// A decision names the version of the consent text the link showed; one that is no
		// longer current is refused with `consent_text_changed`.
		consent: {
			get: async (token) => {
				const got = await request<BackendConsentRequest>(
					'GET',
					`/consent/${encodeURIComponent(token)}`
				);
				if (got) consentVersions.set(token, got.version);
				return got;
			},
			decide: async (token, give) => {
				const version =
					consentVersions.get(token) ??
					(await request<{ version: number }>('GET', `/consent/${encodeURIComponent(token)}`))
						?.version;
				const got = await request<BackendConsentRequest>(
					'POST',
					`/consent/${encodeURIComponent(token)}`,
					{ give, version }
				);
				if (got) consentVersions.set(token, got.version);
				return got;
			}
		},

		// Applying is public; deciding is for platform admins.
		hosting: {
			questions: () => request<HostQuestion[]>('GET', '/host/questions'),
			apply: (input: HostApplicationInput) =>
				request<HostApplicationReceipt>('POST', '/host/applications', input),
			status: (token) =>
				request<HostApplication>('GET', `/host/status/${encodeURIComponent(token)}`),
			list: () => request<HostApplication[]>('GET', '/admin/host-applications'),
			decide: (id, accept) =>
				request<HostApplication>(
					'POST',
					`/admin/host-applications/${encodeURIComponent(id)}/decision`,
					{ accept }
				)
		},
		publicSite: {
			home: () => request<PublicHome>('GET', '/public/home').then(withWords),
			content: () =>
				request<BackendContent>('GET', '/public/content').then(
					(content) => content && withSiteWords(content)
				),
			station: (classroomId) =>
				request<PublicStation>('GET', `/public/classrooms/${encodeURIComponent(classroomId)}`).then(
					withWords
				),
			parameter: (classroomId, parameterId) =>
				request<PublicParameterPage>(
					'GET',
					`/public/classrooms/${encodeURIComponent(classroomId)}/parameters/${encodeURIComponent(parameterId)}`
				).then(withWords),
			profile: (classroomId) =>
				request<PublicClassroomProfile>(
					'GET',
					`/public/classrooms/${encodeURIComponent(classroomId)}/profile`
				).then(withWords),
			contributor: (participantId) =>
				request<PublicContributor>('GET', `/public/contributors/${participantId}`)
					.then(withWords)
					.then((c) => c && { ...c, badges: c.badges ?? [] })
		},
		labs: {
			listForClassroom: (classroomId) =>
				request<Lab[]>('GET', `/classrooms/${encodeURIComponent(classroomId)}/labs`),
			get: (labId) => request<LabDetail>('GET', `/labs/${encodeURIComponent(labId)}`),
			create: (classroomId, input) =>
				request<Lab>('POST', `/classrooms/${encodeURIComponent(classroomId)}/labs`, input),
			update: (labId, input) => request<Lab>('PUT', `/labs/${encodeURIComponent(labId)}`, input),
			registerDevice: (labId, input) =>
				request<Device>('POST', `/labs/${encodeURIComponent(labId)}/devices`, input),
			removeDevice: (deviceId) =>
				request<void>('DELETE', `/devices/${encodeURIComponent(deviceId)}`),
			// The backend stores the readings, tags them with the classroom and forwards them to SAM.
			uploadReadings: (deviceId, readings, options = { credit: false }) =>
				request<Reading[]>('POST', `/devices/${encodeURIComponent(deviceId)}/readings`, {
					readings,
					credit: options.credit
				}),
			currentConditions: () => request<CurrentConditions[]>('GET', '/me/conditions'),
			listClassroomDevices: (classroomId) =>
				request<Device[]>('GET', `/classrooms/${encodeURIComponent(classroomId)}/devices`),
			deviceReadings: (deviceId, limit = 100) =>
				request<Reading[]>(
					'GET',
					`/devices/${encodeURIComponent(deviceId)}/readings?limit=${limit}`
				),
			manualRecords: (classroomId, limit = 200) =>
				request<RawRow[]>(
					'GET',
					`/classrooms/${encodeURIComponent(classroomId)}/manual-records?limit=${limit}`
				),
			observationTargets: () => request<ObservationTarget[]>('GET', '/me/observation-targets'),
			submitObservation: (input, options = { credit: false }) =>
				request<Observation>('POST', `/labs/${encodeURIComponent(input.labId)}/observations`, {
					...input,
					credit: options.credit
				}),
			// The backend stores what is new, matches retries by `clientId`, and forwards to SAM.
			syncObservations: (batch) => request<SyncBatchResult>('POST', '/observations/batch', batch),
			listDeviceAlerts: (deviceId) =>
				request<DeviceAlerts>('GET', `/devices/${encodeURIComponent(deviceId)}/alerts`),
			// `scope=type` writes the classroom's levels for the device's sensor type.
			saveAlert: (deviceId, scope, input, ruleId) =>
				request<DeviceAlerts>(
					ruleId ? 'PUT' : 'POST',
					`/devices/${encodeURIComponent(deviceId)}/alerts${ruleId ? `/${encodeURIComponent(ruleId)}` : ''}?scope=${scope}`,
					input
				),
			deleteAlert: (deviceId, ruleId) =>
				request<DeviceAlerts>(
					'DELETE',
					`/devices/${encodeURIComponent(deviceId)}/alerts/${encodeURIComponent(ruleId)}`
				),
			resetAlerts: (deviceId, scope, parameterId) =>
				request<DeviceAlerts>(
					'DELETE',
					`/devices/${encodeURIComponent(deviceId)}/alerts?scope=${scope}&parameter=${encodeURIComponent(parameterId)}`
				)
		},
		places: {
			autocomplete: (q) =>
				request<PlaceSuggestion[]>('GET', `/places/autocomplete?q=${encodeURIComponent(q)}`),
			getAddress: (placeId) => request<Address>('GET', `/places/${encodeURIComponent(placeId)}`),
			dialCodes: () => request<DialCode[]>('GET', '/places/dial-codes')
		},
		registry: {
			listParameters: () => request<Parameter[]>('GET', '/registry/parameters'),
			listDomains: () => request<DomainDefinition[]>('GET', '/registry/domains'),
			listDeviceTypes: () => request<DeviceTypeDefinition[]>('GET', '/registry/device-types'),
			listObservationTemplates: () =>
				request<ObservationTemplate[]>('GET', '/registry/observation-templates'),
			getCalculation: (id) =>
				request<CalculationDetails>(
					'GET',
					`/registry/parameters/${encodeURIComponent(id)}/calculation`
				),
			listChanges: () => request<RegistryChange[]>('GET', '/registry/changes'),
			createDomain: (input) => request<DomainDefinition>('POST', '/registry/domains', input),
			updateDomain: (id, input) =>
				request<DomainDefinition>('PATCH', `/registry/domains/${encodeURIComponent(id)}`, input),
			deleteDomain: (id) => request<void>('DELETE', `/registry/domains/${encodeURIComponent(id)}`),
			createDeviceType: (input) =>
				request<DeviceTypeDefinition>('POST', '/registry/device-types', input),
			updateDeviceType: (id, input) =>
				request<DeviceTypeDefinition>(
					'PATCH',
					`/registry/device-types/${encodeURIComponent(id)}`,
					input
				),
			mapParameter: (parameterId, domain) =>
				request<Parameter>('PATCH', `/registry/parameters/${encodeURIComponent(parameterId)}`, {
					domain
				}),
			chartParameter: (parameterId, chart) =>
				request<Parameter>('PUT', `/registry/parameters/${encodeURIComponent(parameterId)}/chart`, {
					chart
				}),
			explainParameter: (parameterId, input) =>
				request<Parameter>(
					'PUT',
					`/registry/parameters/${encodeURIComponent(parameterId)}/explanation`,
					input
				),
			listAlertDefaults: () => request<AlertRule[]>('GET', '/registry/alert-defaults'),
			saveAlertDefault: (input, ruleId) =>
				ruleId
					? request<AlertRule[]>(
							'PUT',
							`/registry/alert-defaults/${encodeURIComponent(ruleId)}`,
							input
						)
					: request<AlertRule[]>('POST', '/registry/alert-defaults', input),
			deleteAlertDefault: (ruleId) =>
				request<AlertRule[]>('DELETE', `/registry/alert-defaults/${encodeURIComponent(ruleId)}`)
		}
	};
}
