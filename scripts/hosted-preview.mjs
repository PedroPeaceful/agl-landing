import { createServer } from 'node:http';
import { once } from 'node:events';
import { createServer as createViteServer } from 'vite';
import { admitsPreview, readHostedPreview, resolvePreviewOrigin } from '../src/lib/server/hosted-preview.ts';

const account = process.env.DSH_EVO_PREVIEW_ACCOUNT;
const domain = process.env.DSH_EVO_PREVIEW_HOST;
if (
	!account ||
	!/^[a-z0-9-]+$/.test(account) ||
	!domain ||
	!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain)
)
	throw new Error('Run hosted preview inside a Dash workspace with preview support.');

let vite;
let preview;
// Dash keeps loopback Host headers for compatibility with other preview servers.
// Its authenticated gateway supplies the original public host in this reserved header.
const publicHost = (request) =>
	typeof request.headers['x-dsh-preview-host'] === 'string'
		? request.headers['x-dsh-preview-host']
		: (request.headers.host ?? null);
const server = createServer((request, response) => {
	if (
		!preview ||
		!admitsPreview(
			preview,
			publicHost(request),
			String(request.headers['x-dsh-preview-key'] ?? ''),
			request.method,
			typeof request.headers.origin === 'string' ? request.headers.origin : null
		)
	) {
		response.writeHead(403, { 'cache-control': 'no-store' }).end('Private preview only');
		return;
	}
	request.headers.host = new URL(preview.origin).host;
	response.setHeader('Content-Security-Policy', `frame-ancestors ${preview.parentOrigin}`);
	response.setHeader('Cache-Control', 'private, no-store');
	if (!vite) response.writeHead(503).end('Preview starting');
	else vite.middlewares(request, response);
});
// Registered before Vite's WebSocket listener; rejected sockets cannot complete an upgrade.
server.on('upgrade', (request, socket) => {
	if (
		!preview ||
		!admitsPreview(
			preview,
			publicHost(request),
			String(request.headers['x-dsh-preview-key'] ?? ''),
			request.method,
			typeof request.headers.origin === 'string' ? request.headers.origin : null
		)
	) {
		socket.destroy();
		return;
	}
	request.headers.host = new URL(preview.origin).host;
});

let closing;
const close = () =>
	(closing ??= (async () => {
		await vite?.close();
		server.closeAllConnections();
		await new Promise((resolve) => server.close(resolve));
	})());
for (const signal of ['SIGINT', 'SIGTERM'])
	process.once(signal, () => {
		void close();
	});

try {
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	const address = server.address();
	if (!address || typeof address === 'string') throw new Error('Preview listener unavailable.');
	process.env.DASH_HOSTED_PREVIEW = '1';
	const publicPort = new URL(process.env.DSH_EVO_PREVIEW_PARENT_ORIGIN).port;
	process.env.DASH_PREVIEW_ORIGIN = resolvePreviewOrigin(process.env, address.port);
	preview = readHostedPreview(process.env, true);
	vite = await createViteServer({
		server: {
			middlewareMode: true,
			ws: {
				server,
				protocol: 'wss',
				host: new URL(preview.origin).hostname,
				clientPort: Number(publicPort || 443)
			}
		}
	});
	console.log(
		`Hosted app ready on port ${address.port}. Call preview_server with this port to open it.`
	);
} catch (error) {
	await close();
	throw error;
}
