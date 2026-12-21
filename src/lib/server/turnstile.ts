import type { Config } from './config.js';
import { logEvent, logError } from './log.js';

export type TurnstileResult = {
	ok: boolean;
	bypassed: boolean;
	error?: 'bypass' | 'missing-token' | 'config' | 'rejected' | 'network';
};

type FetchLike = typeof fetch;

export async function verifyTurnstile(options: {
	config: Config;
	token: string;
	remoteIp?: string | null;
	fetchImpl?: FetchLike;
	action?: string;
}): Promise<TurnstileResult> {
	const { config, token } = options;
	const action = options.action ?? 'AGL-Canideos-Pet';
	if (config.turnstileBypass) {
		logEvent('turnstile.bypass', { action });
		return { ok: true, bypassed: true };
	}
	if (!config.turnstileSecretKey || !config.turnstileSiteKey) {
		logError('turnstile.configuration_error', { action });
		return { ok: false, bypassed: false, error: 'config' };
	}
	if (!token) return { ok: false, bypassed: false, error: 'missing-token' };
	const body = new URLSearchParams({ secret: config.turnstileSecretKey, response: token });
	if (options.remoteIp) body.set('remoteip', options.remoteIp);
	try {
		const fetchImpl = options.fetchImpl ?? fetch;
		const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			method: 'POST',
			body,
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
		});
		if (!response.ok) {
			logError('turnstile.verification_http_error', { status: response.status });
			return { ok: false, bypassed: false, error: 'network' };
		}
		const data = (await response.json()) as { success?: boolean };
		if (data.success === true) return { ok: true, bypassed: false };
		return { ok: false, bypassed: false, error: 'rejected' };
	} catch {
		logError('turnstile.verification_network_error');
		return { ok: false, bypassed: false, error: 'network' };
	}
}
