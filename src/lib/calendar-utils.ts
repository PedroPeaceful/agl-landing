export type CalendarActivity = {
	id: string;
	planId: string;
	activityTitle: string;
	location: string;
	description: string;
	plannedStartDate: string;
	plannedEndDate: string;
	associationName: string;
	/** Status of the parent annual plan, used to decide which associations are published. */
	planStatusId: string;
};

export type AssociationOption = {
	associationName: string;
	/** Every plan of that association contributing activities, so filtering catches them all. */
	planIds: string[];
};

const ASSOCIATION_FILTER_LABELS = {
	'pt-PT': { empty: 'Todas as Associações', all: (count: number) => `Todas (${count})` },
	en: { empty: 'All associations', all: (count: number) => `All (${count})` }
} as const;

/**
 * Label for the association dropdown trigger: the plain "all associations" text while the
 * filter has nothing to offer, otherwise "all" plus how many associations are available.
 */
export function associationFilterLabel(associationCount: number, language = 'pt-PT'): string {
	const pack = (language || 'pt-PT').toLowerCase().startsWith('en')
		? ASSOCIATION_FILTER_LABELS.en
		: ASSOCIATION_FILTER_LABELS['pt-PT'];
	return associationCount > 0 ? pack.all(associationCount) : pack.empty;
}

export type AssociationColors = { backgroundColor: string; textColor: string };

function hashString(value: string) {
	let hash = 0x811c9dc5;
	for (let index = 0; index < value.length; index += 1) {
		hash ^= value.charCodeAt(index);
		hash = (hash * 0x01000193) >>> 0;
	}
	return Math.abs(hash);
}

function hslToRgb(h: number, s: number, l: number) {
	s /= 100;
	l /= 100;
	const c = (1 - Math.abs(2 * l - 1)) * s;
	const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
	const m = l - c / 2;
	let r = 0;
	let g = 0;
	let b = 0;
	if (0 <= h && h < 60) {
		r = c;
		g = x;
		b = 0;
	} else if (60 <= h && h < 120) {
		r = x;
		g = c;
		b = 0;
	} else if (120 <= h && h < 180) {
		r = 0;
		g = c;
		b = x;
	} else if (180 <= h && h < 240) {
		r = 0;
		g = x;
		b = c;
	} else if (240 <= h && h < 300) {
		r = x;
		g = 0;
		b = c;
	} else if (300 <= h && h < 360) {
		r = c;
		g = 0;
		b = x;
	}
	return [
		Math.round((r + m) * 255),
		Math.round((g + m) * 255),
		Math.round((b + m) * 255)
	] as const;
}

function rgbToHex(r: number, g: number, b: number) {
	return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}

function getLuminance(r: number, g: number, b: number) {
	const channels = [r, g, b].map((value) => {
		const channel = value / 255;
		return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
	});
	return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function getContrast(lum1: number, lum2: number) {
	const brightest = Math.max(lum1, lum2);
	const darkest = Math.min(lum1, lum2);
	return (brightest + 0.05) / (darkest + 0.05);
}

/**
 * Port of PAMA_CW GenerateColorByAssociation (ADR-08): FNV-1a over the association
 * name, hue/saturation bands and the WCAG 4.5 contrast loop (text -2, background +4,
 * bounded by background lightness <= 95).
 */
export function generateAssociationColors(associationName: string): AssociationColors {
	const hash = hashString(associationName);
	const hue = hash % 360;
	const saturation = 50 + (hash % 41);
	let textLightness = 12;
	let bgLightness = 40 + (hash % 20);

	let textRgb = hslToRgb(hue, saturation, textLightness);
	let bgRgb = hslToRgb(hue, saturation, bgLightness);
	let textLum = getLuminance(...textRgb);
	let bgLum = getLuminance(...bgRgb);
	let currentContrast = getContrast(bgLum, textLum);

	while (currentContrast < 4.5 && bgLightness <= 95) {
		if (textLightness > 0) textLightness -= 2;
		bgLightness += 4;
		textRgb = hslToRgb(hue, saturation, textLightness);
		bgRgb = hslToRgb(hue, saturation, bgLightness);
		textLum = getLuminance(...textRgb);
		bgLum = getLuminance(...bgRgb);
		currentContrast = getContrast(bgLum, textLum);
	}

	return {
		backgroundColor: rgbToHex(...bgRgb),
		textColor: rgbToHex(...textRgb)
	};
}

function ymd(date: Date) {
	return date.toISOString().slice(0, 10);
}

/**
 * PAMA_CW OnInitialize window: from the 1st of the visible month minus 7 days
 * to the 28th of the visible month plus 14 days.
 */
export function monthWindow(year: number, monthIndex: number) {
	const start = new Date(Date.UTC(year, monthIndex, 1));
	start.setUTCDate(start.getUTCDate() - 7);
	const end = new Date(Date.UTC(year, monthIndex, 28));
	end.setUTCDate(end.getUTCDate() + 14);
	return { startDate: ymd(start), endDate: ymd(end) };
}

export function currentMonthInLisbon(now = new Date()) {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Lisbon',
		year: 'numeric',
		month: '2-digit'
	}).formatToParts(now);
	const year = Number(parts.find((part) => part.type === 'year')?.value ?? now.getUTCFullYear());
	const month = Number(parts.find((part) => part.type === 'month')?.value ?? now.getUTCMonth() + 1);
	return { year, monthIndex: month - 1 };
}

/**
 * Whether an activity falls inside the given calendar month. The month grid also loads the
 * neighbouring days, so the association filter uses this to stay scoped to what is displayed.
 */
export function activityInMonth(
	activity: CalendarActivity,
	year: number,
	monthIndex: number
): boolean {
	const start = Date.parse(activity.plannedStartDate);
	const end = Date.parse(activity.plannedEndDate);
	if (Number.isNaN(start) || Number.isNaN(end)) return false;
	const monthStart = Date.UTC(year, monthIndex, 1);
	const monthEnd = Date.UTC(year, monthIndex + 1, 1) - 1;
	return start <= monthEnd && end >= monthStart;
}

export function isValidIsoDate(value: string) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Association options for the calendar filter. Only associations whose annual plan is in a
 * published status are offered, so unreviewed plans never appear in the dropdown.
 */
export function buildAssociations(
	activities: CalendarActivity[],
	publishedStatusIds: string[]
): AssociationOption[] {
	const published = new Set(
		(publishedStatusIds ?? []).map((value) => (value ?? '').trim().toLowerCase()).filter(Boolean)
	);
	const grouped = new Map<string, Set<string>>();
	for (const activity of activities) {
		if (published.size > 0 && !published.has((activity.planStatusId ?? '').trim().toLowerCase()))
			continue;
		const name = activity.associationName;
		if (!name) continue;
		let plans = grouped.get(name);
		if (!plans) {
			plans = new Set<string>();
			grouped.set(name, plans);
		}
		if (activity.planId) plans.add(activity.planId);
	}
	return [...grouped.entries()]
		.map(([associationName, plans]) => ({ associationName, planIds: [...plans] }))
		.sort((a, b) => a.associationName.localeCompare(b.associationName, 'pt-PT'));
}

export function filterActivitiesByAssociations(
	activities: CalendarActivity[],
	selectedAssociations: string[]
) {
	if (selectedAssociations.length === 0) return activities;
	const selected = new Set(selectedAssociations);
	return activities.filter((activity) => selected.has(activity.associationName));
}

const dateFormatter = new Intl.DateTimeFormat('pt-PT', {
	timeZone: 'Europe/Lisbon',
	day: '2-digit',
	month: '2-digit',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23'
});

/** Single pt-PT formatter for calendar instants (ADR-11). */
export function formatCalendarDateTime(value: string) {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	const parts = Object.fromEntries(dateFormatter.formatToParts(date).map((part) => [part.type, part.value]));
	return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

export function formatCalendarDateRange(start: string, end: string) {
	return `${formatCalendarDateTime(start)} - ${formatCalendarDateTime(end)}`;
}

export function isSameCalendarDate(start: string, end: string) {
	return start.slice(0, 10) === end.slice(0, 10);
}
