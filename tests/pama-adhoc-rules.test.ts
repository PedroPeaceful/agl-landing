import { describe, expect, it } from 'vitest';
import {
	ADHOC_MESSAGES,
	EMPTY_ADHOC_VALUES,
	readAdhocFormValues,
	todayInLisbon,
	validateAdhocValues,
	type AdhocFormValues
} from '../src/lib/pama-adhoc-rules.js';
import {
	toAdhocInput,
	validateAdhocSubmission
} from '../src/lib/server/adhoc-validation.js';

const today = '2026-12-17';
const email = 'pedro.isidoro@peaceful-evolution.com';

const values = (): AdhocFormValues => ({
	...EMPTY_ADHOC_VALUES,
	subject: 'Pedido de Teste',
	description: '',
	desiredSupportStartDate: '2027-06-10T10:00',
	desiredSupportEndDate: '2027-06-10T12:00',
	associationName: 'Associação de Teste',
	associationNif: '509442013',
	requesterName: 'Pedro Isidoro',
	requesterEmail: email,
	requesterPhone: '+351912345678',
	logisticSupportRequested: 'Apoio logístico de teste',
	requestedAmount: '1500'
});

describe('PAMA ad-hoc request rules', () => {
	it('requires every field except description', () => {
		const errors = validateAdhocValues(EMPTY_ADHOC_VALUES, today);
		expect(errors.subject).toBe('Campo obrigatório');
		expect(errors.description).toBeUndefined();
		expect(errors.desiredSupportStartDate).toBe('Campo obrigatório');
		expect(errors.desiredSupportEndDate).toBe('Campo obrigatório');
		expect(errors.associationName).toBe('Campo obrigatório');
		expect(errors.associationNif).toBe('Campo obrigatório');
		expect(errors.requesterName).toBe('Campo obrigatório');
		expect(errors.requesterEmail).toBe('Campo obrigatório');
		expect(errors.requesterPhone).toBe('Campo obrigatório');
		expect(errors.logisticSupportRequested).toBe('Campo obrigatório');
		expect(errors.requestedAmount).toBe('Campo obrigatório');
	});

	it('accepts valid values with the testing email and optional description empty', () => {
		expect(validateAdhocValues(values(), today)).toEqual({});
	});

	it('validates NIF, email and phone in Portuguese', () => {
		const errors = validateAdhocValues(
			{
				...values(),
				associationNif: '123456788',
				requesterEmail: 'invalido',
				requesterPhone: '123'
			},
			today
		);
		expect(errors.associationNif).toBe('NIF inválido');
		expect(errors.requesterEmail).toBe('Email inválido');
		expect(errors.requesterPhone).toBe('Telefone inválido');
	});

	it('enforces the e-mail 50-character limit from the ad-hoc form', () => {
		const longEmail = `${'a'.repeat(45)}@exemplo.pt`;
		const errors = validateAdhocValues({ ...values(), requesterEmail: longEmail }, today);
		expect(errors.requesterEmail).toBe('Email inválido');
	});

	it('requires the start date to be strictly after today and end not before start', () => {
		const errors = validateAdhocValues(
			{
				...values(),
				desiredSupportStartDate: `${today}T23:00`,
				desiredSupportEndDate: '2026-12-16T10:00'
			},
			today
		);
		expect(errors.desiredSupportStartDate).toBe(ADHOC_MESSAGES.startAfterToday);
		expect(errors.desiredSupportEndDate).toBe(ADHOC_MESSAGES.endBeforeStart);
	});

	it('requires a positive amount and rejects non-numeric values', () => {
		expect(validateAdhocValues({ ...values(), requestedAmount: '0' }, today).requestedAmount).toBe(
			'O montante solicitado tem de ser um número superior a zero.'
		);
		expect(
			validateAdhocValues({ ...values(), requestedAmount: '-10' }, today).requestedAmount
		).toBe('O montante solicitado tem de ser um número superior a zero.');
		expect(
			validateAdhocValues({ ...values(), requestedAmount: 'abc' }, today).requestedAmount
		).toBe('Valor decimal inválido');
	});

	it('rejects invalid datetime values with a Portuguese message', () => {
		const errors = validateAdhocValues(
			{ ...values(), desiredSupportStartDate: '2027-02-30T10:00' },
			today
		);
		expect(errors.desiredSupportStartDate).toBe('Data inválida');
	});

	it('reads the FormData and maps the payload for Creatio', () => {
		const form = new FormData();
		for (const [key, value] of Object.entries(values())) form.set(key, value);
		const parsed = readAdhocFormValues(form);
		expect(parsed.requesterEmail).toBe(email);
		const result = validateAdhocSubmission(form, today);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const input = toAdhocInput('557bb62a-a037-4bc6-9f7f-5ac11a2f7094', result.values);
		expect(input).toEqual({
			organizationId: '557bb62a-a037-4bc6-9f7f-5ac11a2f7094',
			subject: 'Pedido de Teste',
			description: '',
			desiredSupportStartDate: '2027-06-10T10:00:00',
			desiredSupportEndDate: '2027-06-10T12:00:00',
			associationName: 'Associação de Teste',
			associationNif: '509442013',
			requesterName: 'Pedro Isidoro',
			requesterEmail: email,
			requesterPhone: '+351912345678',
			logisticSupportRequested: 'Apoio logístico de teste',
			requestedAmount: 1500
		});
	});

	it('returns field errors from FormData and computes Lisbon today', () => {
		const form = new FormData();
		for (const [key, value] of Object.entries({ ...values(), requestedAmount: '0' }))
			form.set(key, value);
		const result = validateAdhocSubmission(form, today);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.requestedAmount).toBe(ADHOC_MESSAGES.amountPositive);
		expect(todayInLisbon(new Date('2026-12-17T23:30:00Z'))).toBe('2026-12-17');
	});
});
