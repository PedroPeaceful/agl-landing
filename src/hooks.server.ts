import { env as bindings } from 'cloudflare:workers';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { building, dev } from '$app/env';
import { admitsPreview, readHostedPreview } from '#lib/server/hosted-preview.js';
import { readConfig, type RuntimeEnv } from '#lib/server/config.js';
import { createGateway } from '#lib/server/creatio/index.js';
import { logError, newReference } from '#lib/server/log.js';

export const handle: Handle = async ({ event, resolve }) => {
	if (building) return resolve(event);
	const preview = readHostedPreview(process.env, dev);
	if (
		preview &&
		!admitsPreview(
			preview,
			event.request.headers.get('host'),
			event.request.headers.get('x-dsh-preview-key'),
			event.request.method,
			event.request.headers.get('origin')
		)
	)
		return new Response('Private preview only', { status: 403 });

	const env: RuntimeEnv = preview
		? { ...(bindings as RuntimeEnv), APP_ENV: 'preview' }
		: (bindings as RuntimeEnv);
	const config = readConfig(env, dev);
	event.locals.config = config;
	event.locals.creatio = createGateway(config);

	const response = await resolve(event);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'same-origin');
	if (preview) response.headers.set('Content-Security-Policy', `frame-ancestors ${preview.parentOrigin}`);
	else response.headers.set('X-Frame-Options', 'DENY');
	if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'no-store');
	return response;
};

export const handleError: HandleServerError = ({ kind, error: caught, event }) => {
	if (kind !== 'unknown') return;
	const reference = newReference();
	logError('request.error', {
		reference,
		route: event.route.id ?? 'unknown',
		method: event.request.method,
		name: caught instanceof Error ? caught.name : 'unknown',
		message: caught instanceof Error ? caught.message : String(caught)
	});
	return { message: reference };
};
