export const PTP_COLOR_TOKENS = [
	'primary',
	'blue',
	'yellow',
	'orange',
	'violet',
	'indigo',
	'teal',
	'red'
] as const;

export type PtpColor = (typeof PTP_COLOR_TOKENS)[number];

export type TenderRequiredDocument = {
	id: string;
	name: string;
	description: string;
};

export const PTP_PAGE_SIZE = 10;

export const DEFAULT_PTP_STATUS_COLOR_CODES =
	'1dcc46ce-bc24-45d6-8c6c-e3f81ed90803:teal; 65f01e85-69cb-43be-84c6-11016615cc83:blue; bf100fdb-940e-4544-a0f9-f1ff613a14d6:yellow; d0ad30c4-ef88-4b7c-ac9e-58c92615f702:red';

export const DEFAULT_PTP_CATEGORY_COLOR_CODES =
	'2e961888-71f0-41e4-aa07-90f33e776ed5:indigo; 6d033c48-c916-4b94-b871-4e68c55f0561:orange; a0b9ba1e-2278-4f2f-bca2-83bdbf5cd750:violet';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPtpColor(value: string): value is PtpColor {
	return (PTP_COLOR_TOKENS as readonly string[]).includes(value);
}

/**
 * Parses the OutSystems `guid:colourName;` mini-protocol (status/category colour site
 * properties). CR/LF/whitespace is trimmed, malformed or unknown entries are ignored,
 * and GUIDs are normalised to lowercase.
 */
export function parsePtpColorMap(value: string): Record<string, PtpColor> {
	const map: Record<string, PtpColor> = {};
	for (const entry of value.replace(/[\r\n]+/g, ';').split(';')) {
		const parts = entry.split(':').map((part) => part.trim());
		if (parts.length !== 2) continue;
		const [guid, color] = parts;
		if (!UUID_RE.test(guid)) continue;
		const normalizedColor = color.toLowerCase();
		if (!isPtpColor(normalizedColor)) continue;
		map[guid.toLowerCase()] = normalizedColor;
	}
	return map;
}

export function resolvePtpColor(map: Record<string, PtpColor>, guid: string | null | undefined): PtpColor {
	if (!guid) return 'primary';
	return map[guid.trim().toLowerCase()] ?? 'primary';
}

const deadlineFormatter = new Intl.DateTimeFormat('pt-PT', {
	timeZone: 'Europe/Lisbon',
	day: '2-digit',
	month: '2-digit',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23'
});

/** Single pt-PT formatter for tender deadlines (ADR-11). */
export function formatPtpDeadline(value: string) {
	if (!value) return '';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	const parts = Object.fromEntries(
		deadlineFormatter.formatToParts(date).map((part) => [part.type, part.value])
	);
	return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

const moneyFormatter = new Intl.NumberFormat('pt-PT', {
	style: 'currency',
	currency: 'EUR',
	minimumFractionDigits: 2,
	maximumFractionDigits: 2
});

/** Single pt-PT money formatter (ADR-11). */
export function formatPtpMoney(value: number | string | null | undefined) {
	if (value === null || value === undefined || value === '') return '';
	const number = typeof value === 'number' ? value : Number(value);
	if (!Number.isFinite(number)) return '';
	return moneyFormatter.format(number);
}

/** A bid is open only while the tender is in the published status and before its deadline. */
export function isTenderBidOpen(
	statusId: string,
	deadline: string,
	publishedStatusGuid: string,
	now: Date = new Date()
) {
	if (!statusId || !publishedStatusGuid) return false;
	if (statusId.trim().toLowerCase() !== publishedStatusGuid.trim().toLowerCase()) return false;
	const deadlineTime = Date.parse(deadline);
	if (!Number.isFinite(deadlineTime)) return false;
	return deadlineTime > now.getTime();
}

export function parseStartIndex(value: string | null) {
	const parsed = Number(value ?? '0');
	if (!Number.isFinite(parsed) || parsed < 0) return 0;
	return Math.floor(parsed);
}

export function tenderPageHref(basePath: string, page: number) {
	if (page <= 1) return basePath;
	return `${basePath}?start=${(page - 1) * PTP_PAGE_SIZE}`;
}

export function paginationPages(totalCount: number, pageSize = PTP_PAGE_SIZE) {
	const totalPages = Math.ceil(totalCount / pageSize);
	return Array.from({ length: totalPages }, (_, index) => index + 1);
}
