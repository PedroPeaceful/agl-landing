import { describe, expect, it } from 'vitest';
import {
	DEFAULT_PTP_CATEGORY_COLOR_CODES,
	DEFAULT_PTP_STATUS_COLOR_CODES,
	formatPtpDeadline,
	paginationPages,
	parsePtpColorMap,
	parseStartIndex,
	resolvePtpColor,
	tenderPageHref
} from '../src/lib/ptp-utils.js';
import {
	DEFAULT_PTP_DRAFT_STATUS_GUID,
	DEFAULT_PTP_PUBLISHED_STATUS_GUID,
	readConfig
} from '../src/lib/server/config.js';

describe('PTP tender catalogue utilities', () => {
	it('parses the guid:colour mini-protocol and ignores malformed entries', () => {
		const map = parsePtpColorMap(
			'65f01e85-69cb-43be-84c6-11016615cc83:Blue;\nnot-a-guid:red; bf100fdb-940e-4544-a0f9-f1ff613a14d6:unknown; 1dcc46ce-bc24-45d6-8c6c-e3f81ed90803:teal'
		);
		expect(map).toEqual({
			'65f01e85-69cb-43be-84c6-11016615cc83': 'blue',
			'1dcc46ce-bc24-45d6-8c6c-e3f81ed90803': 'teal'
		});
		expect(resolvePtpColor(map, '65F01E85-69CB-43BE-84C6-11016615CC83')).toBe('blue');
		expect(resolvePtpColor(map, '7e64ae73-ce3e-4024-a74e-82bcc1bad04b')).toBe('primary');
		expect(resolvePtpColor(map, null)).toBe('primary');
	});

	it('maps the documented default colour codes', () => {
		const statuses = parsePtpColorMap(DEFAULT_PTP_STATUS_COLOR_CODES);
		expect(statuses).toMatchObject({
			'1dcc46ce-bc24-45d6-8c6c-e3f81ed90803': 'teal',
			'65f01e85-69cb-43be-84c6-11016615cc83': 'blue',
			'bf100fdb-940e-4544-a0f9-f1ff613a14d6': 'yellow',
			'd0ad30c4-ef88-4b7c-ac9e-58c92615f702': 'red'
		});
		const categories = parsePtpColorMap(DEFAULT_PTP_CATEGORY_COLOR_CODES);
		expect(categories).toEqual({
			'2e961888-71f0-41e4-aa07-90f33e776ed5': 'indigo',
			'6d033c48-c916-4b94-b871-4e68c55f0561': 'orange',
			'a0b9ba1e-2278-4f2f-bca2-83bdbf5cd750': 'violet'
		});
	});

	it('formats deadlines in pt-PT once (winter and summer Lisbon time)', () => {
		expect(formatPtpDeadline('2026-11-30T00:00:00Z')).toBe('30/11/2026 00:00');
		expect(formatPtpDeadline('2026-09-04T11:00:00Z')).toBe('04/09/2026 12:00');
		expect(formatPtpDeadline('')).toBe('');
		expect(formatPtpDeadline('invalid')).toBe('invalid');
	});

	it('parses start offsets and builds clean pagination links', () => {
		const base = '/concursos-publicos/guid/concursos';
		expect(parseStartIndex(null)).toBe(0);
		expect(parseStartIndex('20')).toBe(20);
		expect(parseStartIndex('-5')).toBe(0);
		expect(parseStartIndex('abc')).toBe(0);
		expect(tenderPageHref(base, 1)).toBe(base);
		expect(tenderPageHref(base, 2)).toBe(`${base}?start=10`);
		expect(tenderPageHref(base, 3)).toBe(`${base}?start=20`);
		expect(paginationPages(20)).toEqual([1, 2]);
		expect(paginationPages(0)).toEqual([]);
		expect(paginationPages(11)).toEqual([1, 2]);
	});

	it('defaults and overrides the PTP status/colour configuration', () => {
		const config = readConfig({ CREATIO_MODE: 'fixture' });
		expect(config.ptpDraftStatusGuid).toBe(DEFAULT_PTP_DRAFT_STATUS_GUID);
		expect(config.ptpPublishedStatusGuid).toBe(DEFAULT_PTP_PUBLISHED_STATUS_GUID);
		expect(config.ptpStatusColors['65f01e85-69cb-43be-84c6-11016615cc83']).toBe('blue');
		expect(config.ptpCategoryColors['6d033c48-c916-4b94-b871-4e68c55f0561']).toBe('orange');

		const custom = readConfig({
			CREATIO_MODE: 'fixture',
			PTP_DRAFT_STATUS_GUID: '11111111-1111-4111-8111-111111111111',
			PTP_PUBLISHED_STATUS_GUID: '22222222-2222-4222-8222-222222222222',
			PTP_STATUS_COLOR_CODES: '22222222-2222-4222-8222-222222222222:red',
			PTP_CATEGORY_COLOR_CODES: '33333333-3333-4333-8333-333333333333:teal'
		});
		expect(custom.ptpDraftStatusGuid).toBe('11111111-1111-4111-8111-111111111111');
		expect(custom.ptpPublishedStatusGuid).toBe('22222222-2222-4222-8222-222222222222');
		expect(custom.ptpStatusColors).toEqual({
			'22222222-2222-4222-8222-222222222222': 'red'
		});
		expect(custom.ptpCategoryColors).toEqual({
			'33333333-3333-4333-8333-333333333333': 'teal'
		});
		expect(() =>
			readConfig({ CREATIO_MODE: 'fixture', PTP_DRAFT_STATUS_GUID: 'not-a-guid' })
		).toThrow();
	});
});
