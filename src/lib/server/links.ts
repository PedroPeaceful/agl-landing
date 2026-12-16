export type VerticalGroup = 'licenca-animal' | 'movimento-associativo' | 'concursos-publicos';

export type PageRoute = {
	token: string;
	group: VerticalGroup;
	page: string;
	needsItem?: boolean;
};

export const PAGE_ROUTES = {
	CANIDEOS_PETCREATE: { token: 'CANIDEOS_PETCREATE', group: 'licenca-animal', page: 'pedido' },
	PAMA_ACTIVITIES: {
		token: 'PAMA_ACTIVITIES',
		group: 'movimento-associativo',
		page: 'plano-anual'
	},
	PAMA_ADHOCREQUEST: {
		token: 'PAMA_ADHOCREQUEST',
		group: 'movimento-associativo',
		page: 'pedido-extraordinario'
	},
	PAMA_CALENDARVIEW: {
		token: 'PAMA_CALENDARVIEW',
		group: 'movimento-associativo',
		page: 'calendario-actividades'
	},
	PTP_TENDERS: { token: 'PTP_TENDERS', group: 'concursos-publicos', page: 'concursos' },
	PTP_TENDER: {
		token: 'PTP_TENDER',
		group: 'concursos-publicos',
		page: 'concursos',
		needsItem: true
	}
} as const satisfies Record<string, PageRoute>;

export type RouteToken = keyof typeof PAGE_ROUTES;

export function routeForToken(token: string): PageRoute | null {
	const key = token.trim().toUpperCase();
	return (PAGE_ROUTES as Record<string, PageRoute>)[key] ?? null;
}

export function isRouteToken(token: string): token is RouteToken {
	return routeForToken(token) !== null;
}

export function canonicalPagePath(
	route: Pick<PageRoute, 'group' | 'page'>,
	guid: string,
	itemId?: string
) {
	const base = `${route.group}/${guid.trim().toLowerCase()}/${route.page}`;
	return itemId ? `${base}/${itemId.trim().toLowerCase()}` : base;
}

export function pagePath(
	route: Pick<PageRoute, 'group' | 'page'>,
	guid: string,
	itemId?: string
) {
	return `/${canonicalPagePath(route, guid, itemId)}`;
}

export const UUID_PATTERN =
	/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function isValidGuid(value: string) {
	return UUID_PATTERN.test(value.trim());
}
