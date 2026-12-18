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
	PAMA_REVIEWED_STATUS_GUID: string;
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
	pamaReviewedStatusGuid: string;
};

export const DEFAULT_PAMA_ACCEPTED_STATUS_GUID = '8e2962c8-a919-46cf-a7fd-0c29c5e531c7';
/** "Revisto" — a plan must reach this status before its association is published in the calendar filter. */
export const DEFAULT_PAMA_REVIEWED_STATUS_GUID = '9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

	const clean = (value: string | undefined) => (value ?? '').trim();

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
		.map((value) => value.trim())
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
		pamaReviewedStatusGuid:
			clean(env.PAMA_REVIEWED_STATUS_GUID) || DEFAULT_PAMA_REVIEWED_STATUS_GUID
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
	if (!UUID_RE.test(config.pamaReviewedStatusGuid))
		throw new Error('PAMA_REVIEWED_STATUS_GUID must be a GUID');

	return config;
}
