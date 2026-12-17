import { describe, expect, it } from 'vitest';
import {
	EMPTY_ACTIVITY_VALUES,
	EMPTY_HEADER_VALUES,
	PAMA_MESSAGES,
	attachmentMimeType,
	formatActivityDate,
	isAllowedAttachment,
	isValidNif,
	toCreatioDateTime,
	validateActivities,
	validateActivity,
	validateAnnualPlan,
	validateAnnualPlanHeader,
	validateAttachments,
	type ActivityValues,
	type AnnualPlanHeaderValues
} from '../src/lib/pama-rules.js';
import {
	toAnnualPlanInput,
	validateAnnualPlanSubmission
} from '../src/lib/server/pama-validation.js';

const currentYear = new Date().getFullYear();
const years = [currentYear, currentYear + 1];
const email = 'pedro.isidoro@peaceful-evolution.com';

const header = (): AnnualPlanHeaderValues => ({
	...EMPTY_HEADER_VALUES,
	associationName: 'Associação de Teste',
	associationNif: '509442013',
	planYear: String(years[1]),
	planTitle: 'Plano Anual de Teste',
	summary: 'Resumo do plano anual de teste.',
	requesterName: 'Pedro Isidoro',
	requesterPhone: '+351912345678',
	requesterEmail: email
});

const activity = (): ActivityValues => ({
	...EMPTY_ACTIVITY_VALUES,
	title: 'Atividade de Teste',
	description: 'Descrição da atividade de teste.',
	location: 'Barreiro',
	plannedStartDate: `${years[1]}-06-10T10:00`,
	plannedEndDate: `${years[1]}-06-10T12:00`,
	requestedBudget: '1500',
	expectedParticipants: '50',
	requestedLogisticSupport: 'Mesas e cadeiras'
});

describe('PAMA annual plan rules', () => {
	it('accepts a valid Portuguese NIF and rejects invalid ones', () => {
		expect(isValidNif('509442013')).toBe(true);
		expect(isValidNif('123456788')).toBe(false);
		expect(isValidNif('50944201')).toBe(false);
		expect(isValidNif('')).toBe(false);
	});

	it('validates all Portuguese required messages on an empty step 1', () => {
		const errors = validateAnnualPlanHeader(EMPTY_HEADER_VALUES, years);
		expect(errors.associationName).toBe('Campo obrigatório');
		expect(errors.associationNif).toBe('Campo obrigatório');
		expect(errors.planYear).toBe('Campo obrigatório');
		expect(errors.planTitle).toBe('Campo obrigatório');
		expect(errors.summary).toBe('Campo obrigatório');
		expect(errors.requesterName).toBe('Campo obrigatório');
		expect(errors.requesterPhone).toBe('Campo obrigatório');
		expect(errors.requesterEmail).toBe('Campo obrigatório');
	});

	it('validates NIF, e-mail, phone and plan year formats', () => {
		const errors = validateAnnualPlanHeader(
			{
				...header(),
				associationNif: '123456788',
				requesterEmail: 'invalido',
				requesterPhone: '123',
				planYear: String(years[1] + 2)
			},
			years
		);
		expect(errors.associationNif).toBe('NIF inválido');
		expect(errors.requesterEmail).toBe('Email inválido');
		expect(errors.requesterPhone).toBe('Telefone inválido');
		expect(errors.planYear).toBeTruthy();
	});

	it('accepts a valid step 1 header', () => {
		expect(validateAnnualPlanHeader(header(), years)).toEqual({});
	});

	it('requires every activity field', () => {
		const errors = validateActivity(EMPTY_ACTIVITY_VALUES);
		expect(errors.title).toBe('Campo obrigatório');
		expect(errors.description).toBe('Campo obrigatório');
		expect(errors.location).toBe('Campo obrigatório');
		expect(errors.plannedStartDate).toBe('Campo obrigatório');
		expect(errors.plannedEndDate).toBe('Campo obrigatório');
		expect(errors.requestedBudget).toBe('Campo obrigatório');
		expect(errors.expectedParticipants).toBe('Campo obrigatório');
		expect(errors.requestedLogisticSupport).toBe('Campo obrigatório');
	});

	it('validates activity date order, negative budget and participants', () => {
		const errors = validateActivity({
			...activity(),
			plannedStartDate: `${years[1]}-06-10T12:00`,
			plannedEndDate: `${years[1]}-06-10T10:00`,
			requestedBudget: '-5',
			expectedParticipants: '0'
		});
		expect(errors.plannedEndDate).toBe(PAMA_MESSAGES.dateOrder);
		expect(errors.requestedBudget).toBe(PAMA_MESSAGES.budgetNegative);
		expect(errors.expectedParticipants).toBe(PAMA_MESSAGES.participants);
	});

	it('accepts a valid activity and rejects zero activities', () => {
		expect(validateActivity(activity())).toEqual({});
		const result = validateActivities([]);
		expect(result.activities).toBe(
			'Nenhuma atividade adicionada a este plano. Adicione pelo menos uma atividade.'
		);
	});

	it('validates attachment count, size and file types', () => {
		const ok = Array.from({ length: 5 }, (_, index) => ({
			name: `doc-${index}.pdf`,
			size: 1024,
			type: 'application/pdf'
		}));
		expect(validateAttachments(ok)).toBeUndefined();
		expect(validateAttachments([...ok, { name: 'extra.pdf', size: 10, type: 'application/pdf' }])).toBe(
			PAMA_MESSAGES.attachmentsTooMany
		);
		expect(
			validateAttachments([{ name: 'grande.pdf', size: 5 * 1024 * 1024 + 1, type: 'application/pdf' }])
		).toBe('O ficheiro grande.pdf é maior que 5 MB. Escolha um ficheiro mais pequeno.');
		expect(validateAttachments([{ name: 'ficheiro.exe', size: 10, type: 'application/x-msdownload' }])).toBe(
			PAMA_MESSAGES.attachmentsType
		);
		expect(isAllowedAttachment({ name: 'foto.jpg', type: 'image/jpeg' })).toBe(true);
		expect(isAllowedAttachment({ name: 'doc.docx', type: '' })).toBe(true);
		expect(attachmentMimeType({ name: 'doc.docx', type: '' })).toBe(
			'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
		);
	});

	it('formats dates and normalises datetime wire values', () => {
		expect(toCreatioDateTime('2027-06-10T10:00')).toBe('2027-06-10T10:00:00');
		expect(formatActivityDate('2027-06-10T10:00')).toBe('10/06/2027');
	});

	it('validates a complete plan including the testing e-mail', () => {
		const result = validateAnnualPlan(header(), [activity()], [], years);
		expect(result.hasErrors).toBe(false);
		expect(result.errors).toEqual({});
	});

	it('reads and validates a server FormData submission and maps it to the gateway payload', async () => {
		const form = new FormData();
		for (const [key, value] of Object.entries(header())) form.set(key, value);
		form.set('activities', JSON.stringify([activity()]));
		form.set(
			'attachments',
			new File([new Uint8Array([1, 2, 3])], 'plano.pdf', { type: 'application/pdf' })
		);
		const result = await validateAnnualPlanSubmission(form, years);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.header.requesterEmail).toBe(email);
		expect(result.data.attachments).toHaveLength(1);
		const input = toAnnualPlanInput('557bb62a-a037-4bc6-9f7f-5ac11a2f7094', result.data);
		expect(input.organizationId).toBe('557bb62a-a037-4bc6-9f7f-5ac11a2f7094');
		expect(input.planYear).toBe(years[1]);
		expect(input.activities[0]).toEqual({
			activityTitle: 'Atividade de Teste',
			activityDescription: 'Descrição da atividade de teste.',
			activityLocation: 'Barreiro',
			plannedStartDate: `${years[1]}-06-10T10:00:00`,
			plannedEndDate: `${years[1]}-06-10T12:00:00`,
			requestedBudget: 1500,
			expectedParticipants: 50,
			requestedLogisticSupport: 'Mesas e cadeiras'
		});
	});

	it('returns field-level server errors without calling Creatio for invalid data', async () => {
		const form = new FormData();
		for (const [key, value] of Object.entries({ ...header(), requesterEmail: 'invalido' }))
			form.set(key, value);
		form.set('activities', JSON.stringify([{ ...activity(), expectedParticipants: '0' }]));
		const result = await validateAnnualPlanSubmission(form, years);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.requesterEmail).toBe('Email inválido');
		expect(result.errors.activityErrors?.[0]?.expectedParticipants).toBe(PAMA_MESSAGES.participants);
	});
});
