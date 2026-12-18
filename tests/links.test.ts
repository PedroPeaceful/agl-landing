import { describe, expect, it } from 'vitest';
import {
	PAGE_ROUTES,
	canonicalPagePath,
	isValidGuid,
	pagePath,
	routeForToken
} from '../src/lib/server/links.js';
import { legacyRedirect } from '../src/lib/server/legacy.js';

const guid = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';

describe('clean public URLs (R-25)', () => {
	it('builds the static Canideos path without a query signature', () => {
		expect(pagePath(PAGE_ROUTES.CANIDEOS_PETCREATE, guid)).toBe(
			'/licenca-animal/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/pedido'
		);
	});

	it('normalises GUID case in the canonical path', () => {
		expect(canonicalPagePath(PAGE_ROUTES.CANIDEOS_PETCREATE, guid.toUpperCase())).toBe(
			`licenca-animal/${guid}/pedido`
		);
	});

	it('validates the GUID shape and resolves only known legacy tokens', () => {
		expect(isValidGuid(guid)).toBe(true);
		expect(isValidGuid('not-a-guid')).toBe(false);
		expect(routeForToken('canideos_petcreate')?.group).toBe('licenca-animal');
		expect(routeForToken('UNKNOWN')).toBeNull();
	});

	it('maps PAMA annual plan legacy URLs to the clean plano-anual path', async () => {
		let thrown: { status?: number; location?: string } | undefined;
		try {
			await legacyRedirect(
				new URL(
					`https://example.test/LandingPage?OrganizationId=${guid}&ScreenName=PAMA_ACTIVITIES`
				)
			);
		} catch (error) {
			thrown = error as { status?: number; location?: string };
		}
		expect(thrown?.status).toBe(301);
		expect(thrown?.location).toBe(`/movimento-associativo/${guid}/plano-anual`);
	});

	it('maps PAMA ad-hoc legacy URLs to the clean pedido-extraordinario path', async () => {
		let thrown: { status?: number; location?: string } | undefined;
		try {
			await legacyRedirect(
				new URL(
					`https://example.test/LandingPage?OrganizationId=${guid}&ScreenName=PAMA_ADHOCREQUEST`
				)
			);
		} catch (error) {
			thrown = error as { status?: number; location?: string };
		}
		expect(thrown?.status).toBe(301);
		expect(thrown?.location).toBe(`/movimento-associativo/${guid}/pedido-extraordinario`);
	});

	it('maps PAMA calendar legacy URLs to the clean calendario-actividades path', async () => {
		let thrown: { status?: number; location?: string } | undefined;
		try {
			await legacyRedirect(
				new URL(
					`https://example.test/LandingPage?OrganizationId=${guid}&ScreenName=PAMA_CALENDARVIEW`
				)
			);
		} catch (error) {
			thrown = error as { status?: number; location?: string };
		}
		expect(thrown?.status).toBe(301);
		expect(thrown?.location).toBe(`/movimento-associativo/${guid}/calendario-actividades`);
	});

	it('maps legacy URLs to the clean path with the GUID carried through', async () => {
		let thrown: { status?: number; location?: string } | undefined;
		try {
			await legacyRedirect(
				new URL(
					`https://example.test/LandingPage?OrganizationId=${guid}&ScreenName=CANIDEOS_PETCREATE`
				)
			);
		} catch (error) {
			thrown = error as { status?: number; location?: string };
		}
		expect(thrown?.status).toBe(301);
		expect(thrown?.location).toBe(`/licenca-animal/${guid}/pedido`);
	});

	it('maps the tender list legacy Params.StartIndex to ?start=', async () => {
		let thrown: { status?: number; location?: string } | undefined;
		try {
			await legacyRedirect(
				new URL(
					`https://example.test/LandingPage?OrganizationId=${guid}&ScreenName=PTP_TENDERS&Params=${encodeURIComponent('{"StartIndex":20}')}`
				)
			);
		} catch (error) {
			thrown = error as { status?: number; location?: string };
		}
		expect(thrown?.status).toBe(301);
		expect(thrown?.location).toBe(`/concursos-publicos/${guid}/concursos?start=20`);
	});

	it('routes the tender detail legacy ItemId to the nested clean path', async () => {
		let thrown: { status?: number; location?: string } | undefined;
		try {
			await legacyRedirect(
				new URL(
					`https://example.test/LandingPage?OrganizationId=${guid}&ScreenName=PTP_TENDER&ItemId=abc-123`
				)
			);
		} catch (error) {
			thrown = error as { status?: number; location?: string };
		}
		expect(thrown?.status).toBe(301);
		expect(thrown?.location).toBe(`/concursos-publicos/${guid}/concursos/abc-123`);
	});
});
