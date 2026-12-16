import { timingSafeEqual } from 'node:crypto';

export type HostedPreview = { origin: string; parentOrigin: string; key: string };

function httpsOrigin(value: string | undefined) {
	if (!value) throw new Error('Hosted preview requires exact HTTPS origins.');
	const url = new URL(value);
	if (url.protocol !== 'https:' || url.origin !== value || url.username || url.password)
		throw new Error('Hosted preview requires exact HTTPS origins.');
	return url.origin;
}

/** Use a reserved service origin, or the legacy port origin, before loading Vite. */
export function resolvePreviewOrigin(environment: Record<string, string | undefined>, port: number) {
	const parent = new URL(httpsOrigin(environment.DSH_EVO_PREVIEW_PARENT_ORIGIN));
	const domain = environment.DSH_EVO_PREVIEW_HOST;
	const account = environment.DSH_EVO_PREVIEW_ACCOUNT;
	if (!domain || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain) || !account || !/^[a-z0-9-]+$/.test(account))
		throw new Error('Run hosted preview inside a Dash workspace with preview support.');
	if (environment.DASH_PREVIEW_ORIGIN) {
		const origin = httpsOrigin(environment.DASH_PREVIEW_ORIGIN);
		const url = new URL(origin);
		const label = url.hostname.slice(0, -domain.length - 1);
		if (!url.hostname.endsWith(`.${domain}`) || !/^s[a-f0-9]{32}$/.test(label) || url.port !== parent.port)
			throw new Error('Use the exact named origin reserved by preview_service.');
		return origin;
	}
	return `https://p${port}-${account}.${domain}${parent.port ? ':' + parent.port : ''}`;
}

/** Host credentials stay in the server process, never in Wrangler vars or client modules. */
export function readHostedPreview(
	environment: Record<string, string | undefined>,
	development: boolean
): HostedPreview | undefined {
	if (environment.DASH_HOSTED_PREVIEW !== '1') return;
	if (!development) throw new Error('Hosted preview is restricted to development.');
	const key = environment.DSH_EVO_PREVIEW_UPSTREAM_KEY;
	if (!key || !/^[A-Za-z0-9_-]{43}$/.test(key))
		throw new Error('Hosted preview requires a workspace gateway credential.');
	return {
		origin: httpsOrigin(environment.DASH_PREVIEW_ORIGIN),
		parentOrigin: httpsOrigin(environment.DSH_EVO_PREVIEW_PARENT_ORIGIN),
		key
	};
}

export function admitsPreview(
	preview: HostedPreview,
	host: string | null,
	key: string | null,
	method = 'GET',
	origin: string | null = null
) {
	if (host !== new URL(preview.origin).host || key === null) return false;
	// SvelteKit bypasses its CSRF check in development; the hosted boundary must enforce it.
	if (origin !== null && origin !== preview.origin) return false;
	if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && origin !== preview.origin) return false;
	const expected = Buffer.from(preview.key);
	const received = Buffer.from(key);
	return received.length === expected.length && timingSafeEqual(received, expected);
}
