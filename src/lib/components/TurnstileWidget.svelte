<script lang="ts">
	let {
		siteKey,
		bypass,
		action,
		resetKey = 0,
		onReady
	}: {
		siteKey: string;
		bypass: boolean;
		action: string;
		resetKey?: number;
		onReady?: (api: { reset: () => void }) => void;
	} = $props();

	type TurnstileApi = {
		render: (
			element: HTMLElement,
			options: Record<string, unknown>
		) => string;
		remove: (widgetId: string) => void;
		reset: (widgetId: string) => void;
	};

	let container = $state<HTMLDivElement | undefined>();
	let token = $state('');
	let widgetId: string | null = null;
	const visible = $derived(Boolean(siteKey) && !bypass);

	let scriptPromise: Promise<TurnstileApi> | null = null;
	function loadTurnstile() {
		if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
		const host = window as unknown as { turnstile?: TurnstileApi };
		if (host.turnstile) return Promise.resolve(host.turnstile);
		scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
			const script = document.createElement('script');
			script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
			script.async = true;
			script.defer = true;
			script.onload = () => {
				const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
				if (api) resolve(api);
				else reject(new Error('Turnstile script loaded without an API'));
			};
			script.onerror = () => reject(new Error('Could not load Turnstile'));
			document.head.appendChild(script);
		});
		return scriptPromise;
	}

	$effect(() => {
		if (!visible || !container) return;
		let cancelled = false;
		void loadTurnstile()
			.then((api) => {
				if (cancelled || !container) return;
				widgetId = api.render(container, {
					sitekey: siteKey,
					action,
					theme: 'light',
					callback: (value: string) => {
						token = value;
					},
					'expired-callback': () => {
						token = '';
					},
					'error-callback': () => {
						token = '';
					}
				});
				onReady?.({
					reset: () => {
						token = '';
						if (widgetId) api.reset(widgetId);
					}
				});
			})
			.catch((error) => {
				console.error(JSON.stringify({ event: 'turnstile.script_error', message: String(error) }));
			});
		return () => {
			cancelled = true;
			const host = window as unknown as { turnstile?: TurnstileApi };
			if (widgetId && host.turnstile) {
				try {
					host.turnstile.remove(widgetId);
				} catch {
					/* widget already removed */
				}
			}
			widgetId = null;
		};
	});

	$effect(() => {
		void resetKey;
		if (!widgetId) return;
		token = '';
		const host = window as unknown as { turnstile?: TurnstileApi };
		try {
			host.turnstile?.reset(widgetId);
		} catch {
			/* ignore */
		}
	});
</script>

{#if visible}
	<div class="turnstile-wrap" bind:this={container}></div>
{:else if bypass}
	<input type="hidden" name="cf-turnstile-response" value="" />
{/if}
{#if visible}
	<input type="hidden" name="cf-turnstile-response" value={token} />
{/if}
