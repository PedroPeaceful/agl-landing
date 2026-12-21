import type { PageServerLoad } from './$types';
import { parseErrorReference, safeRetryHref } from '#lib/server/error-page.js';

export const load: PageServerLoad = ({ url, request }) => {
	const reference = parseErrorReference(url.searchParams.get('ref'));
	const retryHref = safeRetryHref(request.headers.get('referer'), url.origin);
	return { reference, retryHref };
};
