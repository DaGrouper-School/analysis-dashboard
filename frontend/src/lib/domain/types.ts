/**
 * Domain model shared by the UI and every data source (mock today, SAM / auth API later).
 * Keep these shapes backend-agnostic: no localStorage or fetch details belong here.
 */

export type AuthProvider = 'google' | 'phone';

export type UserRole =
	'community_scientist' | 'custodian' | 'facilitator' | 'institution_head' | 'researcher';

export interface Address {
	street: string;
	suite?: string;
	city: string;
	state: string;
	zip: string;
	country: string;
	/** Set when the address came from the places autocomplete. */
	placeId?: string;
	lat?: number;
	lng?: number;
}

export interface User {
	id: string;
	/**
	 * The participant ID (AP-39): unique, numeric, given when the account is created and never
	 * changed. It is all SAM, CSV exports and public pages ever carry about a person.
	 */
	participantId: number;
	/**
	 * The user's own consent to a public contributor profile (AP-39): their name, email and role
	 * next to their participant ID. Off by default; a minor can never turn it on.
	 */
	publicProfile: boolean;
	authProvider: AuthProvider;
	fullName: string;
	email: string | null;
	phone: string | null;
	phoneVerified: boolean;
	avatarUrl: string | null;
	role: UserRole;
	/** Platform administrators can set up classrooms for institutions (admin-assisted setup). */
	platformAdmin: boolean;
	address: Address | null;
	onboardingCompleted: boolean;
	/** Under 18 (AP-04): contributes only while a guardian's consent is recorded. */
	minor: boolean;
	consent: ConsentStatus;
	createdAt: string;
	updatedAt: string;
}

/**
 * A guardian's consent for a minor (AP-04). `not_needed` for adults; a minor starts at
 * `pending` and can send observations only while it is `given`.
 */
export type ConsentStatus = 'not_needed' | 'pending' | 'given' | 'withdrawn';

/** Who to ask for consent: a name, and an email address or phone number. */
export interface GuardianInput {
	guardianName: string;
	guardianContact: string;
}

/**
 * How a guardian's decision reached us: their link (AP-04), or a signed paper sheet that the
 * classroom's head or a facilitator recorded (AP-38).
 */
export type ConsentMethod = 'link' | 'paper';

/** The signed-in minor's consent, as they see it. */
export interface GuardianConsent {
	status: ConsentStatus;
	method: ConsentMethod;
	guardianName: string;
	/** Empty for a paper sheet: nobody was sent a link. */
	guardianContact: string;
	requestedAt: string;
	decidedAt: string | null;
	/** The day the guardian signed the paper sheet (YYYY-MM-DD); null for a link. */
	signedOn: string | null;
	/** Who recorded the paper sheet; null for a link. */
	recordedByName: string | null;
	/** Mock only: the link the guardian would receive. The real backend never returns it. */
	devToken: string | null;
}

/** What the guardian sees when they open their link. No sign-in. */
export interface ConsentRequest {
	/** The contributor's first name only. */
	contributorName: string;
	guardianName: string;
	classroomNames: string[];
	status: ConsentStatus;
	decidedAt: string | null;
	/** Positions from the contributor's phone are rounded to this many decimal places. */
	coordinateDecimals: number;
	/** The consent text the guardian decides on, filled in. The backend sends it; the mock has none. */
	text?: ConsentSheetContent;
}

/** A Google account the demo sign-in offers (mock data source only), with what kind it is. */
export interface DemoGoogleAccount {
	sub: string;
	name: string;
	email: string;
	/** Such as "Researcher", "Platform admin" or "New account". */
	type: string;
}

export interface AuthResult {
	user: User;
	/** True when this sign-in created the account. */
	isNewUser: boolean;
}

/** An SMS one-time-code challenge (AP-01 phone sign-up, AP-02 phone verification). */
export interface PhoneChallenge {
	requestId: string;
	phone: string;
	/** ISO time after which a new code may be requested (30 s resend timer). */
	resendAvailableAt: string;
	expiresAt: string;
	/** Mock data source only: the code a real SMS gateway would have sent. */
	devCode?: string;
}

export interface ProfileInput {
	fullName: string;
	email: string;
}

/** A country's calling code, for phone numbers stored in E.164. */
export interface DialCode {
	/** ISO 3166-1 alpha-2. */
	code: string;
	name: string;
	/** With its plus, as in "+251". */
	dial: string;
}

export interface PlaceSuggestion {
	placeId: string;
	primaryText: string;
	secondaryText: string;
}

// ---- Classrooms (AP-03) -------------------------------------------------------------

export type ClassroomRole =
	| 'institution_head'
	| 'facilitator'
	| 'community_scientist'
	/** Read-only: sees the classroom's devices and readings, invited by the head. */
	| 'researcher';

interface Classroom {
	id: string;
	name: string;
	institutionName: string;
	/**
	 * Unique global classroom code, also the classroom's source identifier in SAM.
	 * Null when the viewer is contributor tier: the code is never sent to them.
	 */
	code: string | null;
	setup: 'self_service' | 'admin_assisted';
	createdAt: string;
}

export interface ClassroomSummary extends Classroom {
	/** The viewer's role; null for a platform admin who is not a member. */
	myRole: ClassroomRole | null;
	/** Whether the viewer records readings here: members other than researchers, who only read. */
	canRecord: boolean;
	memberCount: number;
}

export interface ClassroomMember {
	userId: string;
	fullName: string;
	email: string | null;
	role: ClassroomRole;
	joinedAt: string;
}

export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

export interface Invitation {
	id: string;
	classroomId: string;
	email: string;
	role: ClassroomRole;
	status: InvitationStatus;
	invitedByName: string;
	createdAt: string;
	/**
	 * Demo only: the secret part of the invite link. The link goes to the invitee by email, and
	 * the backend returns it only in demo mode.
	 */
	devToken: string | null;
}

/** A minor in a classroom and their guardian's consent (AP-38), for its head and facilitators. */
export interface MemberConsent {
	userId: string;
	fullName: string;
	status: ConsentStatus;
	/** Null while nothing was asked or recorded. */
	method: ConsentMethod | null;
	guardianName: string | null;
	signedOn: string | null;
	/** When the decision was recorded or answered. */
	decidedAt: string | null;
	recordedByName: string | null;
}

/** A paper consent sheet, as the head or a facilitator records it (AP-38). */
export interface PaperConsentInput {
	/** True for consent given, false for a withdrawal. */
	give: boolean;
	guardianName: string;
	/** The day on the sheet, YYYY-MM-DD. Not in the future. */
	signedOn: string;
	/** The consent text's version printed on the sheet; the current one when left out. */
	version?: number;
}

/** The printable consent sheet's words (AP-38), edited as content rather than code. */
export interface ConsentSheetContent {
	title: string;
	/**
	 * Paragraphs and sections may use `{classroom}`, `{institution}` and `{decimals}`, filled in
	 * for each classroom.
	 */
	intro: string;
	sections: { heading: string; body: string }[];
	/** The two boxes the guardian ticks. */
	choices: { give: string; withdraw: string };
	/** The line for the young contributor's name, filled in when the sheet is for one minor. */
	contributorField: string;
	/** Lines left blank for the guardian to fill in by hand. */
	fields: string[];
	/** For the classroom only, below the signature: how to record the sheet. */
	officeNote: string;
}

/** A classroom's printable consent sheet, with its words filled in (AP-38). */
export interface ConsentSheet {
	classroomName: string;
	institutionName: string;
	/**
	 * The consent text's version, printed on the sheet so the record names the words signed.
	 * The backend sends it; the mock has no versions.
	 */
	version?: number;
	content: ConsentSheetContent;
	/** The classroom's minors, to print a sheet with a name already on it. */
	minors: { userId: string; fullName: string }[];
}

/**
 * How a classroom shares its data and what its facilitators may do, set by its institution head
 * in Settings. The permissions follow these settings.
 */
export interface ClassroomSharing {
	/** Visitors and other classrooms see its released data; off, they see none. */
	showPublic: boolean;
	/**
	 * `manual`: data is public only once a head or facilitator releases it. `auto`: readings are
	 * released by themselves `autoReleaseDays` after they were observed.
	 */
	review: 'manual' | 'auto';
	autoReleaseDays: number;
	/** Who may release data. */
	releasers: 'head' | 'head_and_facilitators';
	/** Facilitators may invite community scientists. */
	facilitatorsInvite: boolean;
	/** Facilitators may add and edit labs, and register and remove devices. */
	facilitatorsManageDevices: boolean;
}

/** What the sharing settings change: the settings and the data terms (AP-14). */
export interface SharingInput {
	sharing: ClassroomSharing;
	terms: DataTerms;
}

/**
 * Who may do what in one classroom: the viewer's role there, the platform admin flag and the
 * classroom's sharing settings. Every page gates its features on these, never on a role.
 */
export interface ClassroomPermissions {
	/** Open the classroom and its labs in the app. */
	view: boolean;
	/** See readings still in review, and the last sync of any device. Members only. */
	seeUnreleased: boolean;
	/** Open a value's page and the classroom details page. Members only. */
	openValuePage: boolean;
	/** The classroom code and SAM source IDs. */
	seeCode: boolean;
	/** The classroom's site codes. Members only. */
	seeSiteCodes: boolean;
	seeEmails: boolean;
	/** The roles the viewer may invite. */
	invite: ClassroomRole[];
	manageMembers: boolean;
	/** Change the name, institution and photo. The code never changes. */
	edit: boolean;
	/** Change the sharing settings and data terms. */
	manageSharing: boolean;
	/** See the sharing settings, read-only without `manageSharing`. */
	viewSharing: boolean;
	/** Minors' guardian consent (AP-38). */
	manageConsent: boolean;
	manageDeviceAlerts: boolean;
	manageTypeAlerts: boolean;
	/** Add and edit labs, register and remove devices. */
	manageDevices: boolean;
	/** Connect a registered device and record readings. */
	recordReadings: boolean;
	/** Review readings in review and release them to the public. */
	releaseData: boolean;
}

/** What waits for review before it is public: counts by source. */
export interface ReleaseReview {
	/** Readings observed up to here are public; null while none are. */
	releasedThrough: string | null;
	/** Released by themselves after a delay, rather than by hand. */
	auto: boolean;
	/** The classroom shows its data to the public at all. */
	showPublic: boolean;
	/** How many readings and observations wait. */
	pending: number;
	sources: (PublicSource & { count: number; first: string; last: string })[];
}

export interface ClassroomDetail {
	classroom: ClassroomSummary;
	members: ClassroomMember[];
	/** Only for people who can manage the classroom; empty otherwise. */
	invitations: Invitation[];
	permissions: ClassroomPermissions;
	/** The sharing settings and data terms, for those who may see them; null otherwise. */
	sharing: SharingInput | null;
}

/** What the invite page shows before the user signs in. */
export interface InvitationPreview {
	id: string;
	classroomName: string;
	institutionName: string;
	role: ClassroomRole;
	email: string;
	status: InvitationStatus;
	invitedByName: string;
}

/** Everything about a classroom except its code, which is its permanent identifier. */
export interface UpdateClassroomInput {
	name: string;
	institutionName: string;
	/** The institution's description on its overview card; left out, it stays as it is. */
	history?: string;
}

/** A new photo of the host institution, or none to remove it (AP-43). */
export interface InstitutionPhotoInput {
	/** The image as a data URL (`data:image/…`), or null to remove the photo. */
	image: string | null;
	/** What the photo shows, for people who can't see it. Required with an image. */
	alt: string;
}

export interface CreateClassroomInput {
	name: string;
	institutionName: string;
	/** Only platform admins create classrooms. Creating one invites this person as its head. */
	headEmail: string;
	/** The accepted host application (AP-30) it is set up from, if any. */
	applicationId?: string;
}

// ---- Parameter registry (SAM-01, SAM-05) -------------------------------------------

/** An environmental domain's short code, e.g. `AIR` or `SOIL`. Platform admins add domains. */
export type EnvironmentalDomain = string;

/** An environmental domain in the registry (SAM-23). Shared by every classroom. */
export interface DomainDefinition {
	/** Short code, upper case, e.g. `SOIL`. Never changes once created. */
	id: EnvironmentalDomain;
	label: string;
	/** A registry icon name (see `#lib/icons.ts`), shown on tabs and cards. */
	icon: string;
	description: string;
}

export interface Parameter {
	/** Stable registry ID, e.g. `air_temperature`. */
	id: string;
	label: string;
	definition: string;
	unit: string;
	/** The domain this value shows under. Null until a platform admin maps it. */
	domain: EnvironmentalDomain | null;
	source: 'weather_station' | 'manual' | 'device';
	/** Numbers chart as trends; text values (e.g. a trend word) show as they are, times as dates. */
	valueType?: ValueType;
	/** Plausible range in `unit`, checked before a manual observation is sent. */
	min?: number;
	max?: number;
	/** Other units people may measure in, converted to `unit` before sending. */
	altUnits?: AltUnit[];
	/** For text values: the answers to pick from. */
	options?: string[];
	/**
	 * What the value means, in one plain sentence for someone without a science background
	 * (AP-07). States what is measured; never advice, never a cause.
	 */
	plain?: string;
	/** Changes smaller than this, in `unit`, read as steady: the sensor's own wobble. */
	noise?: number;
	/** How SAM gets the value: measured, derived from other values, or entered by hand. */
	calculation?: Calculation;
	/**
	 * The main chart on the value's page (AP-23): daily bars for totals such as rain, a line with
	 * each day's low to high for values such as temperature, or a plain line. Numbers only; a
	 * value without one charts as a line.
	 */
	chart?: Chart;
}

export type Chart = 'daily_bars' | 'line_band' | 'line';

export interface Calculation {
	method: 'measured' | 'derived' | 'manual';
	/** The formula for a derived value, or how a measured one is taken. */
	formula: string;
	/** Registry IDs of the values the formula uses. */
	inputs: string[];
	/** The SAM registry version that defines it, and when that version was published. */
	version: string;
	publishedAt: string;
}

/** What a platform admin sets for a value's "What it means" and "How is this calculated?". */
export interface ExplanationInput {
	plain: string;
	method: Calculation['method'];
	formula: string;
	inputs: string[];
}

/** What "How is this calculated?" shows: the calculation with its inputs named. */
export interface CalculationDetails extends Calculation {
	parameter: Pick<Parameter, 'id' | 'label' | 'unit' | 'source' | 'plain'>;
	inputDetails: Pick<Parameter, 'id' | 'label' | 'unit'>[];
}

/** `time` is a moment as Unix seconds: shown as a local date, never charted. */
export type ValueType = 'number' | 'text' | 'time';

/** Another unit for a value: `value * factor + offset` gives it in the parameter's own unit. */
export interface AltUnit {
	unit: string;
	factor: number;
	offset?: number;
}

/** One field of an observation template: a registry value, and whether it must be filled in. */
export interface TemplateField {
	parameterId: string;
	required: boolean;
}

/**
 * What a manual observation asks for, per domain (AP-16): a rain gauge reading, a coral spawning
 * check, a species sighting. A template with a device type is read off a registered device of
 * that type; one without is a field observation with no device.
 */
export interface ObservationTemplate {
	id: string;
	label: string;
	description: string;
	domain: EnvironmentalDomain | null;
	deviceType: DeviceType | null;
	fields: TemplateField[];
}

/** A kind of device and the values it is expected to send (SAM-23). Shared by every classroom. */
export interface DeviceTypeDefinition {
	/** Stable ID, e.g. `soil_sensor`. */
	id: DeviceType;
	label: string;
	description: string;
	/** Marker and chip color. */
	color: string;
	/** A registry icon name (see `#lib/icons.ts`), picked by a platform admin. */
	icon: string;
	/** Registry parameters the device sends, in display order. */
	parameterIds: string[];
	/**
	 * The values shown as tiles in "What's happening now?" when this device is picked (AP-45), in
	 * order. Set in the Registry; a subset of `parameterIds`. None shows whatever the device sends.
	 */
	tileParameterIds: string[];
	/**
	 * The numbers charted as cards under "What's happening now?" when this device is picked
	 * (AP-45), in order. Set in the Registry; a subset of `parameterIds`. None shows no cards.
	 */
	cardParameterIds: string[];
	/**
	 * Entered by hand, with no sensor: added to a lab without pairing, with a generated
	 * identifier, and recorded with "Enter measurement" instead of a sync.
	 */
	manual?: boolean;
}

/** One change to the registry, kept so stewards can see who changed what. */
export interface RegistryChange {
	id: string;
	at: string;
	byName: string;
	summary: string;
}

export interface DomainInput {
	id: string;
	label: string;
	icon: string;
	description: string;
}

/** A value a new device type sends. An ID already in the registry reuses that parameter. */
export interface ExpectedValueInput {
	id: string;
	label: string;
	unit: string;
	valueType: ValueType;
	/** Used when the value is new to the registry; existing values keep their mapping. */
	domain: EnvironmentalDomain | null;
	/** A tile in "What's happening now?" when a device of this type is picked, in row order. */
	tile?: boolean;
	/** A card under "What's happening now?" when a device of this type is picked, in row order. */
	card?: boolean;
}

export interface DeviceTypeInput {
	label: string;
	description: string;
	color: string;
	/** A registry icon name. Blank keeps the current icon, or the generic sensor for a new type. */
	icon?: string;
	/** Entered by hand, with no sensor attached. */
	manual?: boolean;
	values: ExpectedValueInput[];
}

// ---- Labs and devices (AP-05) --------------------------------------------------------

export interface GeoPoint {
	lat: number;
	lng: number;
}

export type SiteSetting = 'coastal' | 'urban' | 'rural' | 'highland' | 'forest' | 'other';

/** Onboarding questionnaire about the lab's site. */
export interface SiteProfile {
	setting: SiteSetting;
	description: string;
	researchQuestions: string[];
	/**
	 * "What it means here" (AP-23): the classroom's own two sentences on a value at this site,
	 * by registry ID. A value without one shows the registry's plain sentence.
	 */
	parameterNotes?: Record<string, string>;
}

/** A Lab in a Bag, run by a classroom. Devices are registered to it. */
export interface Lab {
	id: string;
	classroomId: string;
	name: string;
	/** Where the lab itself is, e.g. the school. */
	placeName: string;
	country: string;
	location: GeoPoint;
	siteProfile: SiteProfile;
	createdAt: string;
}

/** A device type's ID. Built in: weather_station, soil_sensor, rain_gauge, water_probe,
 * air_quality_sensor, other. Platform admins register more. */
export type DeviceType = string;

/**
 * A sensor registered to a lab. A device has no fixed position: GPS travels with each reading,
 * so the same device can report from different places over time. People are never assigned
 * to devices; access comes from classroom membership.
 */
export interface Device {
	id: string;
	labId: string;
	labName: string;
	name: string;
	type: DeviceType;
	/** Manufacturer serial or other hardware identifier. */
	identifier: string;
	/**
	 * SAM source identity: classroom code plus device identifier (SAM-06).
	 * Null when the viewer may not see the classroom code.
	 */
	samSourceId: string | null;
	registeredAt: string;
}

/**
 * Where a reading's position came from. `device`: GPS sent with the measurement.
 * `lab`: the device sent no GPS, so the lab's location stands in. It is not the device's position.
 */
export type ReadingLocationSource = 'device' | 'lab';

/** One measurement upload from a device, as stored by the backend and forwarded to SAM. */
export interface Reading {
	id: string;
	deviceId: string;
	labId: string;
	/** Every reading is tagged with the classroom that owns the device. */
	classroomId: string;
	observedAt: string;
	receivedAt: string;
	/** Values keyed by parameter ID. */
	values: Record<string, number | string>;
	location: GeoPoint;
	locationSource: ReadingLocationSource;
	/**
	 * The person who recorded it, shown only if they chose to take credit. Otherwise null and the
	 * reading is attributed to the classroom.
	 */
	creditedTo: string | null;
	/**
	 * The participant ID of whoever recorded it (AP-39), credited or not, so anyone can check it
	 * on the platform. Null only for readings a device sent on its own.
	 */
	recordedByParticipantId: number | null;
}

/** Options for recording readings. */
export interface RecordOptions {
	/** Show the recorder's name on these readings. Off unless they opt in. */
	credit: boolean;
}

/** What a device sends when it connects. */
export interface ReadingInput {
	observedAt: string;
	values: Record<string, number | string>;
	/** Null when the device has no GPS fix or no GPS at all. */
	location: GeoPoint | null;
}

/** A manual observation, as sent from the guided form. Values are in each parameter's own unit. */
export interface ObservationInput {
	templateId: string;
	labId: string;
	/** The registered device it was read from. Null for a field observation. */
	deviceId: string | null;
	observedAt: string;
	values: Record<string, number | string>;
	/** From the phone's GPS. Null when there is no fix: the lab's location stands in. */
	location: GeoPoint | null;
}

/**
 * A stored manual observation. One read off a device is also one of that device's readings;
 * a field observation is sent to SAM under the classroom.
 */
export interface Observation extends Omit<Reading, 'deviceId'> {
	templateId: string;
	deviceId: string | null;
}

/**
 * Something wrong with the device's clock, found when a batch is synced: the clock was more than
 * a few minutes off the server's, or the observation is dated after the device sent it.
 */
export type ClockFlag = 'device_clock_off' | 'observed_after_sent';

/** One observation saved on the device, sent in a sync batch. */
export interface SyncRecord {
	/** Made on the device when the observation was saved; a retry sends the same one. */
	clientId: string;
	observation: ObservationInput;
	credit: boolean;
}

/** Observations saved offline, sent together once the device is back online. */
export interface SyncBatch {
	/** The device clock when the batch was sent, so the server can check it. */
	sentAt: string;
	records: SyncRecord[];
}

/**
 * `stored`: new. `duplicate`: already stored from an earlier attempt, returned as it was.
 * `rejected`: not stored; `error` says why.
 */
export type SyncOutcome = 'stored' | 'duplicate' | 'rejected';

export interface SyncRecordResult {
	clientId: string;
	outcome: SyncOutcome;
	observation: Observation | null;
	error: string | null;
	/** Field-level messages when rejected, keyed by input name. */
	fields: Record<string, string>;
	clockFlags: ClockFlag[];
}

export interface SyncBatchResult {
	receivedAt: string;
	/** Server clock minus the device clock when the batch arrived, in ms. */
	clockOffsetMs: number;
	/** One per record, in the batch's order. */
	results: SyncRecordResult[];
}

/** A lab the user may record in, with its registered devices. */
export interface ObservationTarget {
	lab: Lab;
	classroomName: string;
	devices: Device[];
}

export interface LabDetail {
	lab: Lab;
	classroomName: string;
	devices: Device[];
	/** Recent readings from this lab's devices, newest first. */
	readings: Reading[];
	/** Field observations (no device) recorded in this lab, newest first. */
	observations: Observation[];
	/** Heads and facilitators can register devices and edit the lab. */
	canManage: boolean;
	/** Can connect a registered device and record its readings (also community scientists). */
	canRecord: boolean;
}

export interface CreateLabInput {
	name: string;
	placeName: string;
	country: string;
	location: GeoPoint;
	siteProfile: SiteProfile;
}

/** Registration identifies the device only. Location arrives later, with its readings. */
export interface RegisterDeviceInput {
	name: string;
	type: DeviceType;
	identifier: string;
}

/** A condition in a device's latest reading that crosses a threshold. */
export interface DeviceAlert {
	parameterId: string;
	level: 'caution' | 'warning';
	title: string;
	message: string;
}

// ---- Alert levels (AP-08) ------------------------------------------------------------

export type AlertLevel = DeviceAlert['level'];
export type AlertDirection = 'above' | 'below';

/**
 * One alert level on one parameter: a value above (or below) `value`, in the parameter's own
 * unit, raises an alert. The same levels are the thresholds the dashboard shows.
 */
export interface AlertRule {
	id: string;
	parameterId: string;
	direction: AlertDirection;
	value: number;
	level: AlertLevel;
	/** Short name on the alert, e.g. `Very high UV`. States the reading; gives no advice. */
	title: string;
	/** Off keeps the rule without raising it. */
	enabled: boolean;
}

export type AlertRuleInput = Omit<AlertRule, 'id'>;

/**
 * Where a rule applies: one device, or every device of a sensor type in a classroom. For each
 * parameter, a device's own rules win over its type's, and those over the platform defaults.
 */
export type AlertScope = 'device' | 'type';

/** A rule in force for one device, with the layer it comes from. */
export interface EffectiveAlertRule extends AlertRule {
	source: AlertScope | 'default';
	/** Who last changed a device or type rule, and when. */
	updatedBy: string | null;
	updatedAt: string | null;
}

export interface DeviceAlerts {
	deviceId: string;
	deviceName: string;
	deviceType: DeviceType;
	classroomName: string;
	rules: EffectiveAlertRule[];
	/** Heads and facilitators set one device's levels. */
	canEditDevice: boolean;
	/** Only the institution head sets the classroom's levels for a sensor type. */
	canEditType: boolean;
}

/** The latest reading of one device in a classroom the user belongs to. */
export interface CurrentConditions {
	device: Device;
	classroomName: string;
	reading: Reading;
	/** Active alerts from the latest reading. Empty for older readings. */
	alerts: DeviceAlert[];
}

/**
 * The terms attached to a classroom's data in SAM (AP-14). Every export of it carries them, so
 * the data keeps its licence, credit and restrictions once it leaves the dashboard.
 */
export interface DataTerms {
	/** Licence name, e.g. "CC BY 4.0". */
	licence: string;
	licenceUrl: string | null;
	/** How to credit the data in a paper, poster or report. */
	attribution: string;
	/** Limits on use or sharing; empty when there are none. */
	restrictions: string[];
	/** Positions are rounded to this many decimal places before they leave SAM; null for full. */
	coordinateDecimals: number | null;
}

/** Columns the raw data table sorts by. */
export type RawSortKey = 'time' | 'parameter' | 'source' | 'site';

/** What to browse or export from one classroom. Unset filters include everything. */
export interface RawQuery {
	classroomId: string;
	/** First day included, `YYYY-MM-DD` in UTC. */
	from?: string;
	/** Last day included, `YYYY-MM-DD` in UTC. */
	to?: string;
	parameterId?: string;
	/** A device ID, or `field` for field observations. */
	sourceId?: string;
	labId?: string;
	sort?: RawSortKey;
	order?: 'asc' | 'desc';
}

/** One value of one reading or field observation, as SAM's export service returns it. */
export interface RawRow {
	/** The reading's ID plus the parameter ID: unique per row. */
	id: string;
	observedAt: string;
	receivedAt: string;
	parameterId: string;
	value: number | string;
	sourceId: string;
	sourceName: string;
	sourceKind: 'device' | 'field';
	labId: string;
	siteName: string;
	location: GeoPoint;
	locationSource: ReadingLocationSource;
	/**
	 * The participant ID of whoever recorded the value (AP-39); null only for readings a device
	 * sent on its own. SAM holds only the ID; names stay with the Da Grouper School platform.
	 */
	contributorId: number | null;
}

/** Which page of raw values to fetch: `page` counts from 1. */
export interface RawPaging {
	page: number;
	pageSize: number;
}

/** A page of raw values from one classroom, with the filters it can offer and its terms. */
export interface RawPage {
	classroomId: string;
	classroomName: string;
	rows: RawRow[];
	/** Rows matching the filters, across every page. */
	total: number;
	/** The page these rows are, from 1, and how many rows a page holds. */
	page: number;
	pageSize: number;
	terms: DataTerms;
	options: {
		parameterIds: string[];
		sources: { id: string; name: string; kind: RawRow['sourceKind'] }[];
		sites: { id: string; name: string }[];
		/**
		 * The first and last day (UTC, YYYY-MM-DD) of the values the other filters match, whatever
		 * the dates asked: what the date filters show until one is picked. Null with no values.
		 */
		days: { first: string; last: string } | null;
	};
}

/** A CSV file from SAM's export service, ready to save. */
export interface CsvExport {
	filename: string;
	content: string;
	rows: number;
}

/** A top-level section of the public site (AP-20). `href` is null until it is built. */
export interface SiteSection {
	id: string;
	label: string;
	description: string;
	href: string | null;
}

/** A Global Classroom's stage on the way to operating, e.g. pilot. */
export interface ClassroomStage {
	id: string;
	label: string;
	description: string;
	/** Marker and badge color, as a CSS color. */
	color: string;
}

/** The public site's words and structure, edited as content rather than code. */
export interface SiteContent {
	hero: { eyebrow: string; title: string; body: string };
	/** Footer line naming the programme. */
	programme: string;
	sections: SiteSection[];
	/** Footer links: data terms, privacy and consent, safeguarding. */
	policies: SiteSection[];
	stages: ClassroomStage[];
	/** The regions classrooms are grouped by in the directory (AP-28), in display order. */
	regions: { id: string; label: string }[];
	languages: { code: string; label: string; ready: boolean }[];
	/** True while the data shown is sample data: every page that shows it says so. */
	sampleData: boolean;
	/** The "Host a Global Classroom" application (AP-30): its words. */
	hosting: { title: string; intro: string; submitted: string };
	/** The "Join this classroom" box on a classroom profile (AP-29). */
	joinClassroom: { title: string; body: string; action: string };
	/** The printable guardian consent sheet (AP-38). */
	consentSheet: ConsentSheetContent;
}

/** Where a classroom's released data stands. */
export type ReviewState = 'released' | 'in_review' | 'not_released';

/**
 * The shared core readings of one classroom (AP-20), from released data only. Null means no
 * released data for it: shown as "no data", never as zero.
 */
export interface CoreReadings {
	/** The day the rain values count, `YYYY-MM-DD` in UTC: the latest released reading's day. */
	day: string | null;
	rainToday: number | null;
	rainLast7Days: number | null;
	/** Days of the seven with a rain total; under 7 means the total is partial. */
	rainDays: number;
	airTemperature: number | null;
	/** When the latest released reading reached the platform. */
	lastSync: string | null;
	review: ReviewState;
}

/** One core reading's detail on a station page (AP-22). */
export interface StationCoreItem {
	review: ReviewState;
	/** Sources with a value on the core day. */
	sources: number;
	/** How far apart those sources are, in the reading's unit; null with fewer than two. */
	spread: number | null;
}

/** One day of a classroom's rain (AP-23). */
export interface StationRainDay {
	/** `YYYY-MM-DD`, UTC. */
	day: string;
	/** The day's total; null when no source reported. */
	value: number | null;
	/** The total is the manual gauge's, the reference; false when it is another source's. */
	reference: boolean;
	/** The sources are further apart than the protocol allows, so the day goes to review. */
	flagged: boolean;
}

/** The station page's detail on the core readings: review state, sources and today's range. */
export interface StationCore {
	rain: StationCoreItem & {
		/** Each source's total on the core day, the reference gauge first. */
		bySource: { sourceId: string; name: string | null; value: number; reference: boolean }[];
		/** How far apart sources may be, in mm, from the classroom's protocol. */
		tolerance: number;
		/** The 7 days up to the core day, oldest first. */
		week: StationRainDay[];
	};
	temperature: StationCoreItem & {
		low: number | null;
		high: number | null;
		/** The lowest and highest of the last 30 days. */
		monthLow: number | null;
		monthHigh: number | null;
	};
}

/** A classroom as the public sees it: no code, no members, positions rounded. */
export interface PublicClassroom {
	id: string;
	name: string;
	/** The host institution: null until a signed host agreement exists. */
	institutionName: string | null;
	/** Where its first lab is, rounded; null before it has a lab. */
	placeName: string | null;
	country: string | null;
	location: GeoPoint | null;
	stageId: string;
	/** Its region in `SiteContent.regions`; null until one is set. */
	regionId: string | null;
	/** What it studies: its labs' research questions. */
	themes: string[];
	core: CoreReadings;
}

/** Where a public value came from: a device by its name, or the classroom's field observations. */
export interface PublicSource {
	id: string;
	/** The device's name; null for field observations. */
	name: string | null;
	kind: 'device' | 'field';
	/** The device type's registry colour, so a value shows which sensor it came from. */
	color?: string;
}

/** The latest released value of one parameter from one source. */
export interface PublicValue {
	parameterId: string;
	value: number | string;
	observedAt: string;
	source: PublicSource;
	/**
	 * The last reading of each of the seven days up to this one, oldest first, for a sparkline.
	 * Null for a day with no reading; empty for values that are not numbers.
	 */
	last7Days: (number | null)[];
}

/** One domain's card on a station overview; `domain` null for values with no domain yet. */
export interface PublicDomainCard {
	domain: Pick<DomainDefinition, 'id' | 'label' | 'icon' | 'description'> | null;
	values: PublicValue[];
}

/** How much of the month one domain's protocol has received (AP-22). */
export interface DomainCompleteness {
	domain: Pick<DomainDefinition, 'id' | 'label' | 'icon'> | null;
	/** Expected slots (hours, days or weeks) that have a reading. */
	received: number;
	expected: number;
	/** Each day of the month so far, for values read daily or faster. Gaps stay gaps. */
	days: { day: string; status: 'complete' | 'partial' | 'missing' }[];
}

/** A classroom's station overview for visitors (AP-21): released data only. */
export interface PublicStation {
	content: SiteContent;
	classroom: PublicClassroom;
	units: PublicHome['units'];
	/** Registry entries for every parameter shown, by ID. */
	parameters: Parameter[];
	domains: PublicDomainCard[];
	/** Review state, sources and today's range behind the core readings (AP-22). */
	core: StationCore;
	/**
	 * "How complete is this month?": the month of the latest released reading, against the
	 * classroom's protocol. Null with no released data or no protocol.
	 */
	completeness: { month: string; domains: DomainCompleteness[] } | null;
	/** The classroom's site codes. Members only; empty for everyone else. */
	siteCodes: string[];
	/** What the viewer may do here. Members also get values still in review. */
	can: ClassroomPermissions;
	/** The classroom shows its data to the public. Off, visitors see its devices with no values. */
	shared: boolean;
	/** Every public classroom with a lab, for the location tabs and the globe (AP-43). */
	places: Pick<
		PublicClassroom,
		'id' | 'name' | 'placeName' | 'country' | 'location' | 'stageId' | 'regionId'
	>[];
	/** "What's happening now?" (AP-43): one tile per configured value. */
	now: NowTile[];
	/**
	 * Every device registered to the classroom, for the device picker on "What's happening now?"
	 * (AP-45). Each has its own tiles and cards from the values the viewer may see; a device with
	 * none still lists its registry values, with no data.
	 */
	devices: PublicDevice[];
	institution: InstitutionOverview | null;
}

/** A device on a public classroom page, with its registry colour and icon (AP-45). */
export interface PublicDevice {
	id: string;
	name: string;
	type: DeviceType;
	/** From the registry's device types. */
	color: string;
	icon: string;
	tiles: NowTile[];
	/** Its card values from the Registry, charted under "What's happening now?". */
	summary: DeviceSummaryCard[];
}

/**
 * One card value of a device over its last 7 days (AP-45): the newest value, the last value
 * of each day, and today's and the week's range. Days without a reading stay empty.
 */
export interface DeviceSummaryCard {
	id: string;
	label: string;
	unit: string;
	/** The value's domain icon from the registry, when it has a domain. */
	icon: string | null;
	latest: number | null;
	observedAt: string | null;
	/**
	 * Seven days up to the newest reading, oldest first: each day's last reading (a day's total
	 * for an accumulation), and its low and high.
	 */
	week: { day: string; value: number | null; low: number | null; high: number | null }[];
	/** The value's chart kind from the registry (AP-23), which sets how its week is drawn. */
	chart: Chart;
	/** Where the value stands in review (AP-20). */
	review: ReviewState;
	todayLow: number | null;
	todayHigh: number | null;
	weekLow: number | null;
	weekHigh: number | null;
}

/**
 * The institution overview card (AP-43): who runs a classroom and what its community does.
 * Null on a page while the host agreement is unsigned, or with no photo and no history.
 */
export interface InstitutionOverview extends InstitutionInfo {
	name: string;
	/** The classroom's published (rounded) position; null before it has a lab. */
	location: GeoPoint | null;
	/** Kinds of device in its Lab in a Bag, with the registry's label, icon and colour. */
	deviceTypes: InstitutionDeviceType[];
}

/** A kind of device on the institution card, shown with its registry icon and colour. */
export interface InstitutionDeviceType {
	id: DeviceType;
	label: string;
	icon: string;
	color: string;
}

/** One tile of "What's happening now?" (AP-43), from the latest released reading. */
export interface NowTile {
	id: string;
	label: string;
	icon: string;
	/** The parameter shown; null when none of the tile's parameters has released data. */
	parameterId: string | null;
	value: number | string | null;
	unit: string;
	/** A plain line under the value, such as "Feels like 28.8°C"; null when there is none. */
	caption: string | null;
	observedAt: string | null;
	/** The 24 hours up to `observedAt`, one value an hour, oldest first; empty without data. */
	last24Hours: (number | null)[];
	/** Which way the value went over those 24 hours (AP-07); null with fewer than two readings. */
	trend: NowTileTrend | null;
}

/** A tile's trend: a short label under the value, and the full sentence for its tooltip. */
export interface NowTileTrend {
	direction: 'rising' | 'steady' | 'falling';
	/** `Rising` */
	label: string;
	/** `Rising, up 2.1 °C over 7 hours` */
	text: string;
}

/** Which values "What's happening now?" shows, in order (AP-43). Configuration, not code. */
export interface NowTileConfig {
	id: string;
	label: string;
	/** A registry icon name. */
	icon: string;
	/** Candidates, best first: the first with released data is shown. */
	parameterIds: string[];
	/**
	 * The line under the value. `{value}` is the caption parameter's value with its unit, or as
	 * a compass point ("east-southeast") when `format` is `compass`.
	 */
	caption?: { parameterIds: string[]; text: string; format?: 'compass' };
	/** Shown instead of the caption when the value is zero, such as "No rain today". */
	zeroText?: string;
	/**
	 * Take the value from the classroom's core readings instead, so the tile matches the core
	 * strip (rain is the gauge's day total, not one source's latest reading).
	 */
	core?: {
		value: 'rainToday' | 'airTemperature';
		caption?: { value: 'rainLast7Days'; text: string };
	};
}

/** One parameter of one classroom for visitors (AP-23): its meaning and released values. */
export interface PublicParameterPage {
	content: SiteContent;
	classroom: PublicClassroom;
	parameter: Parameter;
	domain: Pick<DomainDefinition, 'id' | 'label' | 'icon'> | null;
	/** "What it means here": the classroom's own note, or null to use the registry's. */
	note: string | null;
	/**
	 * One series per source, oldest first. For rain, every source of the day's rain shows
	 * together, each with the registry value it reports (a gauge and a station differ).
	 */
	series: PublicParameterSeries[];
	/**
	 * Rain only: the manual gauge every other source is checked against, and how far apart
	 * the protocol lets them be, in the parameter's unit. Null for other values.
	 */
	rain: { referenceSourceId: string | null; tolerance: number } | null;
	/** Values observed after this are still in review and not shown. */
	releasedThrough: string | null;
	/** Some readings of this value wait for review. */
	inReview: boolean;
	/** Other public classrooms with released values of this one, to compare with. */
	compare: Pick<PublicClassroom, 'id' | 'name' | 'placeName' | 'country'>[];
	/** Kinds of device behind the values, by registry label. */
	deviceTypes: string[];
	/** The classroom's licence and attribution, written into every downloaded row. */
	terms: Pick<DataTerms, 'licence' | 'licenceUrl' | 'attribution' | 'restrictions'>;
	member: boolean;
}

export interface PublicParameterSeries {
	source: PublicSource;
	/** The registry value this source reports; differs from the page's for other rain sources. */
	parameterId: string;
	points: { observedAt: string; value: number | string }[];
}

/** A site where a research project measures (from LP-14 proposals). */
export interface ProjectSite {
	code: string;
	name: string;
	ecosystem: string;
	/** Registry parameters measured there. */
	parameterIds: string[];
	/** How often, e.g. "Daily". */
	frequency: string;
	/** The same as a rate the app can count: 24 is hourly, 1 daily, 1/7 weekly. */
	readingsPerDay: number;
	yearsPlanned: number;
}

export interface ResearchProject {
	id: string;
	title: string;
	question: string;
	sites: ProjectSite[];
}

/** A session on the classroom's calendar (LP-06). */
export interface ClassroomSession {
	id: string;
	title: string;
	startsAt: string;
	place: string;
}

/** What a classroom says about itself on its public profile (AP-29). */
/**
 * The host institution as a classroom presents it (AP-43): a photo and a short history. Edited
 * by the institution head; collected first in the host application (AP-40).
 */
export interface InstitutionInfo {
	/** Null until a photo is added: pages show a placeholder. */
	photoUrl: string | null;
	/** What the photo shows, for people who can't see it. */
	photoAlt: string;
	/** A short history: who they are and what the community does here. */
	history: string;
	/** A partner or hub organisation it works with, if any. */
	hub: string | null;
	/** Opened by "Learn more"; null hides the button. */
	website: string | null;
}

export interface ClassroomProfile {
	/** Country or area code, e.g. `ET-AA`. */
	areaCode: string;
	language: string;
	/** Who the learners are and which ecosystems they study. */
	description: string;
	ecosystems: string[];
	hostAgreementSigned: boolean;
	projects: ResearchProject[];
	sessions: ClassroomSession[];
	/** Who looks after the Lab in a Bag. Shown to members only. */
	custodianRole: ClassroomRole;
	institution: InstitutionInfo;
}

/** One kind of device in a classroom's Lab in a Bag, from its registered devices. */
export interface KitItem {
	deviceType: Pick<DeviceTypeDefinition, 'id' | 'label' | 'icon'>;
	count: number;
	/** What it measures: its domains by label, then any values with no domain yet. */
	measures: string[];
	/** Serials of the devices. Members only: empty for everyone else. */
	serials: string[];
}

/** A classroom's public profile (AP-29). */
export interface PublicClassroomProfile {
	content: SiteContent;
	classroom: PublicClassroom;
	profile: Pick<ClassroomProfile, 'areaCode' | 'language' | 'description' | 'ecosystems'>;
	/** Projects with each site's readings as registry labels. */
	projects: (Omit<ResearchProject, 'sites'> & {
		sites: (Omit<ProjectSite, 'parameterIds'> & { readings: string[] })[];
	})[];
	kit: KitItem[];
	/** Members only; null for everyone else. */
	custodianRole: ClassroomRole | null;
	/** Upcoming sessions, soonest first. */
	sessions: ClassroomSession[];
	/** People who opted in to credit, by name; everyone else only counted. Minors are never named. */
	/**
	 * Everyone who recorded released data, by participant ID (AP-39), each linking to their
	 * contributor page. The name shows only for those with a public profile.
	 */
	contributors: { participantId: number; name: string | null }[];
	member: boolean;
	/** The viewer can manage the classroom: show "Manage classroom". */
	canManage: boolean;
	institution: InstitutionOverview | null;
}

export interface PublicHome {
	content: SiteContent;
	classrooms: PublicClassroom[];
	/** Units of the core readings, from the registry. */
	units: { rain: string; temperature: string };
}

// ---- Hosting a Global Classroom (AP-30) ---------------------------------------------

/** A readiness question, from configuration. */
export interface HostQuestion {
	id: string;
	label: string;
	/** Shown under the question. */
	help: string;
	kind: 'yes_no' | 'number' | 'text';
	required: boolean;
}

export interface HostApplicationInput {
	institutionName: string;
	contactName: string;
	contactRole: string;
	contactEmail: string;
	/** Optional. */
	contactPhone: string;
	/** Answers by question ID: `yes`/`no`, a number or text, as entered. */
	answers: Record<string, string>;
	site: {
		placeName: string;
		country: string;
		ecosystems: string[];
		/** Who the learners would be. */
		learners: string;
		/** What the classroom wants to study. */
		studyGoals: string;
	};
}

export type HostApplicationStatus = 'submitted' | 'accepted' | 'declined';

export interface HostApplication extends HostApplicationInput {
	id: string;
	status: HostApplicationStatus;
	submittedAt: string;
	decidedAt: string | null;
	/** The classroom created from it, once there is one. */
	classroomId: string | null;
}

/** What the applicant gets back: the application and the secret part of its status link. */
export interface HostApplicationReceipt {
	application: HostApplication;
	/**
	 * Demo only: the secret part of the status link. The link goes to the applicant by email, and
	 * the backend returns it only in demo mode.
	 */
	devToken: string | null;
}

// ---- Contributors (AP-39) ------------------------------------------------------------

/** One released value a contributor recorded. */
export interface PublicContribution {
	classroomId: string;
	classroomName: string;
	parameterId: string;
	parameterLabel: string;
	unit: string;
	valueType?: ValueType;
	value: number | string;
	observedAt: string;
}

/**
 * A contributor's page, found by participant ID (AP-39): the released values they recorded. Who
 * they are shows only when they consented to a public profile in Settings.
 */
export interface PublicContributor {
	content: SiteContent;
	participantId: number;
	/** Who they are, only when they turned on their public profile. */
	profile: Pick<User, 'fullName' | 'email' | 'role' | 'avatarUrl'> | null;
	/** Badges they earned, only with a public profile (never for a minor). */
	badges: ProfileBadge[];
	classrooms: { id: string; name: string }[];
	/** Every released value they recorded. */
	total: number;
	/** The latest of them, newest first. */
	recent: PublicContribution[];
}

/**
 * Where a badge comes from. `required`: a platform module everyone must pass to become a community
 * scientist (Science, Measurements). `classroom`: one classroom's own module, which that classroom
 * may require of its contributors. `achievement`: a milestone such as a streak.
 */
export type BadgeKind = 'required' | 'classroom' | 'achievement';

/** A badge earned in Learn. Badges are content set up by admins, not code. */
export interface BadgeDefinition {
	id: string;
	name: string;
	description: string;
	/** A registry or UI icon name. */
	icon: string;
	/** Medal color, as a CSS color. */
	color: string;
	kind: BadgeKind;
	/** The classroom whose module awards it; null for platform badges. */
	classroomId: string | null;
	/** A classroom badge its classroom requires of every contributor. */
	requiredByClassroom: boolean;
}

/**
 * A badge as a person's profile shows it. Badges belong to the person, not a classroom, so they
 * carry over when the person joins another classroom.
 */
export interface ProfileBadge extends BadgeDefinition {
	/** When they earned it; null while still to earn. */
	earnedAt: string | null;
	/** The awarding classroom's name, for a classroom badge. */
	classroomName: string | null;
}

// ---- As the backend sends them ------------------------------------------------------------

/**
 * The site content the backend keeps: its stages and regions. The site's words stay in the front
 * end, which adds them (`withSiteWords`).
 */
export type BackendSiteContent = Pick<SiteContent, 'stages' | 'regions'>;

/** The public home as the backend sends it, with the site content it keeps. */
export interface BackendPublicHome extends Omit<PublicHome, 'content'> {
	content: BackendSiteContent;
}

/** A station page as the backend sends it, with the site content it keeps. */
export interface BackendPublicStation extends Omit<PublicStation, 'content'> {
	content: BackendSiteContent;
}

/** A parameter page as the backend sends it, with the site content it keeps. */
export interface BackendPublicParameterPage extends Omit<PublicParameterPage, 'content'> {
	content: BackendSiteContent;
}

/** A classroom profile as the backend sends it, with the site content it keeps. */
export interface BackendPublicClassroomProfile extends Omit<PublicClassroomProfile, 'content'> {
	content: BackendSiteContent;
}

/** A guardian's link as the backend sends it: with the consent text and its version. */
export interface BackendConsentRequest extends ConsentRequest {
	/** The consent text's version, which a decision names. */
	version: number;
	text: ConsentSheetContent;
}

/** A guardian's decision, naming the version of the consent text the link showed. */
export interface ConsentDecision {
	give: boolean;
	/** The consent text's version the page showed. */
	version: number;
}

/** The printable sheet as the backend sends it, with the consent text's version printed on it. */
export interface BackendConsentSheet extends ConsentSheet {
	/** The consent text's version, printed on the sheet and named when it is recorded. */
	version: number;
}
