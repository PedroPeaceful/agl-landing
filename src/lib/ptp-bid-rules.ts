import {
	MAX_ATTACHMENT_BYTES,
	isAllowedAttachment,
	isValidEmail,
	isValidNif
} from './pama-rules.js';
import type { TenderRequiredDocument } from './ptp-utils.js';

export const PTP_BID_MAX_COMPANY_NAME = 252;
export const PTP_BID_MAX_NIF = 9;
export const PTP_BID_MAX_CONTACT_NAME = 250;
export const PTP_BID_MAX_EMAIL = 50;
export const PTP_BID_MAX_PROPOSAL = 10000;
export const PTP_BID_MAX_FILE_BYTES = MAX_ATTACHMENT_BYTES;
export const PTP_UPLOAD_ACCEPT =
	'.pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const PTP_UPLOAD_HINT = 'Formatos suportados: PDF, PNG, JPG, DOCX (Máx. 5 MB)';

export const PTP_BID_MESSAGES = {
	companyNameRequired: 'O nome da empresa deve ser preenchido.',
	companyNameTooLong: 'O nome da empresa é demasiado longo.',
	companyVatInvalid: 'NIF inválido.',
	contactNameRequired: 'O nome do contacto deve ser preenchido.',
	contactNameTooLong: 'O nome do contacto é demasiado longo.',
	contactEmailRequired: 'O email de contacto deve ser preenchido.',
	contactEmailInvalid: 'Email inválido.',
	contactEmailTooLong: 'O email de contacto é demasiado longo.',
	bidPriceInvalid: 'O valor da proposta deve ser maior do que zero.',
	technicalProposalRequired: 'A proposta técnica deve ser preenchida.',
	technicalProposalTooLong: 'A proposta técnica é demasiado longa.',
	filesMissing: 'Por favor, anexe os documentos necessários.',
	filesType: 'Formato de ficheiro inválido. Formatos permitidos: PDF, PNG, JPG, DOCX.',
	filesSize: (name: string) =>
		`O ficheiro ${name} é maior que 5 MB. Escolha um ficheiro mais pequeno.`,
	fixErrors: 'Por favor corrija todos os erros do formulário antes de continuar.',
	tenderClosed: 'Este concurso já não aceita propostas.',
	generic: 'Ocorreu um erro. Por favor, tente novamente.'
} as const;

export type TenderBidValues = {
	companyName: string;
	companyVat: string;
	contactName: string;
	contactEmail: string;
	bidPrice: string;
	technicalProposal: string;
};

export type TenderBidErrors = Partial<
	Record<keyof TenderBidValues | 'files' | 'form' | 'turnstile', string>
>;

export const EMPTY_TENDER_BID_VALUES: TenderBidValues = {
	companyName: '',
	companyVat: '',
	contactName: '',
	contactEmail: '',
	bidPrice: '',
	technicalProposal: ''
};

export type BidFileLike = { name: string; size: number; type: string };

function text(formData: FormData, name: string) {
	const value = formData.get(name);
	return typeof value === 'string' ? value.trim() : '';
}

export function readTenderBidValues(formData: FormData): TenderBidValues {
	return {
		companyName: text(formData, 'companyName'),
		companyVat: text(formData, 'companyVat'),
		contactName: text(formData, 'contactName'),
		contactEmail: text(formData, 'contactEmail'),
		bidPrice: text(formData, 'bidPrice'),
		technicalProposal: text(formData, 'technicalProposal')
	};
}

export function trimmedTenderBidValues(values: TenderBidValues): TenderBidValues {
	return {
		companyName: values.companyName.trim(),
		companyVat: values.companyVat.trim(),
		contactName: values.contactName.trim(),
		contactEmail: values.contactEmail.trim(),
		bidPrice: values.bidPrice.trim(),
		technicalProposal: values.technicalProposal.trim()
	};
}

/** Parses a bid price (dot or comma decimal separator) into a positive 2-decimal value. */
export function parseBidPrice(value: string): number | null {
	const raw = value.trim().replace(',', '.');
	if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
	const parsed = Number(raw);
	if (!Number.isFinite(parsed) || parsed <= 0) return null;
	const rounded = Math.round(parsed * 100) / 100;
	return rounded > 0 ? rounded : null;
}

export function validateTenderBidValues(values: TenderBidValues): TenderBidErrors {
	const cleaned = trimmedTenderBidValues(values);
	const errors: TenderBidErrors = {};

	if (!cleaned.companyName) errors.companyName = PTP_BID_MESSAGES.companyNameRequired;
	else if (cleaned.companyName.length > PTP_BID_MAX_COMPANY_NAME)
		errors.companyName = PTP_BID_MESSAGES.companyNameTooLong;

	if (
		!cleaned.companyVat ||
		cleaned.companyVat.length > PTP_BID_MAX_NIF ||
		!isValidNif(cleaned.companyVat)
	)
		errors.companyVat = PTP_BID_MESSAGES.companyVatInvalid;

	if (!cleaned.contactName) errors.contactName = PTP_BID_MESSAGES.contactNameRequired;
	else if (cleaned.contactName.length > PTP_BID_MAX_CONTACT_NAME)
		errors.contactName = PTP_BID_MESSAGES.contactNameTooLong;

	if (!cleaned.contactEmail) errors.contactEmail = PTP_BID_MESSAGES.contactEmailRequired;
	else if (cleaned.contactEmail.length > PTP_BID_MAX_EMAIL)
		errors.contactEmail = PTP_BID_MESSAGES.contactEmailTooLong;
	else if (!isValidEmail(cleaned.contactEmail))
		errors.contactEmail = PTP_BID_MESSAGES.contactEmailInvalid;

	if (parseBidPrice(cleaned.bidPrice) === null)
		errors.bidPrice = PTP_BID_MESSAGES.bidPriceInvalid;

	if (!cleaned.technicalProposal)
		errors.technicalProposal = PTP_BID_MESSAGES.technicalProposalRequired;
	else if (cleaned.technicalProposal.length > PTP_BID_MAX_PROPOSAL)
		errors.technicalProposal = PTP_BID_MESSAGES.technicalProposalTooLong;

	return errors;
}

/** Validates one selected file's type and size; returns a Portuguese message when invalid. */
export function validateBidFile(file: BidFileLike | null | undefined): string | null {
	if (!file || file.size === 0) return PTP_BID_MESSAGES.filesMissing;
	if (!isAllowedAttachment(file)) return PTP_BID_MESSAGES.filesType;
	if (file.size > PTP_BID_MAX_FILE_BYTES) return PTP_BID_MESSAGES.filesSize(file.name);
	return null;
}

/**
 * Validates the upload checklist against the tender's required documents. Every required
 * document must have a non-empty, allowed file under its own key.
 */
export function validateTenderBidFiles(
	requiredDocuments: TenderRequiredDocument[],
	files: Record<string, BidFileLike | null | undefined>
): string | null {
	let firstFileError: string | null = null;
	let hasMissing = false;
	for (const document of requiredDocuments) {
		const file = files[document.id];
		if (!file || file.size === 0) {
			hasMissing = true;
			continue;
		}
		const error = validateBidFile(file);
		if (error && !firstFileError) firstFileError = error;
	}
	if (hasMissing) return PTP_BID_MESSAGES.filesMissing;
	return firstFileError;
}

export function hasTenderBidErrors(errors: TenderBidErrors) {
	return Object.keys(errors).length > 0;
}

export function tenderBidSummaryError(errors: TenderBidErrors) {
	if (
		errors.companyName ||
		errors.companyVat ||
		errors.contactName ||
		errors.contactEmail ||
		errors.bidPrice ||
		errors.technicalProposal ||
		errors.files
	)
		return PTP_BID_MESSAGES.fixErrors;
	return errors.form ?? errors.turnstile ?? null;
}
