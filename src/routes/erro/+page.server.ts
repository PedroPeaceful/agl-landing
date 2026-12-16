import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const raw = url.searchParams.get('ref');
	return { reference: raw && raw.length <= 64 ? raw : null };
};
