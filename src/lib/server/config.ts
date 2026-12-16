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
};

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

	const config: Config = {
		mode: rawMode,
		creatioDataUrl: '',
		creatioAuthUrl: '',
		creatioTokenPath: '',
		creatioClientId: '',
		creatioClientSecret: '',
		turnstileSiteKey: clean(env.TURNSTILE_SITE_KEY),
		turnstileSecretKey: clean(env.TURNSTILE_SECRET_KEY),
		turnstileBypass: clean(env.TURNSTILE_BYPASS).toLowerCase() === 'true'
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

	return config;
}
