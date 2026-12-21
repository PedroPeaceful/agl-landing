import { describe, expect, it } from 'vitest';
import { parseErrorReference, safeRetryHref } from '../src/lib/server/error-page.js';

describe('Creatio error page helpers', () => {
	const reference = '859261dc-25bd-44b8-9a71-9b43e5b45651';

	it('accepts only UUID references generated for a failed call', () => {
		expect(parseErrorReference(reference)).toBe(reference);
		expect(parseErrorReference(`  ${reference.toUpperCase()}  `)).toBe(reference);
		expect(parseErrorReference('')).toBeNull();
		expect(parseErrorReference(null)).toBeNull();
		expect(parseErrorReference('not-a-reference')).toBeNull();
		expect(parseErrorReference('<script>alert(1)</script>')).toBeNull();
		expect(parseErrorReference('859261dc-25bd-44b8-9a71-9b43e5b4565')).toBeNull();
	});

	it('builds a same-origin retry path from the referer, preserving its query string', () => {
		const origin = 'https://landing.example.test';
		expect(safeRetryHref(`${origin}/movimento-associativo/abc/calendario-actividades`, origin)).toBe(
			'/movimento-associativo/abc/calendario-actividades'
		);
		expect(safeRetryHref(`${origin}/concursos-publicos/abc/concursos?start=10`, origin)).toBe(
			'/concursos-publicos/abc/concursos?start=10'
		);
	});

	it('rejects external, malformed and error-page referers', () => {
		const origin = 'https://landing.example.test';
		expect(safeRetryHref('https://evil.example/phish', origin)).toBeNull();
		expect(safeRetryHref(`${origin}/erro?ref=${reference}`, origin)).toBeNull();
		expect(safeRetryHref('not a url', origin)).toBeNull();
		expect(safeRetryHref(null, origin)).toBeNull();
		expect(safeRetryHref('', origin)).toBeNull();
	});
});
