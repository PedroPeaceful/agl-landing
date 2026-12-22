import {
	DEFAULT_PTP_CATEGORY_COLOR_CODES,
	DEFAULT_PTP_STATUS_COLOR_CODES,
	parsePtpColorMap,
	type PtpColor
} from '../ptp-utils.js';

export type RuntimeEnv = Partial<{
	APP_ENV: string;
	CREATIO_MODE: string;
	CREATIO_DATA_URL: string;
	CREATIO_AUTH_URL: string;
	CREATIO_TOKEN_PATH: string;
	CREATIO_CLIENT_ID: string;
	CREATIO_CLIENT_SECRET: string;
	TURNSTILE_SITE_KEY: string;
	TURNSTILE_SECRET_KEY: string;
	TURNSTILE_BYPASS: string;
	PAMA_ACCEPTED_STATUS_GUID: string;
	PTP_DRAFT_STATUS_GUID: string;
	PTP_PUBLISHED_STATUS_GUID: string;
	PTP_STATUS_COLOR_CODES: string;
	PTP_CATEGORY_COLOR_CODES: string;
}>;

export type Config = {
	mode: 'fixture' | 'live';
	creatioDataUrl: string;
	creatioAuthUrl: string;
	creatioTokenPath: string;
	creatioClientId: string;
	creatioClientSecret: string;
	turnstileSiteKey: string;
	turnstileSecretKey: string;
	turnstileBypass: boolean;
	pamaAcceptedStatusGuid: string;
	pamaAcceptedStatusGuids: string[];
	ptpDraftStatusGuid: string;
	ptpPublishedStatusGuid: string;
	ptpStatusColors: Record<string, PtpColor>;
	ptpCategoryColors: Record<string, PtpColor>;
};

export const DEFAULT_PAMA_ACCEPTED_STATUS_GUID = '8e2962c8-a919-46cf-a7fd-0c29c5e531c7';
export const DEFAULT_PTP_DRAFT_STATUS_GUID = '7e64ae73-ce3e-4024-a74e-82bcc1bad04b';
export const DEFAULT_PTP_PUBLISHED_STATUS_GUID = '65f01e85-69cb-43be-84c6-11016615cc83';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clean = (value: string | undefined) => (value ?? '').trim();

/**
 * GUID env vars are sometimes stored with surrounding JSON-style quotes in dashboards or
 * .dev.vars. Strip matching single/double quotes so OData receives a bare GUID literal
 * (quoting a GUID in an OData filter is a syntax error).
 */
function cleanGuid(value: string | undefined) {
	let result = clean(value);
	let previous = '';
	while (result !== previous) {
		previous = result;
		if (
			result.length >= 2 &&
			((result.startsWith('"') && result.endsWith('"')) ||
				(result.startsWith("'") && result.endsWith("'")))
		)
			result = result.slice(1, -1).trim();
	}
	return result;
}

function httpUrl(value: string, name: string) {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error(`${name} must be an absolute http(s) URL`);
	}
	if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`${name} must be an http(s) URL`);
	return value.replace(/\/+$/, '');
}

export function readConfig(env: RuntimeEnv, development = false): Config {
	const rawMode = clean(env.CREATIO_MODE).toLowerCase() || (development ? 'fixture' : 'live');
	if (rawMode !== 'fixture' && rawMode !== 'live')
		throw new Error('CREATIO_MODE must be "fixture" or "live"');

	// Accepts one GUID or a comma-separated list, so an environment can publish several
	// plan statuses (e.g. "Revisto" while work is still being reviewed).
	const statusGuids = clean(env.PAMA_ACCEPTED_STATUS_GUID)
		.split(',')
		.map((value) => cleanGuid(value))
		.filter((value) => value !== '');
	const acceptedStatusGuids =
		statusGuids.length > 0 ? statusGuids : [DEFAULT_PAMA_ACCEPTED_STATUS_GUID];

	const config: Config = {
		mode: rawMode,
		creatioDataUrl: '',
		creatioAuthUrl: '',
		creatioTokenPath: '',
		creatioClientId: '',
		creatioClientSecret: '',
		turnstileSiteKey: clean(env.TURNSTILE_SITE_KEY),
		turnstileSecretKey: clean(env.TURNSTILE_SECRET_KEY),
		turnstileBypass: clean(env.TURNSTILE_BYPASS).toLowerCase() === 'true',
		pamaAcceptedStatusGuid: acceptedStatusGuids[0],
		pamaAcceptedStatusGuids: acceptedStatusGuids,
		ptpDraftStatusGuid: cleanGuid(env.PTP_DRAFT_STATUS_GUID) || DEFAULT_PTP_DRAFT_STATUS_GUID,
		ptpPublishedStatusGuid:
			cleanGuid(env.PTP_PUBLISHED_STATUS_GUID) || DEFAULT_PTP_PUBLISHED_STATUS_GUID,
		ptpStatusColors: parsePtpColorMap(
			clean(env.PTP_STATUS_COLOR_CODES) || DEFAULT_PTP_STATUS_COLOR_CODES
		),
		ptpCategoryColors: parsePtpColorMap(
			clean(env.PTP_CATEGORY_COLOR_CODES) || DEFAULT_PTP_CATEGORY_COLOR_CODES
		)
	};

	if (rawMode === 'live') {
		const dataUrl = clean(env.CREATIO_DATA_URL);
		const authUrl = clean(env.CREATIO_AUTH_URL);
		const tokenPath = clean(env.CREATIO_TOKEN_PATH);
		const clientId = clean(env.CREATIO_CLIENT_ID);
		const clientSecret = clean(env.CREATIO_CLIENT_SECRET);
		if (!dataUrl || !authUrl || !tokenPath || !clientId || !clientSecret)
			throw new Error(
				'Live Creatio configuration is incomplete: set CREATIO_DATA_URL, CREATIO_AUTH_URL, CREATIO_TOKEN_PATH, CREATIO_CLIENT_ID and CREATIO_CLIENT_SECRET'
			);
		if (!tokenPath.startsWith('/')) throw new Error('CREATIO_TOKEN_PATH must start with "/"');
		config.creatioDataUrl = httpUrl(dataUrl, 'CREATIO_DATA_URL');
		config.creatioAuthUrl = httpUrl(authUrl, 'CREATIO_AUTH_URL');
		config.creatioTokenPath = tokenPath;
		config.creatioClientId = clientId;
		config.creatioClientSecret = clientSecret;
	}
	if (config.pamaAcceptedStatusGuids.some((guid) => !UUID_RE.test(guid)))
		throw new Error(
			'PAMA_ACCEPTED_STATUS_GUID must be a GUID or a comma-separated list of GUIDs'
		);
	if (!UUID_RE.test(config.ptpDraftStatusGuid))
		throw new Error('PTP_DRAFT_STATUS_GUID must be a GUID');
	if (!UUID_RE.test(config.ptpPublishedStatusGuid))
		throw new Error('PTP_PUBLISHED_STATUS_GUID must be a GUID');

	return config;
}
