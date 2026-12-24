import { describe, expect, it } from 'vitest';
import {
	activityInMonth,
	associationFilterLabel,
	buildAssociations,
	currentMonthInLisbon,
	filterActivitiesByAssociations,
	formatCalendarDateRange,
	formatCalendarDateTime,
	generateAssociationColors,
	isSameCalendarDate,
	isValidIsoDate,
	monthWindow,
	type CalendarActivity
} from '../src/lib/calendar-utils.js';
import {
	DEFAULT_PAMA_ACCEPTED_STATUS_GUID,
	readConfig
} from '../src/lib/server/config.js';

describe('association colour algorithm (ADR-08)', () => {
	it('matches the recorded as-is outputs including the live Mercado de Natal association', () => {
		expect(generateAssociationColors('Associação Recreativa de São João (teste)')).toEqual({
			backgroundColor: '#5F86CE',
			textColor: '#0E1A2F'
		});
		expect(generateAssociationColors('Associação de Teste')).toEqual({
			backgroundColor: '#7274E3',
			textColor: '#070722'
		});
		expect(generateAssociationColors('Câmara Municipal do Barreiro')).toEqual({
			backgroundColor: '#BC4EE4',
			textColor: '#0E0312'
		});
		expect(generateAssociationColors('Junta de Freguesia AGL')).toEqual({
			backgroundColor: '#7AA22A',
			textColor: '#25310D'
		});
	});

	it('is deterministic per association name', () => {
		expect(generateAssociationColors('Associação de Teste')).toEqual(
			generateAssociationColors('Associação de Teste')
		);
		expect(generateAssociationColors('Associação de Teste')).not.toEqual(
			generateAssociationColors('Outra Associação')
		);
	});

	it('returns uppercase six-digit hex colours', () => {
		const colors = generateAssociationColors('Associação de Teste');
		expect(colors.backgroundColor).toMatch(/^#[0-9A-F]{6}$/);
		expect(colors.textColor).toMatch(/^#[0-9A-F]{6}$/);
	});
});

describe('calendar window and helpers', () => {
	it('computes the OnInitialize window: 1st - 7 days to 28th + 14 days', () => {
		expect(monthWindow(2026, 11)).toEqual({ startDate: '2026-11-24', endDate: '2027-01-11' });
		expect(monthWindow(2026, 0)).toEqual({ startDate: '2025-12-25', endDate: '2026-02-11' });
		expect(monthWindow(2026, 1)).toEqual({ startDate: '2026-01-25', endDate: '2026-03-14' });
	});

	it('resolves the current month in Lisbon and validates ISO dates', () => {
		expect(currentMonthInLisbon(new Date('2026-12-31T23:30:00Z'))).toEqual({
			year: 2026,
			monthIndex: 11
		});
		expect(isValidIsoDate('2026-12-18')).toBe(true);
		expect(isValidIsoDate('2026-02-30')).toBe(false);
		expect(isValidIsoDate('18-12-2026')).toBe(false);
	});

	it('formats calendar instants once in pt-PT and Europe/Lisbon', () => {
		expect(formatCalendarDateTime('2026-12-12T17:00:00Z')).toBe('12/12/2026 17:00');
		expect(formatCalendarDateTime('2026-06-12T23:30:00Z')).toBe('13/06/2026 00:30');
		expect(
			formatCalendarDateRange('2026-12-12T17:00:00Z', '2026-12-25T22:00:00Z')
		).toBe('12/12/2026 17:00 - 25/12/2026 22:00');
		expect(isSameCalendarDate('2026-12-12T17:00:00Z', '2026-12-12T22:00:00Z')).toBe(true);
		expect(isSameCalendarDate('2026-12-12T17:00:00Z', '2026-12-13T22:00:00Z')).toBe(false);
	});

	it('builds one option per association and filters activities by association name', () => {
		const reviewed = '9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3';
		const other = '8e2962c8-a919-46cf-a7fd-0c29c5e531c7';
		const activities: CalendarActivity[] = [
			{
				id: 'a1',
				planId: 'p1',
				activityTitle: 'Mercado',
				location: 'Parque',
				description: '',
				plannedStartDate: '2026-12-12T17:00:00Z',
				plannedEndDate: '2026-12-25T22:00:00Z',
				associationName: 'Associação Recreativa de São João (teste)',
				planStatusId: reviewed
			},
			{
				id: 'a2',
				planId: 'p1',
				activityTitle: 'Concerto',
				location: 'Praça',
				description: '',
				plannedStartDate: '2026-12-18T10:00:00Z',
				plannedEndDate: '2026-12-18T12:00:00Z',
				associationName: 'Associação Recreativa de São João (teste)',
				planStatusId: reviewed
			},
			{
				id: 'a3',
				planId: 'p2',
				activityTitle: 'Feira',
				location: 'Rua',
				description: '',
				plannedStartDate: '2026-12-18T10:00:00Z',
				plannedEndDate: '2026-12-18T12:00:00Z',
				associationName: 'Associação de Teste',
				planStatusId: other
			}
		];
		// Only plans in the reviewed status reach the dropdown, and a repeated association
		// collapses into a single option that keeps every plan id behind it.
		expect(buildAssociations(activities, [reviewed])).toEqual([
			{ associationName: 'Associação Recreativa de São João (teste)', planIds: ['p1'] }
		]);
		expect(buildAssociations(activities, [])).toHaveLength(2);
		expect(filterActivitiesByAssociations(activities, [])).toHaveLength(3);
		expect(
			filterActivitiesByAssociations(activities, [
				'Associação Recreativa de São João (teste)'
			]).map((item) => item.id)
		).toEqual(['a1', 'a2']);
	});

	it('defaults and overrides the PAMA accepted status GUID in config', () => {
		expect(readConfig({ CREATIO_MODE: 'fixture' }).pamaAcceptedStatusGuid).toBe(
			DEFAULT_PAMA_ACCEPTED_STATUS_GUID
		);
		expect(
			readConfig({
				CREATIO_MODE: 'fixture',
				PAMA_ACCEPTED_STATUS_GUID: '9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3'
			}).pamaAcceptedStatusGuid
		).toBe('9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3');
		expect(() =>
			readConfig({ CREATIO_MODE: 'fixture', PAMA_ACCEPTED_STATUS_GUID: 'not-a-guid' })
		).toThrow();
	});

	it('accepts a comma-separated list of accepted status GUIDs', () => {
		const config = readConfig({
			CREATIO_MODE: 'fixture',
			PAMA_ACCEPTED_STATUS_GUID:
				'8e2962c8-a919-46cf-a7fd-0c29c5e531c7, 9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3'
		});
		expect(config.pamaAcceptedStatusGuids).toEqual([
			'8e2962c8-a919-46cf-a7fd-0c29c5e531c7',
			'9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3'
		]);
		expect(config.pamaAcceptedStatusGuid).toBe('8e2962c8-a919-46cf-a7fd-0c29c5e531c7');
		expect(() =>
			readConfig({
				CREATIO_MODE: 'fixture',
				PAMA_ACCEPTED_STATUS_GUID: '8e2962c8-a919-46cf-a7fd-0c29c5e531c7,oops'
			})
		).toThrow();
	});

	it('strips dashboard-style quotes around configured GUIDs before validation', () => {
		const quoted = readConfig({
			CREATIO_MODE: 'fixture',
			PAMA_ACCEPTED_STATUS_GUID: '"9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3"',
			PTP_DRAFT_STATUS_GUID: "'7e64ae73-ce3e-4024-a74e-82bcc1bad04b'",
			PTP_PUBLISHED_STATUS_GUID: '"65f01e85-69cb-43be-84c6-11016615cc83"'
		});
		expect(quoted.pamaAcceptedStatusGuids).toEqual([
			'9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3'
		]);
		expect(quoted.ptpDraftStatusGuid).toBe('7e64ae73-ce3e-4024-a74e-82bcc1bad04b');
		expect(quoted.ptpPublishedStatusGuid).toBe('65f01e85-69cb-43be-84c6-11016615cc83');
	});

	it('labels the association filter as a plain placeholder or as a count', () => {
		expect(associationFilterLabel(0)).toBe('Todas as Associações');
		expect(associationFilterLabel(5)).toBe('Todas (5)');
		expect(associationFilterLabel(0, 'en-GB')).toBe('All associations');
		expect(associationFilterLabel(5, 'en-GB')).toBe('All (5)');
	});

	it('scopes activities to the displayed month', () => {
		const activity: CalendarActivity = {
			id: 'a1',
			planId: 'p1',
			activityTitle: 'Mercado de Natal',
			location: 'Parque',
			description: '',
			plannedStartDate: '2026-12-12T17:00:00Z',
			plannedEndDate: '2026-12-25T22:00:00Z',
			associationName: 'Associação Recreativa de São João (teste)',
			planStatusId: '9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3'
		};
		expect(activityInMonth(activity, 2026, 11)).toBe(true);
		expect(activityInMonth(activity, 2027, 0)).toBe(false);
		expect(activityInMonth(activity, 2026, 10)).toBe(false);

		const spanning: CalendarActivity = {
			...activity,
			plannedStartDate: '2026-12-28T09:00:00Z',
			plannedEndDate: '2027-01-03T18:00:00Z'
		};
		expect(activityInMonth(spanning, 2026, 11)).toBe(true);
		expect(activityInMonth(spanning, 2027, 0)).toBe(true);
		expect(activityInMonth(spanning, 2027, 1)).toBe(false);
	});
});
