import type {
	Chart,
	DialCode,
	InstitutionInfo,
	InstitutionPhotoInput,
	HostApplication,
	HostApplicationInput,
	HostApplicationReceipt,
	HostQuestion,
	Address,
	AlertRule,
	AlertRuleInput,
	ExplanationInput,
	AlertScope,
	DeviceAlerts,
	CalculationDetails,
	ClassroomDetail,
	ClassroomRole,
	ClassroomSummary,
	CreateClassroomInput,
	Invitation,
	InvitationPreview,
	AuthResult,
	DemoGoogleAccount,
	DeviceTypeDefinition,
	DeviceTypeInput,
	DomainDefinition,
	DomainInput,
	Parameter,
	RegistryChange,
	PhoneChallenge,
	PlaceSuggestion,
	ProfileBadge,
	ProfileInput,
	CreateLabInput,
	CsvExport,
	ConsentRequest,
	ConsentSheet,
	GuardianConsent,
	MemberConsent,
	PaperConsentInput,
	GuardianInput,
	PublicHome,
	PublicClassroomProfile,
	PublicContributor,
	PublicParameterPage,
	PublicStation,
	SiteContent,
	RawPage,
	RawRow,
	RawPaging,
	RawQuery,
	CurrentConditions,
	Device,
	Lab,
	LabDetail,
	Observation,
	ObservationInput,
	ObservationTarget,
	ObservationTemplate,
	Reading,
	ReadingInput,
	RecordOptions,
	SyncBatch,
	SyncBatchResult,
	RegisterDeviceInput,
	ReleaseReview,
	SharingInput,
	UpdateClassroomInput,
	User
} from '#lib/domain/types.ts';

/**
 * The contract between the UI and its data source. Pages only talk to these interfaces
 * through `services` in `#lib/services`, so swapping the mock layer for the real auth API
 * and SAM means providing another implementation, not changing pages.
 *
 * All methods reject with a `ServiceError` on failure.
 */

export interface AuthService {
	/** The signed-in user, or null. Real backend: reads the HTTP-only session cookie. */
	getCurrentUser(): Promise<User | null>;
	/** Exchange a Google ID token for a session. The backend verifies the token. */
	signInWithGoogle(idToken: string): Promise<AuthResult>;
	/** Validate the number and send a 6-digit SMS code. */
	requestPhoneCode(phone: string): Promise<PhoneChallenge>;
	/** Verify the SMS code and start a session. */
	verifyPhoneCode(requestId: string, code: string): Promise<AuthResult>;
	signOut(): Promise<void>;
	/**
	 * The Google accounts the demo picker offers, each with its account type. Only the mock data
	 * source has any; real sign-in goes through Google Identity Services.
	 */
	demoGoogleAccounts(): Promise<DemoGoogleAccount[]>;
}

export interface ProfileService {
	updateProfile(input: ProfileInput): Promise<User>;
	/** Google sign-ups verify a phone number during onboarding. */
	startPhoneVerification(phone: string): Promise<PhoneChallenge>;
	confirmPhoneVerification(requestId: string, code: string): Promise<User>;
	updateAddress(address: Address): Promise<User>;
	/** Checks required fields and sets `onboardingCompleted`. */
	completeOnboarding(): Promise<User>;
	/**
	 * Turns the public contributor profile on or off (AP-39): name, email and role next to the
	 * participant ID. Refused for a minor.
	 */
	setPublicProfile(show: boolean): Promise<User>;
	/**
	 * The signed-in user's badges from Learn: the ones they earned, and the ones still to earn that
	 * apply to them (the required badges and their classrooms' badges).
	 */
	badges(): Promise<ProfileBadge[]>;
	/**
	 * Marks the user as under 18 and sends their guardian a consent link (AP-04). Asking again
	 * sends a new link; the old one stops working and consent is pending until answered.
	 */
	requestGuardianConsent(input: GuardianInput): Promise<GuardianConsent>;
	/**
	 * Marks the user as under 18 without sending a link (AP-38): their classroom records a signed
	 * paper sheet instead. Consent is pending until then.
	 */
	markMinor(): Promise<User>;
	/** The signed-in user's consent request, or null when they never needed one. */
	getGuardianConsent(): Promise<GuardianConsent | null>;
}

/**
 * The guardian's side of consent (AP-04), reached from the link they were sent. No sign-in. Each
 * change is sent to SAM as a `consent` attribute assertion, and SAM enforces it.
 */
export interface ConsentService {
	get(token: string): Promise<ConsentRequest>;
	/** Gives consent, or withdraws it. */
	decide(token: string, give: boolean): Promise<ConsentRequest>;
}

/** Applying to host a Global Classroom (AP-30). Applying needs no sign-in. */
export interface HostingService {
	/** The readiness questions, from configuration. */
	questions(): Promise<HostQuestion[]>;
	apply(input: HostApplicationInput): Promise<HostApplicationReceipt>;
	/** The applicant's view, by the token in their status link. */
	status(token: string): Promise<HostApplication>;
	/** Platform admins: every application, newest first. */
	list(): Promise<HostApplication[]>;
	/** Platform admins: accept or decline a submitted application. */
	decide(id: string, accept: boolean): Promise<HostApplication>;
}

export interface PlacesService {
	autocomplete(query: string): Promise<PlaceSuggestion[]>;
	getAddress(placeId: string): Promise<Address>;
	/** The countries a phone number can be from, pilot countries first. */
	dialCodes(): Promise<DialCode[]>;
}

/**
 * The shared registry (SAM-05, SAM-23): parameters, environmental domains and device types.
 * Everyone signed in can read it; only platform admins change it, and every change is logged.
 */
export interface RegistryService {
	listParameters(): Promise<Parameter[]>;
	listDomains(): Promise<DomainDefinition[]>;
	listDeviceTypes(): Promise<DeviceTypeDefinition[]>;
	/**
	 * Guided forms for manual observations (AP-16), plus a plain one for each device type that
	 * has none.
	 */
	listObservationTemplates(): Promise<ObservationTemplate[]>;
	/** "How is this calculated?" (AP-07): formula, inputs and SAM version of one value. */
	getCalculation(parameterId: string): Promise<CalculationDetails>;
	/** Platform admins only. */
	listChanges(): Promise<RegistryChange[]>;
	createDomain(input: DomainInput): Promise<DomainDefinition>;
	/** The code never changes. */
	updateDomain(id: string, input: Omit<DomainInput, 'id'>): Promise<DomainDefinition>;
	/** Refused while any parameter is mapped to the domain. */
	deleteDomain(id: string): Promise<void>;
	createDeviceType(input: DeviceTypeInput): Promise<DeviceTypeDefinition>;
	/**
	 * Renames a type or changes its values. New values join the registry; the label, unit and
	 * type of values added by device types can be edited. Station values stay as registered.
	 */
	updateDeviceType(id: string, input: DeviceTypeInput): Promise<DeviceTypeDefinition>;
	/** Puts a parameter under a domain, or takes it out with null. */
	mapParameter(parameterId: string, domain: string | null): Promise<Parameter>;
	/** Sets a number's main chart (AP-23), which its page and sparklines draw. */
	chartParameter(parameterId: string, chart: Chart): Promise<Parameter>;
	/** Sets what a value means and how it is calculated (AP-07). */
	explainParameter(parameterId: string, input: ExplanationInput): Promise<Parameter>;
	/**
	 * The platform default alert levels (AP-08): in force on every device whose classroom and
	 * device have no levels of their own for that value.
	 */
	listAlertDefaults(): Promise<AlertRule[]>;
	/** Adds a default level, or changes one. Turning one off is a change with `enabled` false. */
	saveAlertDefault(input: AlertRuleInput, ruleId?: string): Promise<AlertRule[]>;
	deleteAlertDefault(ruleId: string): Promise<AlertRule[]>;
}

/**
 * Classrooms (AP-03). Permission checks and code redaction happen behind this interface,
 * never only in the UI.
 */
export interface ClassroomService {
	listMine(): Promise<ClassroomSummary[]>;
	get(classroomId: string): Promise<ClassroomDetail>;
	/** Institution heads create their own; platform admins can set one up for a head. */
	create(input: CreateClassroomInput): Promise<ClassroomSummary>;
	/** Name and institution. The classroom code is its identifier and cannot change. */
	update(classroomId: string, input: UpdateClassroomInput): Promise<ClassroomSummary>;
	/** The host institution's photo and its description, or none. Institution head only. */
	setInstitutionPhoto(classroomId: string, input: InstitutionPhotoInput): Promise<InstitutionInfo>;
	/**
	 * Who sees the classroom's data and what its facilitators may do, with its data terms. The
	 * institution head (and platform admins) only.
	 */
	updateSharing(classroomId: string, input: SharingInput): Promise<SharingInput>;
	/**
	 * What waits for review before the public sees it: readings and observations observed after
	 * the release cutoff, by source. Whoever may release data only.
	 */
	releaseReview(classroomId: string): Promise<ReleaseReview>;
	/**
	 * Releases everything observed up to `through` to the public. Never moves the cutoff back.
	 * Whoever may release data only: the head, and facilitators when the head allows it.
	 */
	releaseData(classroomId: string, through: string): Promise<ReleaseReview>;
	/** Sends one invitation email per address. */
	invite(classroomId: string, emails: string[], role: ClassroomRole): Promise<Invitation[]>;
	revokeInvitation(invitationId: string): Promise<void>;
	setMemberRole(classroomId: string, userId: string, role: ClassroomRole): Promise<void>;
	removeMember(classroomId: string, userId: string): Promise<void>;
	/**
	 * Guardian consent of the classroom's minors (AP-38). Only its head and facilitators; anyone
	 * else is refused.
	 */
	listConsent(classroomId: string): Promise<MemberConsent[]>;
	/**
	 * Records a signed paper sheet: consent given or withdrawn, the day on it, and who recorded
	 * it. Like the guardian's link, the decision is asserted to SAM as `consent`. The decision made
	 * last counts: a sheet signed before it is kept and changes nothing, and the consent returned is
	 * the one that counts.
	 */
	recordPaperConsent(
		classroomId: string,
		userId: string,
		input: PaperConsentInput
	): Promise<MemberConsent>;
	/** The printable sheet with the classroom's details filled in. Head and facilitators only. */
	consentSheet(classroomId: string): Promise<ConsentSheet>;
	/** Public: what an invite link points to. */
	getInvitation(token: string): Promise<InvitationPreview>;
	/** Pending invitations sent to the signed-in user's verified email, newest first. */
	listMyInvitations(): Promise<InvitationPreview[]>;
	/** Joins the signed-in user to the classroom. Their email must match the invitation. */
	acceptInvitation(token: string): Promise<ClassroomSummary>;
	/**
	 * Joins the signed-in user by one of their own pending invitations, which needs no link: their
	 * sign-in stands for it, so their email must be verified. Another person's invitation is not
	 * found.
	 */
	acceptMyInvitation(invitationId: string): Promise<ClassroomSummary>;
}

/** Labs and their devices (AP-05). Each device is registered in SAM as a source. */
export interface LabService {
	listForClassroom(classroomId: string): Promise<Lab[]>;
	get(labId: string): Promise<LabDetail>;
	/** Classroom onboarding step: the lab and its site profile questionnaire. */
	create(classroomId: string, input: CreateLabInput): Promise<Lab>;
	update(labId: string, input: CreateLabInput): Promise<Lab>;
	/** Registers the device and its SAM source. No location: that comes with each reading. */
	registerDevice(labId: string, input: RegisterDeviceInput): Promise<Device>;
	removeDevice(deviceId: string): Promise<void>;
	/**
	 * A permitted user connects a device and its readings are sent to the backend and on to
	 * SAM, tagged with the classroom. Readings without GPS get the lab's location, marked
	 * `locationSource: 'lab'`.
	 */
	uploadReadings(
		deviceId: string,
		readings: ReadingInput[],
		options?: RecordOptions
	): Promise<Reading[]>;
	/**
	 * Latest reading per device, only for classrooms the user is a member of. Nobody sees
	 * conditions from other classrooms' devices, platform admins included.
	 */
	currentConditions(): Promise<CurrentConditions[]>;
	/** Every device registered to a classroom's labs, for anyone who can view the classroom. */
	listClassroomDevices(classroomId: string): Promise<Device[]>;
	/** One device's readings, newest first, for anyone who can view its classroom. */
	deviceReadings(deviceId: string, limit?: number): Promise<Reading[]>;
	/**
	 * A classroom's latest values entered by hand, newest first: its manual devices' readings and
	 * its field observations, one row a value, at most `limit` (default 200). Members only.
	 */
	manualRecords(classroomId: string, limit?: number): Promise<RawRow[]>;
	/** Labs the user may record observations in, with their registered devices. */
	observationTargets(): Promise<ObservationTarget[]>;
	/**
	 * A manual observation from the guided form (AP-16). The backend runs the template's checks
	 * again, tags it with the classroom and sends it to SAM: under the device for a device
	 * reading, under the classroom for a field observation. No GPS: the lab's location, flagged.
	 */
	submitObservation(input: ObservationInput, options?: RecordOptions): Promise<Observation>;
	/**
	 * Observations saved on the device while offline (AP-16), sent as one batch to the backend's
	 * batch endpoint, which forwards them to SAM. Each record gets its own result. A record whose
	 * `clientId` was stored before comes back as a duplicate, so retries never store twice. The
	 * device clock is checked against `sentAt`; problems are flagged, not refused.
	 */
	syncObservations(batch: SyncBatch): Promise<SyncBatchResult>;
	/**
	 * The alert levels in force for a device (AP-08), each with its layer: the device's own, its
	 * classroom's for its sensor type, or the platform default. Anyone who can view the device.
	 */
	listDeviceAlerts(deviceId: string): Promise<DeviceAlerts>;
	/**
	 * Adds a rule at `scope` for the device's parameter, or changes one when `ruleId` is given.
	 * Heads and facilitators set the device's own; only the head sets the sensor type's for the
	 * classroom. The first change at a layer copies the levels it replaces, so the others stay.
	 */
	saveAlert(
		deviceId: string,
		scope: AlertScope,
		input: AlertRuleInput,
		ruleId?: string
	): Promise<DeviceAlerts>;
	/** Removes one rule from its layer. With none left there, the next layer applies. */
	deleteAlert(deviceId: string, ruleId: string): Promise<DeviceAlerts>;
	/** Drops a layer's rules for a parameter, back to the next layer down. */
	resetAlerts(deviceId: string, scope: AlertScope, parameterId: string): Promise<DeviceAlerts>;
}

/**
 * SAM's export service (AP-14): raw values of one classroom, filtered and sorted on the server,
 * and the same as a CSV file. Only classrooms the user belongs to; platform admins included.
 */
export interface ExportService {
	/** One page of matching values, with the total and the classroom's data terms. */
	rawValues(query: RawQuery, paging: RawPaging): Promise<RawPage>;
	/** Every matching value as CSV. Each row carries the licence, attribution and restrictions. */
	rawCsv(query: RawQuery): Promise<CsvExport>;
}

/** The public site (AP-20): open to visitors, no sign-in. Released data only. */
export interface PublicService {
	/** The home page: content, and every classroom with its stage and core readings. */
	home(): Promise<PublicHome>;
	/** The site's content alone, for pages that only need the sections and policies. */
	content(): Promise<SiteContent>;
	/**
	 * A classroom's station overview (AP-21): the latest released value of each parameter. Its own
	 * members also get values still in review, and the last sync of any device.
	 */
	station(classroomId: string): Promise<PublicStation>;
	/**
	 * One parameter of a classroom: its registry entry and released values over time. Its own
	 * members also get values still in review.
	 */
	parameter(classroomId: string, parameterId: string): Promise<PublicParameterPage>;
	/** A classroom's public profile (AP-29): who they are, what they study, their kit. */
	profile(classroomId: string): Promise<PublicClassroomProfile>;
	/**
	 * A contributor's profile by participant ID (AP-39): the released values they recorded, in
	 * which classrooms. SAM holds only the ID; the name comes from this platform, and only when
	 * they took credit.
	 */
	contributor(participantId: number): Promise<PublicContributor>;
}

export interface Services {
	auth: AuthService;
	profile: ProfileService;
	classrooms: ClassroomService;
	labs: LabService;
	exports: ExportService;
	publicSite: PublicService;
	consent: ConsentService;
	hosting: HostingService;
	places: PlacesService;
	registry: RegistryService;
}

/** What went wrong. `consent_text_changed`: a guardian decided on a consent text that is no longer the current one. */
export type ServiceErrorCode =
	| 'unauthenticated'
	| 'invalid_input'
	| 'not_found'
	| 'rate_limited'
	| 'code_invalid'
	| 'code_expired'
	| 'conflict'
	| 'forbidden'
	| 'consent_text_changed'
	| 'network';

export class ServiceError extends Error {
	constructor(
		readonly code: ServiceErrorCode,
		message: string,
		/** Field-level messages, keyed by input name. */
		readonly fields: Record<string, string> = {}
	) {
		super(message);
		this.name = 'ServiceError';
	}
}

export function errorMessage(e: unknown): string {
	if (e instanceof ServiceError) return e.message;
	return 'Something went wrong. Please try again.';
}
