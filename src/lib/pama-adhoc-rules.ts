import {
	isValidDateTimeLocal,
	isValidEmail,
	isValidNif,
	isValidPhone,
	toCreatioDateTime
} from './pama-rules.js';

export const ADHOC_MESSAGES = {
	required: 'Campo obrigatório',
	nif: 'NIF inválido',
	email: 'Email inválido',
	phone: 'Telefone inválido',
	date: 'Data inválida',
	startAfterToday: 'A data preferêncial de suporte tem de ser superior ao dia de hoje.',
	endBeforeStart: 'Data de fim deve ser maior ou igual que a data de início.',
	amountInvalid: 'Valor decimal inválido',
	amountPositive: 'O montante solicitado tem de ser um número superior a zero.',
	text: 'Texto inválido',
	generic: 'Ocorreu um erro. Por favor, tente novamente.'
} as const;

export const ADHOC_MAX_SUBJECT = 250;
export const ADHOC_MAX_DESCRIPTION = 2000;
export const ADHOC_MAX_ASSOCIATION_NAME = 250;
export const ADHOC_MAX_NIF = 9;
export const ADHOC_MAX_REQUESTER_NAME = 250;
export const ADHOC_MAX_EMAIL = 50;
export const ADHOC_MAX_PHONE = 50;
export const ADHOC_MAX_LOGISTIC = 2000;

export type AdhocFormValues = {
	subject: string;
	description: string;
	desiredSupportStartDate: string;
	desiredSupportEndDate: string;
	associationName: string;
	associationNif: string;
	requesterName: string;
	requesterEmail: string;
	requesterPhone: string;
	logisticSupportRequested: string;
	requestedAmount: string;
};

export type AdhocFormErrors = Partial<Record<keyof AdhocFormValues | 'form' | 'turnstile', string>>;

export const EMPTY_ADHOC_VALUES: AdhocFormValues = {
	subject: '',
	description: '',
	desiredSupportStartDate: '',
	desiredSupportEndDate: '',
	associationName: '',
	associationNif: '',
	requesterName: '',
	requesterEmail: '',
	requesterPhone: '',
	logisticSupportRequested: '',
	requestedAmount: ''
};

const DECIMAL_RE = /^-?\d+(?:[.,]\d+)?$/;

function text(formData: FormData, name: string) {
	const value = formData.get(name);
	return typeof value === 'string' ? value.trim() : '';
}

export function readAdhocFormValues(formData: FormData): AdhocFormValues {
	return {
		subject: text(formData, 'subject'),
		description: text(formData, 'description'),
		desiredSupportStartDate: text(formData, 'desiredSupportStartDate'),
		desiredSupportEndDate: text(formData, 'desiredSupportEndDate'),
		associationName: text(formData, 'associationName'),
		associationNif: text(formData, 'associationNif'),
		requesterName: text(formData, 'requesterName'),
		requesterEmail: text(formData, 'requesterEmail'),
		requesterPhone: text(formData, 'requesterPhone'),
		logisticSupportRequested: text(formData, 'logisticSupportRequested'),
		requestedAmount: text(formData, 'requestedAmount')
	};
}

/** Today's calendar date in Lisbon as YYYY-MM-DD, used for the start-date rule. */
export function todayInLisbon(now = new Date()) {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Lisbon',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
}

function required(errors: AdhocFormErrors, key: keyof AdhocFormValues, value: string) {
	if (!value) {
		errors[key] = ADHOC_MESSAGES.required;
		return false;
	}
	return true;
}

function maxLength(errors: AdhocFormErrors, key: keyof AdhocFormValues, value: string, max: number) {
	if (value.length > max && !errors[key]) errors[key] = ADHOC_MESSAGES.text;
}

export function validateAdhocValues(
	values: AdhocFormValues,
	today = todayInLisbon()
): AdhocFormErrors {
	const errors: AdhocFormErrors = {};
	const cleaned: AdhocFormValues = {
		subject: values.subject.trim(),
		description: values.description.trim(),
		desiredSupportStartDate: values.desiredSupportStartDate.trim(),
		desiredSupportEndDate: values.desiredSupportEndDate.trim(),
		associationName: values.associationName.trim(),
		associationNif: values.associationNif.trim(),
		requesterName: values.requesterName.trim(),
		requesterEmail: values.requesterEmail.trim(),
		requesterPhone: values.requesterPhone.trim(),
		logisticSupportRequested: values.logisticSupportRequested.trim(),
		requestedAmount: values.requestedAmount.trim()
	};

	if (required(errors, 'subject', cleaned.subject))
		maxLength(errors, 'subject', cleaned.subject, ADHOC_MAX_SUBJECT);
	if (cleaned.description) maxLength(errors, 'description', cleaned.description, ADHOC_MAX_DESCRIPTION);

	let startValid = false;
	if (required(errors, 'desiredSupportStartDate', cleaned.desiredSupportStartDate)) {
		if (!isValidDateTimeLocal(cleaned.desiredSupportStartDate)) {
			errors.desiredSupportStartDate = ADHOC_MESSAGES.date;
		} else {
			startValid = true;
			if (cleaned.desiredSupportStartDate.slice(0, 10) <= today)
				errors.desiredSupportStartDate = ADHOC_MESSAGES.startAfterToday;
		}
	}
	let endValid = false;
	if (required(errors, 'desiredSupportEndDate', cleaned.desiredSupportEndDate)) {
		if (!isValidDateTimeLocal(cleaned.desiredSupportEndDate)) {
			errors.desiredSupportEndDate = ADHOC_MESSAGES.date;
		} else {
			endValid = true;
		}
	}
	if (startValid && endValid) {
		const start = toCreatioDateTime(cleaned.desiredSupportStartDate);
		const end = toCreatioDateTime(cleaned.desiredSupportEndDate);
		if (end < start) errors.desiredSupportEndDate = ADHOC_MESSAGES.endBeforeStart;
	}

	if (required(errors, 'associationName', cleaned.associationName))
		maxLength(errors, 'associationName', cleaned.associationName, ADHOC_MAX_ASSOCIATION_NAME);
	if (required(errors, 'associationNif', cleaned.associationNif)) {
		if (cleaned.associationNif.length > ADHOC_MAX_NIF || !isValidNif(cleaned.associationNif))
			errors.associationNif = ADHOC_MESSAGES.nif;
	}
	if (required(errors, 'requesterName', cleaned.requesterName))
		maxLength(errors, 'requesterName', cleaned.requesterName, ADHOC_MAX_REQUESTER_NAME);
	if (required(errors, 'requesterEmail', cleaned.requesterEmail)) {
		if (
			cleaned.requesterEmail.length > ADHOC_MAX_EMAIL ||
			!isValidEmail(cleaned.requesterEmail)
		)
			errors.requesterEmail = ADHOC_MESSAGES.email;
	}
	if (required(errors, 'requesterPhone', cleaned.requesterPhone)) {
		if (cleaned.requesterPhone.length > ADHOC_MAX_PHONE || !isValidPhone(cleaned.requesterPhone))
			errors.requesterPhone = ADHOC_MESSAGES.phone;
	}
	if (required(errors, 'logisticSupportRequested', cleaned.logisticSupportRequested))
		maxLength(
			errors,
			'logisticSupportRequested',
			cleaned.logisticSupportRequested,
			ADHOC_MAX_LOGISTIC
		);
	if (required(errors, 'requestedAmount', cleaned.requestedAmount)) {
		if (!DECIMAL_RE.test(cleaned.requestedAmount)) {
			errors.requestedAmount = ADHOC_MESSAGES.amountInvalid;
		} else if (Number(cleaned.requestedAmount.replace(',', '.')) <= 0) {
			errors.requestedAmount = ADHOC_MESSAGES.amountPositive;
		}
	}
	return errors;
}
