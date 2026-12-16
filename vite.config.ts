import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { readHostedPreview } from './src/lib/server/hosted-preview.js';

const preview = readHostedPreview(process.env, process.env.NODE_ENV !== 'production');
const cloudflareAdapter = adapter();
// The guarded launcher authenticates the upstream before SvelteKit constructs its Request.
if (preview && typeof cloudflareAdapter.vite === 'object' && cloudflareAdapter.vite.getRequest) {
	const getRequest = cloudflareAdapter.vite.getRequest;
	cloudflareAdapter.vite.getRequest = (options) => getRequest({ ...options, base: preview.origin });
}

export default defineConfig({
	server: preview ? { allowedHosts: [new URL(preview.origin).hostname], hmr: false } : undefined,
	ssr: {
		optimizeDeps: {
			noDiscovery: true,
			exclude: ['@sveltejs/kit'],
			include: ['@lucide/svelte', 'zod']
		}
	},
	plugins: [
		tailwindcss(),
		sveltekit({
			paths: { origin: preview?.origin },
			outDir: 'svelte-kit',
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: cloudflareAdapter
		})
	]
});
