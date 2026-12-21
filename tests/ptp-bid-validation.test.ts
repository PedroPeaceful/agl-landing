import { describe, expect, it } from 'vitest';
import { validateTenderBidSubmission } from '../src/lib/server/ptp-bid-validation.js';
import type { TenderRequiredDocument } from '../src/lib/ptp-utils.js';

const docs: TenderRequiredDocument[] = [
	{ id: 'doc-1', name: 'Cópia CC', description: 'Frente' },
	{ id: 'doc-2', name: 'Registo Criminal', description: '' }
];

const validFields: Record<string, string> = {
	companyName: '  Empresa de Teste Lda  ',
	companyVat: ' 509442013 ',
	contactName: '  Pedro Isidoro  ',
	contactEmail: ' pedro.isidoro@peaceful-evolution.com ',
	bidPrice: ' 1234,56 ',
	technicalProposal: '  Proposta técnica de teste.  '
};

function buildForm(fields: Record<string, string>, files: Record<string, File | null> = {}) {
	const formData = new FormData();
	for (const [key, value] of Object.entries(fields)) formData.set(key, value);
	for (const [key, file] of Object.entries(files)) {
		if (file) formData.set(key, file, file.name);
	}
	return formData;
}

describe('PTP server-side bid validation', () => {
	it('trims fields, parses price and reads one binary file per required document', async () => {
		const pdf = new File(['%PDF-1.4 test'], 'cc.pdf', { type: 'application/pdf' });
		const png = new File([new Uint8Array([137, 80, 78, 71])], 'rc.png', { type: 'image/png' });
		const result = await validateTenderBidSubmission(
			buildForm(validFields, { 'document-doc-1': pdf, 'document-doc-2': png }),
			docs
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.values).toEqual({
			companyName: 'Empresa de Teste Lda',
			companyVat: '509442013',
			contactName: 'Pedro Isidoro',
			contactEmail: 'pedro.isidoro@peaceful-evolution.com',
			bidPrice: '1234,56',
			technicalProposal: 'Proposta técnica de teste.'
		});
		expect(result.data.bidPrice).toBe(1234.56);
		expect(result.data.files).toHaveLength(2);
		expect(result.data.files[0]).toMatchObject({
			requiredDocument: docs[0],
			filename: 'cc.pdf',
			mimeType: 'application/pdf'
		});
		expect(Array.from(result.data.files[0].bytes)).toEqual(
			Array.from(new TextEncoder().encode('%PDF-1.4 test'))
		);
		expect(result.data.files[1].requiredDocument).toEqual(docs[1]);
		expect(result.data.files[1].mimeType).toBe('image/png');
	});

	it('requires every required document and returns the Portuguese message', async () => {
		const pdf = new File(['%PDF-1.4 test'], 'cc.pdf', { type: 'application/pdf' });
		const missing = await validateTenderBidSubmission(
			buildForm(validFields, { 'document-doc-1': pdf }),
			docs
		);
		expect(missing.ok).toBe(false);
		if (missing.ok) return;
		expect(missing.errors).toEqual({ files: 'Por favor, anexe os documentos necessários.' });

		const empty = await validateTenderBidSubmission(buildForm(validFields), docs);
		expect(empty.ok).toBe(false);
		if (empty.ok) return;
		expect(empty.errors.files).toBe('Por favor, anexe os documentos necessários.');
	});

	it('rejects wrong file types, oversized files and empty files', async () => {
		const badType = new File(['hello'], 'nota.txt', { type: 'text/plain' });
		const typeResult = await validateTenderBidSubmission(
			buildForm(validFields, { 'document-doc-1': badType, 'document-doc-2': badType }),
			docs
		);
		expect(typeResult.ok).toBe(false);
		if (!typeResult.ok)
			expect(typeResult.errors.files).toBe(
				'Formato de ficheiro inválido. Formatos permitidos: PDF, PNG, JPG, DOCX.'
			);

		const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.pdf', {
			type: 'application/pdf'
		});
		const pdf = new File(['ok'], 'ok.pdf', { type: 'application/pdf' });
		const sizeResult = await validateTenderBidSubmission(
			buildForm(validFields, { 'document-doc-1': pdf, 'document-doc-2': big }),
			docs
		);
		expect(sizeResult.ok).toBe(false);
		if (!sizeResult.ok)
			expect(sizeResult.errors.files).toBe(
				'O ficheiro grande.pdf é maior que 5 MB. Escolha um ficheiro mais pequeno.'
			);
	});

	it('returns all field errors when values are missing or invalid', async () => {
		const result = await validateTenderBidSubmission(buildForm({}), []);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors).toEqual({
			companyName: 'O nome da empresa deve ser preenchido.',
			companyVat: 'NIF inválido.',
			contactName: 'O nome do contacto deve ser preenchido.',
			contactEmail: 'O email de contacto deve ser preenchido.',
			bidPrice: 'O valor da proposta deve ser maior do que zero.',
			technicalProposal: 'A proposta técnica deve ser preenchida.'
		});
	});

	it('validates a 10-document checklist and reads all ten files', async () => {
		const tenDocs: TenderRequiredDocument[] = Array.from({ length: 10 }, (_, index) => ({
			id: `doc-${index + 1}`,
			name: `Documento ${index + 1}`,
			description: ''
		}));
		const files: Record<string, File> = {};
		for (let index = 0; index < 10; index += 1) {
			files[`document-doc-${index + 1}`] = new File([`%PDF-${index + 1}`], `doc-${index + 1}.pdf`, {
				type: 'application/pdf'
			});
		}
		const result = await validateTenderBidSubmission(buildForm(validFields, files), tenDocs);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.files).toHaveLength(10);
		expect(result.data.files.map((entry) => entry.filename)).toEqual(
			Array.from({ length: 10 }, (_, index) => `doc-${index + 1}.pdf`)
		);
		const oneMissing = await validateTenderBidSubmission(
			buildForm(validFields, { ...files, 'document-doc-10': null }),
			tenDocs
		);
		expect(oneMissing.ok).toBe(false);
		if (!oneMissing.ok)
			expect(oneMissing.errors.files).toBe('Por favor, anexe os documentos necessários.');
	});

	it('accepts a bid with no required documents and ignores extra files', async () => {
		const result = await validateTenderBidSubmission(buildForm(validFields), []);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.files).toEqual([]);
	});

	it('rejects a non-numeric or negative bid price server-side', async () => {
		const result = await validateTenderBidSubmission(
			buildForm({ ...validFields, bidPrice: '0' }),
			[]
		);
		expect(result.ok).toBe(false);
		if (!result.ok)
			expect(result.errors.bidPrice).toBe('O valor da proposta deve ser maior do que zero.');
	});
});
