// The walk the Postman collection makes, in order: one step per request.
//
// A step names its operation (`op`, the operationId) and who sends it (`as`,
// a person signed in earlier; none for a visitor). `params` fill the path,
// `query` and `body` the rest; `{{name}}` is a value an earlier step saved.
// `expect` is the status it must answer (200 unless given); `save` keeps
// values from the answer, each a JavaScript expression over `json`;
// `session` keeps the session cookie it sets for that person; `check` is an
// expression that must be true. `retry` sends it again while SAM has not
// caught up yet, and `until` while an expression is false
// (build.mjs, testScript).
//
// It runs on the stack `make up` seeds with the demo data (cmd/dgs-demo),
// and makes what it changes under names of its own run, so it passes again
// on the same stack.

/** Signs a demo person in by their Google subject, in demo mode. */
const signIn = (who, sub) => ({
	name: `sign in as ${who}`,
	op: 'auth.signInWithGoogle',
	body: { idToken: sub },
	session: who
});

const rule = (title, value) => ({
	parameterId: 'air_temperature',
	direction: 'above',
	value,
	level: 'warning',
	title,
	enabled: true
});

const site = {
	name: 'Postman garden {{run}}',
	placeName: 'Trinity School, Addis Ababa',
	country: 'Ethiopia',
	location: { lat: 9.03, lng: 38.757 },
	siteProfile: {
		setting: 'urban',
		description: 'A garden the end-to-end checks make.',
		researchQuestions: ['How warm is it?']
	}
};

/** A 1×1 PNG. */
const pixel =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const steps = [
	// Visitors.
	{ op: 'auth.demoGoogleAccounts', check: 'json.some((a) => a.sub === "demo-amina")' },
	{ op: 'publicSite.home' },
	{ op: 'publicSite.content' },
	{ op: 'places.dialCodes' },
	{ op: 'hosting.questions' },

	// The demo people.
	signIn('admin', 'demo-amina'),
	signIn('tesfaye', 'demo-tesfaye'),
	signIn('abel', 'demo-abel'),
	signIn('keisha', 'demo-keisha'),
	signIn('newcomer', 'demo-new'),
	{ op: 'auth.getCurrentUser', as: 'admin', check: 'json.platformAdmin === true' },
	{ op: 'auth.getCurrentUser', name: "Abel's participant ID", as: 'abel', save: { abelParticipant: 'String(json.participantId)' } },

	// The public pages of a seeded classroom that shows its data.
	{
		op: 'classrooms.listMine',
		as: 'tesfaye',
		save: { trinityId: 'json.find((c) => c.name === "Trinity Lab Classroom").id' }
	},
	{ op: 'publicSite.station', params: { classroomId: '{{trinityId}}' } },
	{ op: 'publicSite.parameter', params: { classroomId: '{{trinityId}}', parameterId: 'air_temperature' } },
	{ op: 'publicSite.profile', params: { classroomId: '{{trinityId}}' } },
	{
		op: 'labs.manualRecords',
		as: 'tesfaye',
		params: { classroomId: '{{trinityId}}' },
		query: { limit: 50 },
		check: 'json.length > 0 && json.every((r) => r.sourceKind === "field" || r.sourceName.includes("gauge"))'
	},
	{
		op: 'publicSite.contributor',
		params: { participantId: '{{abelParticipant}}' },
		check: 'json.badges.length > 0 && json.badges.every((b) => b.earnedAt)'
	},
	{ op: 'profile.badges', name: "Abel's badges", as: 'abel', check: 'json.some((b) => b.earnedAt) && json.some((b) => !b.earnedAt)' },

	// Platform configuration.
	{ op: 'admin.listConsentTexts', as: 'admin', save: { consentVersion: 'json[0].version' } },
	{ op: 'admin.getConsentText', as: 'admin', params: { version: '{{consentVersion}}' }, save: { consentTexts: 'json.texts' } },
	{
		op: 'admin.publishConsentText',
		as: 'admin',
		body: '{{consentTexts}}',
		save: { consentVersion: 'json.version' }
	},
	{ op: 'admin.listStages', as: 'admin' },
	{
		op: 'admin.putStage',
		as: 'admin',
		params: { stageId: 'pm_{{run}}' },
		body: { label: 'Postman {{run}}', description: 'Made by the end-to-end checks.', color: '#a77bf3', position: 9 }
	},
	{ op: 'admin.deleteStage', as: 'admin', params: { stageId: 'pm_{{run}}' }, expect: 204 },
	{ op: 'admin.listRegions', as: 'admin' },
	{ op: 'admin.putRegion', as: 'admin', params: { regionId: 'pm_{{run}}' }, body: { label: 'Postman {{run}}', position: 9 } },
	{ op: 'admin.deleteRegion', as: 'admin', params: { regionId: 'pm_{{run}}' }, expect: 204 },
	{ op: 'admin.listHostQuestions', as: 'admin' },
	{
		op: 'admin.putHostQuestion',
		as: 'admin',
		params: { questionId: 'pm_{{run}}' },
		body: { label: 'Postman {{run}}', help: '', kind: 'text', required: false, position: 9 }
	},
	{ op: 'admin.retireHostQuestion', as: 'admin', params: { questionId: 'pm_{{run}}' } },
	{
		op: 'admin.listSettings',
		as: 'admin',
		save: { privacy: 'json.find((s) => s.key === "privacy").value' }
	},
	{ op: 'admin.putSetting', as: 'admin', params: { key: 'privacy' }, body: '{{privacy}}' },
	{ op: 'admin.listConfigurationChanges', as: 'admin' },

	// The registry.
	{ op: 'registry.listParameters', as: 'newcomer' },
	{ op: 'registry.listDomains', as: 'newcomer' },
	{ op: 'registry.listDeviceTypes', as: 'newcomer' },
	{ op: 'registry.listObservationTemplates', as: 'newcomer' },
	{ op: 'registry.getCalculation', as: 'newcomer', params: { parameterId: 'dew_point' } },
	{
		op: 'registry.createDomain',
		as: 'admin',
		body: { id: 'pm_{{run}}', label: 'Postman {{run}}', icon: 'waves', description: 'Made by the end-to-end checks.' },
		save: { domainId: 'json.id' }
	},
	{
		op: 'registry.updateDomain',
		as: 'admin',
		params: { domainId: '{{domainId}}' },
		body: { label: 'Postman {{run}}', icon: 'waves', description: 'Changed by the end-to-end checks.' }
	},
	{
		op: 'registry.createDeviceType',
		as: 'admin',
		body: {
			label: 'Postman probe {{run}}',
			description: 'Made by the end-to-end checks.',
			color: '#a77bf3',
			values: [{ id: 'pm_{{run}}', label: 'Postman value', unit: '%', valueType: 'number', domain: 'AIR', tile: true }]
		},
		save: { deviceTypeId: 'json.id' }
	},
	{
		op: 'registry.updateDeviceType',
		as: 'admin',
		params: { deviceTypeId: '{{deviceTypeId}}' },
		body: {
			label: 'Postman probe {{run}}',
			description: 'Changed by the end-to-end checks.',
			color: '#a77bf3',
			values: [{ id: 'pm_{{run}}', label: 'Postman value', unit: '%', valueType: 'number', domain: 'AIR', tile: true }]
		}
	},
	{ op: 'registry.deleteDomain', as: 'admin', params: { domainId: '{{domainId}}' }, expect: 204 },
	{
		op: 'registry.listParameters',
		name: "UV's domain",
		as: 'admin',
		save: { uvDomain: 'JSON.stringify(json.find((p) => p.id === "uv").domain)' }
	},
	{ op: 'registry.mapParameter', as: 'admin', params: { parameterId: 'uv' }, body: '{ "domain": {{uvDomain}} }' },
	{ op: 'registry.chartParameter', as: 'admin', params: { parameterId: 'uv' }, body: { chart: 'line' } },
	{
		op: 'registry.explainParameter',
		as: 'admin',
		params: { parameterId: 'uv' },
		body: { plain: 'How strong the sun is.', method: 'measured', formula: 'Read from the station UV sensor.', inputs: [] }
	},
	{ op: 'registry.listAlertDefaults', as: 'admin' },
	{
		op: 'registry.createAlertDefault',
		as: 'admin',
		body: rule('Postman {{run}}', 50),
		save: { defaultRuleId: 'json.find((r) => r.title === "Postman " + pm.collectionVariables.get("run")).id' }
	},
	{ op: 'registry.updateAlertDefault', as: 'admin', params: { ruleId: '{{defaultRuleId}}' }, body: rule('Postman {{run}}', 51) },
	{ op: 'registry.deleteAlertDefault', as: 'admin', params: { ruleId: '{{defaultRuleId}}' } },
	{ op: 'registry.listChanges', as: 'admin' },

	// A host application, accepted, becomes a classroom headed by the newcomer.
	{
		op: 'hosting.apply',
		body: {
			institutionName: 'Postman School {{run}}',
			contactName: 'Sam Newcomer',
			contactRole: 'Science teacher',
			contactEmail: 'sam@example.test',
			contactPhone: '+251911000099',
			answers: { storage: 'yes', lead: 'yes', connection: 'no', learners: '40' },
			site: { placeName: 'Addis Ababa', country: 'Ethiopia', ecosystems: ['highland'], learners: 'Grade 9', studyGoals: 'Rain.' }
		},
		save: { applicationId: 'json.application.id', applicationToken: 'json.devToken' }
	},
	{ op: 'hosting.status', params: { token: '{{applicationToken}}' } },
	{ op: 'hosting.list', as: 'admin' },
	{ op: 'hosting.decide', as: 'admin', params: { applicationId: '{{applicationId}}' }, body: { accept: true } },
	{
		op: 'classrooms.create',
		as: 'admin',
		body: {
			name: 'Postman {{run}}',
			institutionName: 'Postman School {{run}}',
			headEmail: 'sam@example.test',
			applicationId: '{{applicationId}}'
		},
		save: { classroomId: 'json.id' }
	},
	{ op: 'admin.configureClassroom', as: 'admin', params: { classroomId: '{{classroomId}}' }, body: { stageId: 'pilot' } },
	// The head accepts from their own list, by the invitation's ID: the
	// link's token goes only by email.
	{
		op: 'classrooms.listMyInvitations',
		as: 'newcomer',
		save: { headInvitation: 'json.find((i) => i.classroomName === "Postman " + pm.collectionVariables.get("run")).id' }
	},
	{ op: 'classrooms.acceptMyInvitation', as: 'newcomer', params: { invitationId: '{{headInvitation}}' } },
	{
		op: 'classrooms.get',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}' },
		retry: true,
		save: { sharing: 'json.sharing' }
	},
	{
		op: 'classrooms.update',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}' },
		body: { name: 'Postman {{run}}', institutionName: 'Postman School {{run}}', history: 'Made by the end-to-end checks.' }
	},
	{
		op: 'classrooms.setInstitutionPhoto',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}' },
		body: { image: pixel, alt: 'A single pixel' }
	},
	{
		op: 'classrooms.updateSharing',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}' },
		body: '{{sharing}}',
		retry: true
	},

	// Members.
	{
		op: 'classrooms.invite',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}' },
		body: { emails: ['keisha@baystreet.test'], role: 'community_scientist' },
		save: { keishaToken: 'json[0].devToken' }
	},
	{
		op: 'classrooms.invite',
		name: 'an invitation to revoke',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}' },
		body: { emails: ['gone-{{run}}@example.test'], role: 'researcher' },
		save: { goneInvitation: 'json[0].id' }
	},
	{ op: 'classrooms.revokeInvitation', as: 'newcomer', params: { invitationId: '{{goneInvitation}}' }, expect: 204 },
	// Demo mode shows whoever invites the link's token, so Keisha joins by the link.
	{ op: 'classrooms.getInvitation', params: { token: '{{keishaToken}}' } },
	{ op: 'classrooms.acceptInvitation', name: 'Keisha joins', as: 'keisha', params: { token: '{{keishaToken}}' } },
	{ op: 'auth.getCurrentUser', name: "Keisha's ID", as: 'keisha', save: { keishaId: 'json.id' } },
	{
		op: 'classrooms.setMemberRole',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}', userId: '{{keishaId}}' },
		body: { role: 'facilitator' },
		expect: 204
	},

	// A lab, its devices and what they record.
	{ op: 'labs.create', as: 'newcomer', params: { classroomId: '{{classroomId}}' }, body: site, save: { labId: 'json.id' } },
	{ op: 'labs.listForClassroom', as: 'newcomer', params: { classroomId: '{{classroomId}}' } },
	{ op: 'labs.get', as: 'newcomer', params: { labId: '{{labId}}' }, retry: true },
	{ op: 'labs.update', as: 'newcomer', params: { labId: '{{labId}}' }, body: site },
	{
		op: 'labs.registerDevice',
		as: 'newcomer',
		params: { labId: '{{labId}}' },
		body: { name: 'Postman station', type: 'sen0658', identifier: 'PM-{{run}}' },
		retry: true,
		save: { stationId: 'json.id' }
	},
	{
		op: 'labs.registerDevice',
		name: 'a rain gauge',
		as: 'newcomer',
		params: { labId: '{{labId}}' },
		body: { name: 'Postman rain gauge', type: 'manual_rain_gauge', identifier: '' },
		retry: true,
		save: { gaugeId: 'json.id' }
	},
	{ op: 'labs.listClassroomDevices', as: 'newcomer', params: { classroomId: '{{classroomId}}' } },
	{
		op: 'labs.uploadReadings',
		as: 'newcomer',
		params: { deviceId: '{{stationId}}' },
		body: {
			readings: [
				{ observedAt: '{{hourAgo}}', values: { air_temperature: 21.5 }, location: null },
				{ observedAt: '{{minuteAgo}}', values: { air_temperature: 22 }, location: null }
			],
			credit: false
		},
		retry: true
	},
	{
		op: 'labs.deviceReadings',
		as: 'newcomer',
		params: { deviceId: '{{stationId}}' },
		query: { limit: 10 },
		until: 'json.length > 0'
	},
	{ op: 'labs.currentConditions', as: 'newcomer' },
	{ op: 'labs.observationTargets', as: 'newcomer' },
	{
		op: 'labs.submitObservation',
		as: 'newcomer',
		params: { labId: '{{labId}}' },
		body: {
			credit: false,
			templateId: 'rain_gauge_reading',
			labId: '{{labId}}',
			deviceId: '{{gaugeId}}',
			observedAt: '{{hourAgo}}',
			values: { rain_gauge_daily_accumulation: 4.5 },
			location: null
		},
		retry: true
	},
	{
		op: 'labs.syncObservations',
		as: 'newcomer',
		body: {
			sentAt: '{{now}}',
			records: [
				{
					clientId: 'pm-{{run}}',
					credit: false,
					observation: {
						templateId: 'species_sighting',
						labId: '{{labId}}',
						deviceId: null,
						observedAt: '{{hourAgo}}',
						values: { species_name: 'Hadada ibis', species_count: 2 },
						location: null
					}
				}
			]
		}
	},

	// Alerts.
	{ op: 'labs.listDeviceAlerts', as: 'newcomer', params: { deviceId: '{{stationId}}' } },
	{
		op: 'labs.createAlert',
		as: 'newcomer',
		params: { deviceId: '{{stationId}}' },
		query: { scope: 'device' },
		body: rule('Postman {{run}}', 40),
		save: { alertId: 'json.rules.find((r) => r.title === "Postman " + pm.collectionVariables.get("run")).id' }
	},
	{
		op: 'labs.updateAlert',
		as: 'newcomer',
		params: { deviceId: '{{stationId}}', ruleId: '{{alertId}}' },
		query: { scope: 'device' },
		body: rule('Postman {{run}}', 41)
	},
	{ op: 'labs.deleteAlert', as: 'newcomer', params: { deviceId: '{{stationId}}', ruleId: '{{alertId}}' } },
	{
		op: 'labs.resetAlerts',
		as: 'newcomer',
		params: { deviceId: '{{stationId}}' },
		query: { scope: 'device', parameter: 'air_temperature' }
	},

	// The raw table, the CSV and releasing.
	{ op: 'exports.rawValues', as: 'newcomer', body: { page: 1, pageSize: 50, classroomId: '{{classroomId}}' }, retry: true },
	{ op: 'exports.rawCsv', as: 'newcomer', body: { classroomId: '{{classroomId}}' }, retry: true },
	{ op: 'classrooms.releaseReview', as: 'newcomer', params: { classroomId: '{{classroomId}}' } },
	{ op: 'classrooms.releaseData', as: 'newcomer', params: { classroomId: '{{classroomId}}' }, body: { through: '{{minuteAgo}}' } },

	// The newcomer's own profile.
	{ op: 'profile.updateProfile', as: 'newcomer', body: { fullName: 'Sam Newcomer', email: 'sam@example.test' } },
	{
		op: 'profile.startPhoneVerification',
		as: 'newcomer',
		body: { phone: '+2519{{runDigits2}}' },
		save: { newcomerPhoneRequest: 'json.requestId', newcomerPhoneCode: 'json.devCode' }
	},
	{
		op: 'profile.confirmPhoneVerification',
		as: 'newcomer',
		body: { requestId: '{{newcomerPhoneRequest}}', code: '{{newcomerPhoneCode}}' }
	},
	{
		op: 'profile.updateAddress',
		as: 'newcomer',
		body: { street: '1 Churchill Avenue', city: 'Addis Ababa', state: 'Addis Ababa', zip: '1000', country: 'Ethiopia' }
	},
	{ op: 'profile.completeOnboarding', as: 'newcomer' },
	{ op: 'profile.setPublicProfile', as: 'newcomer', body: { show: false } },
	{ op: 'profile.badges', as: 'newcomer' },
	{ op: 'places.autocomplete', as: 'newcomer', query: { q: 'Addis' }, save: { placeId: 'json[0].placeId' } },
	{ op: 'places.getAddress', as: 'newcomer', params: { placeId: '{{placeId}}' } },

	// A minor signs in by phone, asks a guardian, and joins the classroom.
	{
		op: 'auth.requestPhoneCode',
		body: { phone: '+2519{{runDigits}}' },
		save: { minorRequest: 'json.requestId', minorCode: 'json.devCode' }
	},
	{
		op: 'auth.verifyPhoneCode',
		body: { requestId: '{{minorRequest}}', code: '{{minorCode}}' },
		session: 'minor',
		save: { minorId: 'json.user.id' }
	},
	{ op: 'profile.updateProfile', name: "the minor's name", as: 'minor', body: { fullName: 'Postman Minor', email: 'minor-{{run}}@example.test' } },
	{ op: 'profile.markMinor', as: 'minor' },
	{
		op: 'profile.requestGuardianConsent',
		as: 'minor',
		body: { guardianName: 'Postman Guardian', guardianContact: 'guardian-{{run}}@example.test' },
		save: { guardianToken: 'json.devToken' }
	},
	{ op: 'profile.getGuardianConsent', as: 'minor' },
	{ op: 'consent.get', params: { token: '{{guardianToken}}' }, save: { guardianVersion: 'json.version' } },
	{ op: 'consent.decide', params: { token: '{{guardianToken}}' }, body: '{ "give": true, "version": {{guardianVersion}} }' },
	{
		op: 'classrooms.invite',
		name: 'the minor is invited',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}' },
		body: { emails: ['minor-{{run}}@example.test'], role: 'community_scientist' },
		save: { minorToken: 'json[0].devToken' }
	},
	{ op: 'classrooms.acceptInvitation', name: 'the minor joins', as: 'minor', params: { token: '{{minorToken}}' } },
	{ op: 'classrooms.listConsent', as: 'newcomer', params: { classroomId: '{{classroomId}}' } },
	{ op: 'classrooms.consentSheet', as: 'newcomer', params: { classroomId: '{{classroomId}}' }, save: { sheetVersion: 'json.version' } },
	{
		op: 'classrooms.recordPaperConsent',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}', userId: '{{minorId}}' },
		body: '{ "give": true, "guardianName": "Postman Guardian", "signedOn": "{{yesterday}}", "version": {{sheetVersion}} }'
	},

	// Leaving.
	{
		op: 'classrooms.removeMember',
		as: 'newcomer',
		params: { classroomId: '{{classroomId}}', userId: '{{keishaId}}' },
		expect: 204
	},
	{ op: 'labs.removeDevice', as: 'newcomer', params: { deviceId: '{{gaugeId}}' }, expect: 204 },
	{ op: 'auth.signOut', as: 'minor', expect: 204 }
];
