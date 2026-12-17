export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
export const MAX_PLAN_TITLE = 250;
export const MAX_SUMMARY = 2000;
export const MAX_NIF_LENGTH = 9;

export const PAMA_MESSAGES = {
	required: 'Campo obrigatório',
	nif: 'NIF inválido',
	email: 'Email inválido',
	phone: 'Telefone inválido',
	date: 'Data inválida',
	dateOrder: 'Data de fim deve ser maior ou igual que a data de início.',
	budgetInvalid: 'Valor decimal inválido',
	budgetNegative: 'O montante solicitado não pode ser negativo.',
	participants: 'O nº de participantes esperado tem de ser maior do zero.',
	text: 'Texto inválido',
	year: 'Ano do plano inválido.',
	activitiesRequired: 'Nenhuma atividade adicionada a este plano. Adicione pelo menos uma atividade.',
	attachmentsTooMany: 'Pode anexar no máximo 5 ficheiros.',
	attachmentsType: 'Formato de ficheiro inválido. Formatos permitidos: PDF, PNG, JPG, DOCX.',
	attachmentsSize: (name: string) =>
		`O ficheiro ${name} é maior que 5 MB. Escolha um ficheiro mais pequeno.`,
	fixErrors: 'Por favor corrija todos os erros do formulário antes de continuar.',
	addingOpen: 'Está a adicionar uma atividade. Por favor complete-a antes de continuar.',
	editingOpen: 'Está a editar uma atividade. Por favor complete-a antes de continuar.',
	generic: 'Ocorreu um erro. Por favor, tente novamente.'
} as const;

export const ATTACHMENT_TYPES = new Set([
	'application/pdf',
	'image/png',
	'image/jpeg',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

export type AttachmentMeta = { name: string; size: number; type: string };

export type AnnualPlanHeaderValues = {
	associationName: string;
	associationNif: string;
	planYear: string;
	planTitle: string;
	summary: string;
	requesterName: string;
	requesterPhone: string;
	requesterEmail: string;
};

export type ActivityValues = {
	title: string;
	description: string;
	location: string;
	plannedStartDate: string;
	plannedEndDate: string;
	requestedBudget: string;
	expectedParticipants: string;
	requestedLogisticSupport: string;
};

export type HeaderErrors = Partial<Record<keyof AnnualPlanHeaderValues, string>>;
export type ActivityErrors = Partial<Record<keyof ActivityValues, string>>;

export type AnnualPlanErrors = HeaderErrors & {
	activities?: string;
	activityErrors?: ActivityErrors[];
	attachments?: string;
	form?: string;
	turnstile?: string;
};

export type AnnualPlanSubmissionValues = {
	header: AnnualPlanHeaderValues;
	activities: ActivityValues[];
	attachmentNames: string[];
};

export const EMPTY_HEADER_VALUES: AnnualPlanHeaderValues = {
	associationName: '',
	associationNif: '',
	planYear: '',
	planTitle: '',
	summary: '',
	requesterName: '',
	requesterPhone: '',
	requesterEmail: ''
};

export const EMPTY_ACTIVITY_VALUES: ActivityValues = {
	title: '',
	description: '',
	location: '',
	plannedStartDate: '',
	plannedEndDate: '',
	requestedBudget: '',
	expectedParticipants: '',
	requestedLogisticSupport: ''
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATETIME_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;
const DECIMAL_RE = /^-?\d+(?:[.,]\d+)?$/;

function text(formData: FormData, name: string) {
	const value = formData.get(name);
	return typeof value === 'string' ? value.trim() : '';
}

export function readPamaHeaderValues(formData: FormData): AnnualPlanHeaderValues {
	return {
		associationName: text(formData, 'associationName'),
		associationNif: text(formData, 'associationNif'),
		planYear: text(formData, 'planYear'),
		planTitle: text(formData, 'planTitle'),
		summary: text(formData, 'summary'),
		requesterName: text(formData, 'requesterName'),
		requesterPhone: text(formData, 'requesterPhone'),
		requesterEmail: text(formData, 'requesterEmail')
	};
}

export function readPamaActivities(formData: FormData): {
	activities: ActivityValues[];
	invalid: boolean;
} {
	const raw = formData.get('activities');
	if (typeof raw !== 'string' || !raw.trim()) return { activities: [], invalid: false };
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return { activities: [], invalid: true };
		const activities = parsed.map((item) => {
			const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
			const value = (key: keyof ActivityValues) =>
				typeof record[key] === 'string' ? String(record[key]).trim() : '';
			return {
				title: value('title'),
				description: value('description'),
				location: value('location'),
				plannedStartDate: value('plannedStartDate'),
				plannedEndDate: value('plannedEndDate'),
				requestedBudget: value('requestedBudget'),
				expectedParticipants: value('expectedParticipants'),
				requestedLogisticSupport: value('requestedLogisticSupport')
			};
		});
		return { activities, invalid: false };
	} catch {
		return { activities: [], invalid: true };
	}
}

export function isValidNif(value: string) {
	const nif = value.trim();
	if (!/^[0-9]{9}$/.test(nif)) return false;
	if (!'12356789'.includes(nif[0])) return false;
	let sum = 0;
	for (let index = 0; index < 8; index += 1) sum += Number(nif[index]) * (9 - index);
	const remainder = sum % 11;
	const checkDigit = remainder < 2 ? 0 : 11 - remainder;
	return checkDigit === Number(nif[8]);
}

export function isValidPhone(value: string) {
	const digits = value.replace(/[\s().-]/g, '');
	return /^\+?[0-9]{10,15}$/.test(digits);
}

export function isValidEmail(value: string) {
	return EMAIL_RE.test(value) && value.length <= 255;
}

export function isValidDateTimeLocal(value: string) {
	if (!DATETIME_LOCAL_RE.test(value)) return false;
	const normalized = value.length === 16 ? `${value}:00` : value;
	const date = new Date(`${normalized}Z`);
	if (Number.isNaN(date.getTime())) return false;
	const [datePart, timePart] = normalized.split('T');
	const [year, month, day] = datePart.split('-').map(Number);
	const [hour, minute, second] = timePart.split(':').map(Number);
	const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
	return (
		check.getUTCFullYear() === year &&
		check.getUTCMonth() === month - 1 &&
		check.getUTCDate() === day &&
		check.getUTCHours() === hour &&
		check.getUTCMinutes() === minute &&
		check.getUTCSeconds() === second
	);
}

/** Normalises the local datetime input to the ISO-like wire value Creatio expects. */
export function toCreatioDateTime(value: string) {
	const trimmed = value.trim();
	if (trimmed.length === 16) return `${trimmed}:00`;
	return trimmed;
}

export function formatActivityDate(value: string) {
	const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
	if (!match) return value;
	return `${match[3]}/${match[2]}/${match[1]}`;
}

export function isAllowedAttachment(file: { name: string; type: string }) {
	if (file.type && ATTACHMENT_TYPES.has(file.type)) return true;
	const lower = file.name.toLowerCase();
	return ['.pdf', '.png', '.jpg', '.jpeg', '.docx'].some((extension) => lower.endsWith(extension));
}

export function attachmentMimeType(file: { name: string; type: string }) {
	if (file.type) return file.type;
	const lower = file.name.toLowerCase();
	if (lower.endsWith('.pdf')) return 'application/pdf';
	if (lower.endsWith('.png')) return 'image/png';
	if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
	if (lower.endsWith('.docx'))
		return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
	return 'application/octet-stream';
}

export function readAttachmentMeta(formData: FormData): AttachmentMeta[] {
	const entries = formData.getAll('attachments');
	const out: AttachmentMeta[] = [];
	for (const entry of entries) {
		if (typeof entry === 'string') continue;
		if (entry.size === 0 && entry.name === '') continue;
		out.push({ name: entry.name, size: entry.size, type: entry.type });
	}
	return out;
}

function required(errors: HeaderErrors, key: keyof AnnualPlanHeaderValues, value: string) {
	if (!value) {
		errors[key] = PAMA_MESSAGES.required;
		return false;
	}
	return true;
}

function maxLength(errors: HeaderErrors, key: keyof AnnualPlanHeaderValues, value: string, max: number) {
	if (value.length > max && !errors[key]) errors[key] = PAMA_MESSAGES.text;
}

export function validateAnnualPlanHeader(
	values: AnnualPlanHeaderValues,
	planYears: number[]
): HeaderErrors {
	const errors: HeaderErrors = {};
	const cleaned: AnnualPlanHeaderValues = {
		associationName: values.associationName.trim(),
		associationNif: values.associationNif.trim(),
		planYear: values.planYear.trim(),
		planTitle: values.planTitle.trim(),
		summary: values.summary.trim(),
		requesterName: values.requesterName.trim(),
		requesterPhone: values.requesterPhone.trim(),
		requesterEmail: values.requesterEmail.trim()
	};

	if (required(errors, 'associationName', cleaned.associationName))
		maxLength(errors, 'associationName', cleaned.associationName, MAX_PLAN_TITLE);
	if (required(errors, 'associationNif', cleaned.associationNif)) {
		if (cleaned.associationNif.length > MAX_NIF_LENGTH || !isValidNif(cleaned.associationNif))
			errors.associationNif = PAMA_MESSAGES.nif;
	}
	if (required(errors, 'planYear', cleaned.planYear)) {
		if (!planYears.includes(Number(cleaned.planYear))) errors.planYear = PAMA_MESSAGES.year;
	}
	if (required(errors, 'planTitle', cleaned.planTitle))
		maxLength(errors, 'planTitle', cleaned.planTitle, MAX_PLAN_TITLE);
	if (required(errors, 'summary', cleaned.summary))
		maxLength(errors, 'summary', cleaned.summary, MAX_SUMMARY);
	if (required(errors, 'requesterName', cleaned.requesterName))
		maxLength(errors, 'requesterName', cleaned.requesterName, MAX_PLAN_TITLE);
	if (required(errors, 'requesterPhone', cleaned.requesterPhone)) {
		if (!isValidPhone(cleaned.requesterPhone)) errors.requesterPhone = PAMA_MESSAGES.phone;
	}
	if (required(errors, 'requesterEmail', cleaned.requesterEmail)) {
		if (!isValidEmail(cleaned.requesterEmail)) errors.requesterEmail = PAMA_MESSAGES.email;
	}
	return errors;
}

export function validateActivity(values: ActivityValues): ActivityErrors {
	const errors: ActivityErrors = {};
	const title = values.title.trim();
	const description = values.description.trim();
	const location = values.location.trim();
	const start = values.plannedStartDate.trim();
	const end = values.plannedEndDate.trim();
	const budget = values.requestedBudget.trim();
	const participants = values.expectedParticipants.trim();
	const logistic = values.requestedLogisticSupport.trim();

	if (!title) errors.title = PAMA_MESSAGES.required;
	else if (title.length > MAX_PLAN_TITLE) errors.title = PAMA_MESSAGES.text;
	if (!description) errors.description = PAMA_MESSAGES.required;
	else if (description.length > MAX_SUMMARY) errors.description = PAMA_MESSAGES.text;
	if (!location) errors.location = PAMA_MESSAGES.required;
	else if (location.length > MAX_PLAN_TITLE) errors.location = PAMA_MESSAGES.text;

	if (!start) errors.plannedStartDate = PAMA_MESSAGES.required;
	else if (!isValidDateTimeLocal(start)) errors.plannedStartDate = PAMA_MESSAGES.date;
	if (!end) errors.plannedEndDate = PAMA_MESSAGES.required;
	else if (!isValidDateTimeLocal(end)) errors.plannedEndDate = PAMA_MESSAGES.date;
	if (!errors.plannedStartDate && !errors.plannedEndDate) {
		const startValue = toCreatioDateTime(start);
		const endValue = toCreatioDateTime(end);
		if (endValue < startValue) errors.plannedEndDate = PAMA_MESSAGES.dateOrder;
	}

	if (!budget) errors.requestedBudget = PAMA_MESSAGES.required;
	else if (!DECIMAL_RE.test(budget)) errors.requestedBudget = PAMA_MESSAGES.budgetInvalid;
	else if (Number(budget.replace(',', '.')) < 0) errors.requestedBudget = PAMA_MESSAGES.budgetNegative;

	if (!participants) errors.expectedParticipants = PAMA_MESSAGES.required;
	else if (!/^-?\d+$/.test(participants)) errors.expectedParticipants = PAMA_MESSAGES.participants;
	else if (Number(participants) <= 0) errors.expectedParticipants = PAMA_MESSAGES.participants;

	if (!logistic) errors.requestedLogisticSupport = PAMA_MESSAGES.required;
	else if (logistic.length > MAX_SUMMARY) errors.requestedLogisticSupport = PAMA_MESSAGES.text;

	return errors;
}

export function validateActivities(activities: ActivityValues[]): {
	activities?: string;
	activityErrors?: ActivityErrors[];
	hasErrors: boolean;
} {
	if (activities.length === 0) {
		return {
			activities: PAMA_MESSAGES.activitiesRequired,
			activityErrors: [],
			hasErrors: true
		};
	}
	const activityErrors = activities.map(validateActivity);
	return {
		activityErrors,
		hasErrors: activityErrors.some((errors) => Object.keys(errors).length > 0)
	};
}

export function validateAttachments(
	attachments: Array<{ name: string; size: number; type: string }>
): string | undefined {
	if (attachments.length > MAX_ATTACHMENTS) return PAMA_MESSAGES.attachmentsTooMany;
	for (const file of attachments) {
		if (file.size > MAX_ATTACHMENT_BYTES) return PAMA_MESSAGES.attachmentsSize(file.name);
		if (!isAllowedAttachment(file)) return PAMA_MESSAGES.attachmentsType;
	}
	return undefined;
}

export function validateAnnualPlan(
	header: AnnualPlanHeaderValues,
	activities: ActivityValues[],
	attachments: Array<{ name: string; size: number; type: string }>,
	planYears: number[]
): { errors: AnnualPlanErrors; hasErrors: boolean } {
	const errors: AnnualPlanErrors = { ...validateAnnualPlanHeader(header, planYears) };
	const activityResult = validateActivities(activities);
	if (activityResult.activities) errors.activities = activityResult.activities;
	if (activityResult.activityErrors?.some((item) => Object.keys(item).length > 0))
		errors.activityErrors = activityResult.activityErrors;
	const attachmentError = validateAttachments(attachments);
	if (attachmentError) errors.attachments = attachmentError;
	return { errors, hasErrors: Object.keys(errors).length > 0 };
}

export function hasHeaderErrors(errors: AnnualPlanErrors) {
	return [
		'associationName',
		'associationNif',
		'planYear',
		'planTitle',
		'summary',
		'requesterName',
		'requesterPhone',
		'requesterEmail'
	].some((key) => Boolean(errors[key as keyof AnnualPlanHeaderValues]));
}
