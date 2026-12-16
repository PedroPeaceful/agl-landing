import { redirect } from '@sveltejs/kit';
import { canonicalPagePath, isValidGuid, routeForToken } from './links.js';
import { toErrorPage } from './errors.js';

/**
 * Legacy OutSystems URL compatibility (R-01):
 * `/LandingPage?OrganizationId=<guid>&ScreenName=<token>&ItemId=&Params=<json>`
 * 301s to the clean path with the GUID carried through.
 */
export async function legacyRedirect(url: URL): Promise<never> {
	const guid = (url.searchParams.get('OrganizationId') ?? '').trim();
	const token = (url.searchParams.get('ScreenName') ?? '').trim();
	const route = routeForToken(token);
	if (!guid || !route)
		toErrorPage(new Error('Unknown legacy token or missing organisation'), {
			route: 'legacy',
			token: token.slice(0, 40)
		});
	if (!isValidGuid(guid))
		toErrorPage(new Error('Invalid organisation GUID on legacy URL'), { route: 'legacy' });

	let itemId: string | undefined;
	if (route.token === 'PTP_TENDER') {
		itemId = (url.searchParams.get('ItemId') ?? '').trim() || undefined;
		if (!itemId)
			toErrorPage(new Error('Tender detail legacy URL has no ItemId'), {
				route: 'legacy',
				token: route.token
			});
	}

	let start: string | undefined;
	if (route.token === 'PTP_TENDERS') {
		const params = url.searchParams.get('Params');
		if (params) {
			try {
				const parsed = JSON.parse(params) as { StartIndex?: number | string };
				if (parsed.StartIndex !== undefined && Number(parsed.StartIndex) > 0)
					start = String(Number(parsed.StartIndex));
			} catch {
				/* Malformed Params: the first page is still the right destination. */
			}
		}
	}

	const target = `/${canonicalPagePath(route, guid, itemId)}`;
	redirect(301, start ? `${target}?start=${encodeURIComponent(start)}` : target);
}
