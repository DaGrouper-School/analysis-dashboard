# DaGrouper Analysis Dashboard

Front end for the DaGrouper Analysis Platform, built with SvelteKit (Svelte 5) and Tailwind CSS.

For now it is front-end only: data comes from a mock layer that is prefilled with demo data and
saved in the browser's localStorage. The auth API and SAM (Scientific Asset Manager) backend will
replace it later without changes to the pages.

## Getting started

Install from the repo root (this folder is an npm workspace), then run the app:

```sh
npm install          # at the repo root
npm run dev          # at the root, or here
```

Other scripts, run here: `npm run build` (static SPA in `build/`), `npm test`, `npm run check`,
`npm run lint`.

## Versions and releases

The app version follows [semver](https://semver.org) and lives in `package.json` here. It shows in
the public footer, on the sign-in pages and in Settings › App (`AppVersion.svelte`).

Every release bumps it in the PR that ships it, from this folder:

```sh
npm version patch --no-git-tag-version   # fixes
npm version minor --no-git-tag-version   # new features
npm version major --no-git-tag-version   # breaking changes
```

When the new version reaches `main`, the Release workflow tags that commit `v<version>` and
publishes a GitHub release with the merged PRs as notes.

## Demo accounts

| Sign in with | Account                              | State                                                                 |
| ------------ | ------------------------------------ | --------------------------------------------------------------------- |
| Google       | Tesfaye G.                           | Institution head of Trinity Lab Classroom                             |
| Google       | Dr. Marcus L.                        | Researcher (read-only) in Trinity, Bay Street and Hargeisa classrooms |
| Google       | Leila M.                             | Platform admin, in no classroom; manages the registry                 |
| Google       | Sarah K.                             | Community scientist in Bay Street Classroom and Hargeisa Science Club |
| Google       | Hana Bekele, Amina Yusuf             | New, goes through onboarding                                          |
| Phone        | Ethiopia +251 911 000 001 (Abebe T.) | Community scientist in Trinity Lab Classroom                          |
| Phone        | Any other valid number               | New                                                                   |

Hana Bekele has a pending facilitator invitation at `/invite/demo-hana-invite`.

All demo accounts share one mock database in this browser. Whatever one account records (a
device, a reading, a classroom or lab edit) is what every other account sees, filtered by its
classroom permissions: sign out, sign in as someone else in the same classroom, and it is there.
Invitations work the same way: invite an account's email, sign in as that account, and the
invitation waits on its dashboard and Classrooms page with a button to join.
Open tabs pick up changes made in another tab without a reload. Other browsers and devices have
their own copy until a real backend replaces the mock.

No SMS is sent: the mock shows the 6-digit code on screen. "Reset demo data" on the profile page
restores the seed.

## How the data layer is organised

```
src/lib/
  domain/        types and validation shared by the UI and every data source
  services/
    types.ts     the service interfaces (auth, profile, classrooms, places, registry): the UI's only contract
    index.ts     picks the implementation from VITE_DATA_SOURCE
    mock/        localStorage-backed implementation that behaves like the backend
    http/        fetch-based sketch of the real implementation (proposed endpoints)
  data/          mock database (localStorage persistence) and seed data
  components/    shared UI with no product knowledge (Select, Modal, Chart, Icon...)
  features/      one folder per product area: auth, classroom, devices, alerts,
                 measurements, map, consent, places (components and logic side by side)
  views/         blocks that combine several features, shared by pages (ClassroomOverview)
  utils/         small helpers (routing, labels, icons, theme...)
```

Pages never touch localStorage or fetch directly. They call `services.*` from
`#lib/services/index.ts`. To move to the real backend, finish `services/http`, set
`VITE_DATA_SOURCE=http` and `VITE_API_URL`, and the same pages run against it. The mock enforces
the same rules the backend should (OTP expiry, 30-second resend, attempt limits, unique
email/phone, required onboarding fields) so the UI handles those errors already.

Authentication: in the mock, the "session" is a record in localStorage. With the real backend it
becomes an HTTP-only cookie set by the server (AP-02), so the front end never handles tokens;
`services.auth.getCurrentUser()` is the only way pages learn who is signed in. Google sign-in in
the mock is an account picker that returns a fake ID token; the real flow uses Google Identity
Services and the backend verifies the token.

## Where code goes

Folder layout follows [Bulletproof React](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md) and the [SvelteKit project structure](https://svelte.dev/docs/kit/project-structure). Code style follows the [Airbnb guide](https://github.com/airbnb/javascript) as far as ESLint and Prettier enforce it.

| A new file that...                                        | goes in                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------- |
| knows nothing about the product (button, dropdown, chart) | `lib/components`                                              |
| is a small helper with no product knowledge               | `lib/utils`                                                   |
| belongs to one product area                               | `lib/features/<area>`: auth, classroom, devices or alerts     |
| is product logic several areas use                        | `lib/features/<shared>`: measurements, map, consent or places |
| combines several areas, used by more than one page        | `lib/views`                                                   |
| is used by one page only                                  | that route's folder, until a second page needs it             |

- Product areas never import each other. Pages and `lib/views` combine them. Shared features never import an area, and components and utils never import any feature. ESLint enforces this (`no-restricted-imports` in `eslint.config.js`).
- A file over 300 lines gets a lint warning. Split it by what the reader sees (one component per section or tab), move logic into tested `.ts` modules, and keep data loading in the page.
- A component file is PascalCase and matches what it exports. A module is kebab-case. A test sits beside its file as `*.spec.ts`.
- Imports use the `#lib/...` alias with the file extension. No barrel (`index.ts`) files.
- Data only comes from `services`, colours and icons from the registry, and each UI pattern has one shared component.
- Never copy markup. Before writing a piece of UI, look for the shared component that already does it (`AccordionCard` for a card that opens and closes, `Select` for a dropdown, `Chart`, `Sparkline`, `Modal`, `Collapse`...) and use it. When two places need the same kind of thing and none exists, build one shared component in `lib/components` (or the feature that owns it) and use it in both, so every instance looks and behaves the same.

## Routes

| Route                 | Story                                                            |
| --------------------- | ---------------------------------------------------------------- |
| `/signup`             | AP-01 sign up with Google or phone                               |
| `/verify-phone`       | AP-01 SMS code with 30 s resend                                  |
| `/onboarding/profile` | AP-02 profile and contact (Google users verify a phone)          |
| `/onboarding/address` | AP-02 address with places autocomplete                           |
| `/dashboard`          | Pick a classroom and sensor: conditions, chart, history          |
| `/dashboard/readings` | Old link: goes to the classroom's devices (raw data is a dialog) |
| `/dashboard/domains`  | AP-10 domain tabs: thresholds, trends, 24 h / 7 d / 30 d         |
| `/registry`           | Platform admin: device types, domains and value mapping          |
| `/map`                | AP-06 device map with current conditions and alerts              |
| `/classrooms/[id]`    | AP-03 classroom, members, invites; edit name and school          |
| `/labs/[labId]`       | AP-05 devices, readings, record-data demo                        |
| `/labs/[labId]/edit`  | Edit the lab and its site profile                                |
| `/learn`              | LP-01 Learn: continue card and themes                            |
| `/learn/[theme]`      | LP-01 a theme's modules and lessons, with progress               |
| `/profile`            | Edit profile and address, sign out                               |

Route groups `(auth)` and `(app)` hold the guards: signed-in users skip sign-up, and the app
requires a completed onboarding.

## Seed data

Every seeded device has 30 days of daily readings and the last 24 hours hourly, so the dashboard
chart and the domain views' 24 h, 7 d and 30 d ranges have a history. UV, solar radiation and
brightness follow the sun through the day.
Each sensor type shows its own key values on the dashboard and map: temperature, wind, rain and
UV for a weather station, soil moisture and temperature for a soil sensor, and so on
(`src/lib/features/measurements/key-values.ts`).

Device types, environmental domains and which domain each value shows under live in a shared
registry. Only the platform admin (Leila M.) changes it, on the Registry page: add or edit a
domain (it can't be removed while values are in it), register a device type with the values it
sends, and map each value to a domain or create a new one on the spot. Every change is logged.
Classrooms then register devices of any type, and the register form shows which domains that
type's values land in. Soil and water values start with no domain, so they show under "Not in a
domain" until they are mapped; try adding a SOIL domain.

Personas come from the project vault (User Personas). The parameter registry holds the 36 weather
station parameters mapped to the six environmental domains (AIR, WAVES, SUN, RAIN, WIND,
LIGHTNING) plus the manual rain gauge, with values from the sample station payload.

Classrooms run labs, and devices are registered to a lab. Registration names the device only:
GPS belongs to each reading, so a device can report from different places over time. Trinity Lab
(Addis Ababa) has a soil sensor in its garden plus a weather station and rain gauge in Shashamane,
about 200 km away. The Shashamane station's two readings come from two slightly different spots;
the rain gauge and the Hargeisa station send no GPS, so their readings use the lab's location and
are flagged as not from the device. Each device's SAM source ID is the classroom code plus the
device identifier, e.g. `DGC-7K3Q9M:TWS-2041-SH`, and every reading is tagged with its classroom.

Classrooms have four roles: institution head, facilitator, community scientist and researcher.
The head and facilitators register devices. Community scientists can record data from a registered
device, but cannot add or remove devices. Whoever records can choose to be
credited: their name then shows on those readings for the classroom. Without it, a reading
carries no personal credit. Researchers are read-only members
invited by the head: they see the classroom's devices and readings but cannot record readings or
see the classroom code.

People are never assigned to devices. Current conditions come only from devices in classrooms the
user belongs to; anyone else, platform admins included, sees an empty state. The institution head,
facilitators and community scientists can run the record-data demo, from the dashboard for the
picked sensor or from a lab page: it pairs with a registered device and records six readings,
two of them without a GPS fix, which then appear in that sensor's chart on the dashboard and
in its raw data. Researchers don't see it. Classroom name and
institution are editable by the head; the classroom code never changes.

## Look and feel

There are dark and light themes. The app starts in the system's choice; the sun and moon button in
the header switches it, and the choice is saved in localStorage. The dark theme uses a black
canvas, thin white lines, white pills for the active choice, Barlow type, and green, teal and cyan
for data. Tokens live in `src/routes/layout.css`, and the light theme overrides them under
`[data-theme='light']`. Page and sensor changes crossfade with the View Transitions API, and a thin bar
shows while the next data loads; with reduced motion the content swaps without animation.
The map is a dotted globe drawn on a canvas (`Globe.svelte`); its land
dots come from `src/lib/data/land-dots.json`, built from Natural Earth by `node
scripts/generate-land-dots.mjs`.
