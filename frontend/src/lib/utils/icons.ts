/**
 * The app's line icons: 24 × 24, drawn with `currentColor` so they follow the theme. Device types
 * and domains store one of the registry icon names; platform admins pick it in the Registry.
 */

type Shape =
	| { d: string }
	| { cx: number; cy: number; r: number }
	| { x: number; y: number; width: number; height: number; rx?: number };

/** Icons an admin can pick for a device type or a domain, in picker order. */
export const REGISTRY_ICONS = {
	station: [
		{ d: 'M12 8v14M8.5 22h7M12 8 6.5 5M12 8l5.5-3M12 8V3' },
		{ cx: 5.5, cy: 4.5, r: 1.5 },
		{ cx: 18.5, cy: 4.5, r: 1.5 },
		{ d: 'M12 13h3.5v3H12' }
	],
	thermometer: [{ d: 'M14 14.8V4.5a2 2 0 1 0-4 0v10.3a4 4 0 1 0 4 0ZM12 9.5v8' }],
	droplet: [{ d: 'M12 3s6.5 6.6 6.5 11.2a6.5 6.5 0 0 1-13 0C5.5 9.6 12 3 12 3Z' }],
	rain: [
		{ d: 'M7 15.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 7.6a3.9 3.9 0 0 1-.5 7.9' },
		{ d: 'M8 18.5 7 21M12.5 17 11 21.5M17 18.5 16 21' }
	],
	gauge: [{ d: 'M8 3h8M9 3v15.5a3 3 0 0 0 6 0V3M9 8h3M9 12h4M9 16h3' }],
	wind: [{ d: 'M3 8h10a2.5 2.5 0 1 0-2.5-2.5M3 12h15a2.5 2.5 0 1 1-2.5 2.5M3 16h7a2 2 0 1 1-2 2' }],
	sun: [
		{ cx: 12, cy: 12, r: 4 },
		{
			d: 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'
		}
	],
	waves: [
		{
			d: 'M2 7.5c1.7 0 2.3-1.5 4-1.5s2.3 1.5 4 1.5 2.3-1.5 4-1.5 2.3 1.5 4 1.5 2.3-1.5 4-1.5M2 12.5c1.7 0 2.3-1.5 4-1.5s2.3 1.5 4 1.5 2.3-1.5 4-1.5 2.3 1.5 4 1.5 2.3-1.5 4-1.5M2 17.5c1.7 0 2.3-1.5 4-1.5s2.3 1.5 4 1.5 2.3-1.5 4-1.5 2.3 1.5 4 1.5 2.3-1.5 4-1.5'
		}
	],
	bolt: [{ d: 'M13.5 2 4.5 13.5h6.5L10 22l9-11.5h-6.5L13.5 2Z' }],
	tree: [{ d: 'M12 22v-5M12 2.5 6.5 10h3L5 16.5h14L14.5 10h3L12 2.5Z' }],
	sprout: [
		{
			d: 'M12 21v-9M12 12C12 7.6 9.2 5 4 5c0 4.4 2.8 7 8 7ZM12 14.5c0-3.6 2.4-6 7-6 0 3.6-2.4 6-7 6Z'
		},
		{ d: 'M7 21h10' }
	],
	soil: [
		{ d: 'M2.5 9h19' },
		{ d: 'M12 2.5v13.5M9.5 16h5L12 21.5 9.5 16Z' },
		{ d: 'M4 13h3M17 13h3M5.5 17h2M16.5 17h2' }
	],
	water: [
		{ d: 'M12 2.5v8M10 10.5h4V15a2 2 0 0 1-4 0v-4.5Z' },
		{ d: 'M2 19c1.7 0 2.3-1.3 4-1.3s2.3 1.3 4 1.3M14 19c1.7 0 2.3-1.3 4-1.3s2.3 1.3 4 1.3' }
	],
	particles: [
		{ cx: 6.5, cy: 7, r: 2 },
		{ cx: 15, cy: 5, r: 1.5 },
		{ cx: 17.5, cy: 12.5, r: 2.5 },
		{ cx: 9.5, cy: 14, r: 1.5 },
		{ cx: 14, cy: 19.5, r: 1.5 },
		{ cx: 5, cy: 18.5, r: 1 }
	],
	cloud: [{ d: 'M7 19a4.5 4.5 0 0 1-.6-9A6.5 6.5 0 0 1 19 10.6 4.2 4.2 0 0 1 17.5 19H7Z' }],
	haze: [{ d: 'M3 9h9.5a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M5 17h6M14 9h5' }],
	snow: [
		{
			d: 'M12 2.5v19M3.8 7.3l16.4 9.4M20.2 7.3 3.8 16.7M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5'
		}
	],
	mountain: [{ d: 'M2.5 20 9 8.5l4 6.5 2.5-3.5L21.5 20h-19Z' }],
	compass: [{ cx: 12, cy: 12, r: 9 }, { d: 'm15.5 8.5-2 5-5 2 2-5 5-2Z' }],
	radar: [
		{ cx: 12, cy: 12, r: 9 },
		{ cx: 12, cy: 12, r: 5 },
		{ d: 'M12 12l6.4-6.4' },
		{ cx: 12, cy: 12, r: 1 }
	],
	antenna: [
		{ cx: 12, cy: 9, r: 1.5 },
		{
			d: 'M12 10.5V22M8.5 22h7M8.2 5.2a5.4 5.4 0 0 0 0 7.6M15.8 5.2a5.4 5.4 0 0 1 0 7.6M5.4 2.4a9.4 9.4 0 0 0 0 13.2M18.6 2.4a9.4 9.4 0 0 1 0 13.2'
		}
	],
	satellite: [
		{ d: 'm9.5 9.5 3-3 5 5-3 3-5-5Z' },
		{ d: 'm2.5 8 3.5-3.5 3 3L5.5 11l-3-3ZM13 18.5l3.5-3.5 3 3-3.5 3.5-3-3Z' },
		{ d: 'M7.5 6 10 8.5M14 15.5l2.5 2.5M3 21a4 4 0 0 1 4-4' }
	],
	flask: [
		{
			d: 'M9 3h6M10 3v6.2l-5.3 9.3A1.7 1.7 0 0 0 6.2 21h11.6a1.7 1.7 0 0 0 1.5-2.5L14 9.2V3M7.4 15h9.2'
		}
	],
	pin: [
		{ d: 'M12 21.5s7-6.2 7-11.5a7 7 0 0 0-14 0c0 5.3 7 11.5 7 11.5Z' },
		{ cx: 12, cy: 10, r: 2.5 }
	],
	sensor: [
		{ x: 6, y: 6, width: 12, height: 12, rx: 2 },
		{ x: 9.5, y: 9.5, width: 5, height: 5, rx: 0.5 },
		{
			d: 'M9.5 2.5V6M14.5 2.5V6M9.5 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 14.5H6M18 9.5h3.5M18 14.5h3.5'
		}
	],
	tag: [{ d: 'M3 12.2V4a1 1 0 0 1 1-1h8.2l8.8 8.8-9.2 9.2L3 12.2Z' }, { cx: 7.5, cy: 7.5, r: 1.5 }]
} satisfies Record<string, Shape[]>;

/** Icons for actions and pairing steps. Not offered in the registry. */
export const UI_ICONS = {
	// The registry's chart kinds (see `CHART_ICONS`).
	'chart-line': [{ d: 'M3 20h18M4 15l4.5-5 4 3L20 6' }],
	'chart-band': [{ d: 'M3 21h18M6 9v8M10 6v8M14 9v8M18 4v8M6 13l4-3 4 3 4-5' }],
	'chart-bars': [{ d: 'M3 20h18M6 17v-5M10 17V8M14 17v-7M18 17V5' }],
	sync: [{ d: 'M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4' }],
	readings: [{ d: 'M4 5h16M4 10h16M4 15h10M4 20h7' }, { cx: 18.5, cy: 18.5, r: 2.5 }],
	plus: [{ d: 'M12 5v14M5 12h14' }],
	home: [{ d: 'M3 10.5 12 3l9 7.5' }, { d: 'M5 9.5V21h5v-6h4v6h5V9.5' }],
	trash: [{ d: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3' }],
	pencil: [{ d: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4' }],
	stop: [{ d: 'M7 7h10v10H7z' }],
	menu: [{ d: 'M4 6h16M4 12h16M4 18h16' }],
	logout: [{ d: 'M15 4h4v16h-4M10 16l4-4-4-4M14 12H4' }],
	power: [{ d: 'M12 3v9' }, { d: 'M6.3 6.3a8 8 0 1 0 11.4 0' }],
	copy: [{ d: 'M9 9h11v11H9zM5 15H4V4h11v1' }],
	bell: [
		{ d: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' },
		{ d: 'M10.3 21a1.94 1.94 0 0 0 3.4 0' }
	],
	settings: [
		{
			d: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z'
		},
		{ cx: 12, cy: 12, r: 3 }
	],
	check: [{ d: 'm5 12.5 4.5 4.5L19 7.5' }],
	award: [{ cx: 12, cy: 9, r: 6 }, { d: 'M8.5 14 7 22l5-3 5 3-1.5-8' }],
	lock: [{ x: 5, y: 11, width: 14, height: 10, rx: 2 }, { d: 'M8 11V7a4 4 0 0 1 8 0v4' }],
	search: [{ cx: 11, cy: 11, r: 6.5 }, { d: 'm20 20-4.2-4.2' }],
	close: [{ d: 'M6 6l12 12M18 6 6 18' }],
	download: [{ d: 'M12 4v11M7 10l5 5 5-5M5 20h14' }],
	printer: [
		{ d: 'M7 9V3h10v6M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2' },
		{ x: 7, y: 14, width: 10, height: 7, rx: 1 }
	],
	link: [
		{
			d: 'M10 14a4 4 0 0 0 5.7 0l3.5-3.5a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3.5 3.5a4 4 0 0 0 5.7 5.7l1-1'
		}
	],
	upload: [{ d: 'M12 16V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4' }],
	alert: [{ d: 'M12 3 2 20.5h20L12 3ZM12 10v4.5M12 17.5v.5' }],
	info: [{ cx: 12, cy: 12, r: 9 }, { d: 'M12 11v5.5M12 7.5v.5' }],
	arrow: [{ d: 'M5 12h14M13 6l6 6-6 6' }],
	chevron: [{ d: 'M6 9l6 6 6-6' }],
	back: [{ d: 'M19 12H5M11 6l-6 6 6 6' }],
	user: [{ cx: 12, cy: 8, r: 4 }, { d: 'M4.5 21a7.5 7.5 0 0 1 15 0' }],
	users: [
		{ cx: 9, cy: 8, r: 3.5 },
		{ d: 'M2.5 20.5a6.5 6.5 0 0 1 13 0M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.6a6.5 6.5 0 0 1 3.5 5.9' }
	],
	// Three sliders: settings.
	sliders: [
		{ d: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1' },
		{ cx: 15, cy: 6, r: 2 },
		{ cx: 9, cy: 12, r: 2 },
		{ cx: 17, cy: 18, r: 2 }
	],
	// A phone: the installed app.
	institution: [{ d: 'M3 21h18M4 10h16M12 3l8 5H4l8-5ZM6 10v8M10 10v8M14 10v8M18 10v8' }],
	device: [{ x: 6.5, y: 2.5, width: 11, height: 19, rx: 2 }, { d: 'M11 18.5h2' }],
	mail: [{ x: 3, y: 5, width: 18, height: 14, rx: 2 }, { d: 'm3.5 6.5 8.5 6.5 8.5-6.5' }],
	clipboard: [
		{ x: 5, y: 4, width: 14, height: 17.5, rx: 2 },
		{ x: 9, y: 2.5, width: 6, height: 3.5, rx: 1 },
		{ d: 'M8.5 11h7M8.5 15h5' }
	],
	history: [{ d: 'M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5M3.5 4v4.5H8M12 7.5V12l3 2' }],
	book: [
		{
			d: 'M12 6.5C10 5 7 4.5 3.5 4.5v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14C17 4.5 14 5 12 6.5ZM12 6.5v14'
		}
	],
	// Learn's themes: a speech bubble with lines, a note, and a person mid-step.
	languages: [{ d: 'M4 4h16v12h-9l-5 4.5V16H4V4ZM8 8.5h8M8 12h5' }],
	music: [
		{ d: 'M9 18V5.5L20 3v12.5' },
		{ cx: 6.5, cy: 18, r: 2.5 },
		{ cx: 17.5, cy: 15.5, r: 2.5 }
	],
	movement: [
		{ cx: 14, cy: 4.5, r: 2 },
		{ d: 'M5.5 10.5 9 8l4 .5 2 3.5 4 .5M13 8.5l-2 6 4 2.5v4.5M11 14.5 9 18l-4.5 1' }
	],
	layers: [{ d: 'm12 3 9 5-9 5-9-5 9-5ZM3 12.5l9 5 9-5M3 17l9 5 9-5' }],
	database: [
		{ d: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z' },
		{ d: 'M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3' }
	],
	review: [{ d: 'M4 4h11l5 5v11H4V4ZM15 4v5h5M8 14l2.5 2.5L16 11' }]
} satisfies Record<string, Shape[]>;

export type RegistryIconName = keyof typeof REGISTRY_ICONS;

export const REGISTRY_ICON_NAMES = Object.keys(REGISTRY_ICONS) as RegistryIconName[];

/** Shown when a registry entry has no icon, or one this build doesn't know. */
export const FALLBACK_TYPE_ICON: RegistryIconName = 'sensor';
export const FALLBACK_DOMAIN_ICON: RegistryIconName = 'tag';

export function isRegistryIcon(name: string): name is RegistryIconName {
	return Object.hasOwn(REGISTRY_ICONS, name);
}

export function iconShapes(name: string, fallback: RegistryIconName = 'sensor'): Shape[] {
	if (isRegistryIcon(name)) return REGISTRY_ICONS[name];
	if (Object.hasOwn(UI_ICONS, name)) return UI_ICONS[name as keyof typeof UI_ICONS];
	return REGISTRY_ICONS[fallback];
}

/** `particles` reads as "Particles" in the picker. */
export function iconLabel(name: string) {
	return name.replace(/^./, (c) => c.toUpperCase());
}
