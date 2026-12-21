import { describe, expect, it } from 'vitest';
import {
	EMPTY_TENDER_BID_VALUES,
	PTP_BID_MESSAGES,
	parseBidPrice,
	tenderBidSummaryError,
	validateBidFile,
	validateTenderBidFiles,
	validateTenderBidValues,
	type TenderBidValues
} from '../src/lib/ptp-bid-rules.js';
import type { TenderRequiredDocument } from '../src/lib/ptp-utils.js';

const validValues: TenderBidValues = {
	companyName: 'Empresa de Teste Lda',
	companyVat: '509442013',
	contactName: 'Pedro Isidoro',
	contactEmail: 'pedro.isidoro@peaceful-evolution.com',
	bidPrice: '1234.56',
	technicalProposal: 'Proposta técnica de teste com detalhe suficiente.'
};

const requiredDocuments: TenderRequiredDocument[] = [
	{ id: 'doc-1', name: 'Cópia CC', description: 'Frente' },
	{ id: 'doc-2', name: 'Registo Criminal', description: '' }
];

describe('PTP bid rules', () => {
	it('accepts a complete valid bid and trims the values', () => {
		expect(validateTenderBidValues(validValues)).toEqual({});
		expect(
			validateTenderBidValues({
				...validValues,
				companyName: '  Empresa de Teste Lda  ',
				contactName: '  Pedro Isidoro  '
			})
		).toEqual({});
	});

	it('returns the Portuguese field messages used on the tender detail form', () => {
		expect(validateTenderBidValues(EMPTY_TENDER_BID_VALUES)).toEqual({
			companyName: 'O nome da empresa deve ser preenchido.',
			companyVat: 'NIF inválido.',
			contactName: 'O nome do contacto deve ser preenchido.',
			contactEmail: 'O email de contacto deve ser preenchido.',
			bidPrice: 'O valor da proposta deve ser maior do que zero.',
			technicalProposal: 'A proposta técnica deve ser preenchida.'
		});
		expect(
			validateTenderBidValues({
				companyName: '   ',
				companyVat: '50944201',
				contactName: '   ',
				contactEmail: 'not-an-email',
				bidPrice: '-5',
				technicalProposal: '   '
			})
		).toEqual({
			companyName: 'O nome da empresa deve ser preenchido.',
			companyVat: 'NIF inválido.',
			contactName: 'O nome do contacto deve ser preenchido.',
			contactEmail: 'Email inválido.',
			bidPrice: 'O valor da proposta deve ser maior do que zero.',
			technicalProposal: 'A proposta técnica deve ser preenchida.'
		});
		expect(
			validateTenderBidValues({
				...validValues,
				companyName: 'x'.repeat(253),
				contactEmail: 'a'.repeat(45) + '@x.com',
				technicalProposal: 'x'.repeat(10001)
			})
		).toEqual({
			companyName: PTP_BID_MESSAGES.companyNameTooLong,
			contactEmail: PTP_BID_MESSAGES.contactEmailTooLong,
			technicalProposal: PTP_BID_MESSAGES.technicalProposalTooLong
		});
	});

	it('parses positive prices with dot or comma and rounds to two decimals', () => {
		expect(parseBidPrice('1234.56')).toBe(1234.56);
		expect(parseBidPrice('1234,56')).toBe(1234.56);
		expect(parseBidPrice('1234.567')).toBe(1234.57);
		expect(parseBidPrice('0')).toBeNull();
		expect(parseBidPrice('-1')).toBeNull();
		expect(parseBidPrice('abc')).toBeNull();
		expect(parseBidPrice('')).toBeNull();
	});

	it('validates the per-required-document upload checklist', () => {
		const pdf = { name: 'cc.pdf', size: 1000, type: 'application/pdf' };
		const png = { name: 'rc.png', size: 2000, type: 'image/png' };
		expect(validateTenderBidFiles(requiredDocuments, { 'doc-1': pdf, 'doc-2': png })).toBeNull();
		expect(validateTenderBidFiles(requiredDocuments, { 'doc-1': pdf })).toBe(
			'Por favor, anexe os documentos necessários.'
		);
		expect(validateTenderBidFiles(requiredDocuments, { 'doc-1': pdf, 'doc-2': null })).toBe(
			'Por favor, anexe os documentos necessários.'
		);
		expect(
			validateTenderBidFiles(requiredDocuments, {
				'doc-1': pdf,
				'doc-2': { name: 'virus.exe', size: 100, type: 'application/x-msdownload' }
			})
		).toBe('Formato de ficheiro inválido. Formatos permitidos: PDF, PNG, JPG, DOCX.');
		expect(
			validateTenderBidFiles(requiredDocuments, {
				'doc-1': pdf,
				'doc-2': { name: 'grande.pdf', size: 5 * 1024 * 1024 + 1, type: 'application/pdf' }
			})
		).toBe('O ficheiro grande.pdf é maior que 5 MB. Escolha um ficheiro mais pequeno.');
		expect(validateTenderBidFiles([], {})).toBeNull();
	});

	it('accepts the upload MIME allow-list and rejects empty or wrong files', () => {
		expect(validateBidFile({ name: 'a.docx', size: 10, type: '' })).toBeNull();
		expect(validateBidFile({ name: 'a.jpg', size: 10, type: 'image/jpeg' })).toBeNull();
		expect(validateBidFile({ name: 'a.pdf', size: 0, type: 'application/pdf' })).toBe(
			'Por favor, anexe os documentos necessários.'
		);
		expect(validateBidFile({ name: 'a.txt', size: 10, type: 'text/plain' })).toBe(
			'Formato de ficheiro inválido. Formatos permitidos: PDF, PNG, JPG, DOCX.'
		);
	});

	it('builds the summary error from field/files errors or form/turnstile errors', () => {
		expect(tenderBidSummaryError({})).toBeNull();
		expect(tenderBidSummaryError({ companyName: 'x' })).toBe(
			'Por favor corrija todos os erros do formulário antes de continuar.'
		);
		expect(tenderBidSummaryError({ files: 'x' })).toBe(
			'Por favor corrija todos os erros do formulário antes de continuar.'
		);
		expect(tenderBidSummaryError({ turnstile: 'Ocorreu um erro. Por favor, tente novamente.' })).toBe(
			'Ocorreu um erro. Por favor, tente novamente.'
		);
		expect(tenderBidSummaryError({ form: 'Este concurso já não aceita propostas.' })).toBe(
			'Este concurso já não aceita propostas.'
		);
	});
});
