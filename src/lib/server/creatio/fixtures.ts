import type { CalendarActivity } from '../../calendar-utils.js';
import { DEFAULT_PAMA_ACCEPTED_STATUS_GUID } from '../config.js';
import {
	DEFAULT_PTP_CATEGORY_COLOR_CODES,
	DEFAULT_PTP_STATUS_COLOR_CODES,
	parsePtpColorMap,
	resolvePtpColor,
	type PtpColor,
	type TenderRequiredDocument
} from '../../ptp-utils.js';
import {
	CreatioError,
	type AdhocRequestCreationResult,
	type AdhocRequestInput,
	type AnnualPlanCreationResult,
	type AnnualPlanFileInput,
	type AnnualPlanInput,
	type CreatioGateway,
	type LookupItem,
	type PetCreationResult,
	type PetRegistrationInput,
	type TenderDetail,
	type TenderListItem,
	type TenderListResult,
	type TenderRequiredFileLinkInput,
	type TenderResponseCreationResult,
	type TenderResponseInput,
	type TenderSubmissionFileInput,
	type VaccinationFileInput
} from './types.js';

/** Test organisation and requester used by the local fixture gateway and tests. */
export const TEST_ORG_GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';
export const TEST_ORG_NAME = 'Câmara Municipal do Barreiro';
export const TEST_OWNER_EMAIL = 'pedro.isidoro@peaceful-evolution.com';

export const FIXTURE_SPECIES: LookupItem[] = [
	{ id: 'species-dog', name: 'Cão' },
	{ id: 'species-cat', name: 'Gato' },
	{ id: 'species-other', name: 'Outro' }
];

export const FIXTURE_BREEDS: LookupItem[] = [
	{ id: 'breed-serra-da-estrela', name: 'Serra da Estrela' },
	{ id: 'breed-labrador', name: 'Labrador Retriever' },
	{ id: 'breed-persa', name: 'Persa' },
	{ id: 'breed-europeu', name: 'Europeu' },
	{ id: 'breed-sem-raca', name: 'Sem raça definida' }
];

export const FIXTURE_SEXES: LookupItem[] = [
	{ id: 'sex-male', name: 'Macho' },
	{ id: 'sex-female', name: 'Fêmea' }
];

const FIXTURE_PUBLICADO = '65f01e85-69cb-43be-84c6-11016615cc83';
const FIXTURE_EM_ANALISE = 'bf100fdb-940e-4544-a0f9-f1ff613a14d6';
const FIXTURE_ADJUDICADO = '1dcc46ce-bc24-45d6-8c6c-e3f81ed90803';
const FIXTURE_FECHADO = 'd0ad30c4-ef88-4b7c-ac9e-58c92615f702';
const FIXTURE_DRAFT = '7e64ae73-ce3e-4024-a74e-82bcc1bad04b';
const FIXTURE_CONSTRUCAO = '6d033c48-c916-4b94-b871-4e68c55f0561';
const FIXTURE_TI = '2e961888-71f0-41e4-aa07-90f33e776ed5';
const FIXTURE_FORNECEDORES = 'a0b9ba1e-2278-4f2f-bca2-83bdbf5cd750';

export const FIXTURE_TENDER_TOTAL = 11;
export const FIXTURE_DRAFT_REFERENCE = 'Ref_Num_00012';
export const FIXTURE_OPEN_TENDER_ID = '11111111-1111-4111-8111-000000000011';
export const FIXTURE_OPEN_TENDER_REFERENCE = 'Ref_Num_00011';
export const FIXTURE_EXPIRED_TENDER_ID = '11111111-1111-4111-8111-000000000007';
export const FIXTURE_NON_PUBLISHED_TENDER_ID = '11111111-1111-4111-8111-000000000010';
export const FIXTURE_DRAFT_TENDER_ID = '11111111-1111-4111-8111-000000000099';
export const FIXTURE_TEN_DOC_TENDER_ID = '11111111-1111-4111-8111-000000000003';
export const FIXTURE_REQUIRED_DOCUMENTS: TenderRequiredDocument[] = [
	{
		id: 'fixture-required-doc-1',
		name: 'Cópia CC - frente',
		description: 'Cópia do Cartão de Cidadão (frente).'
	},
	{
		id: 'fixture-required-doc-2',
		name: 'Registo Criminal',
		description: 'Certificado de registo criminal.'
	}
];
export const FIXTURE_TEN_REQUIRED_DOCUMENTS: TenderRequiredDocument[] = Array.from(
	{ length: 10 },
	(_, index) => ({
		id: `fixture-ten-doc-${index + 1}`,
		name: `Documento obrigatório ${index + 1}`,
		description: `Anexo obrigatório ${index + 1} para o concurso de teste.`
	})
);

type FixtureTenderRecord = TenderDetail & {
	statusName: string;
	categoryName: string;
};

function fixtureTenderRecords(): FixtureTenderRecord[] {
	const statusCycle = [FIXTURE_PUBLICADO, FIXTURE_EM_ANALISE, FIXTURE_ADJUDICADO, FIXTURE_FECHADO];
	const statusNames: Record<string, string> = {
		[FIXTURE_PUBLICADO]: 'Publicado',
		[FIXTURE_EM_ANALISE]: 'Em Análise',
		[FIXTURE_ADJUDICADO]: 'Adjudicado',
		[FIXTURE_FECHADO]: 'Fechado'
	};
	const categories: Array<{ id: string; name: string }> = [
		{ id: FIXTURE_CONSTRUCAO, name: 'Construção' },
		{ id: FIXTURE_TI, name: 'Serviços de TI' },
		{ id: FIXTURE_FORNECEDORES, name: 'Fornecedores' }
	];
	const records: FixtureTenderRecord[] = [];
	for (let index = 11; index >= 1; index -= 1) {
		const referenceNumber = `Ref_Num_${String(index).padStart(5, '0')}`;
		const statusId = statusCycle[(11 - index) % statusCycle.length];
		const category = categories[(11 - index) % categories.length];
		const deadline =
			index === 7
				? '2026-01-15T10:00:00Z'
				: new Date(Date.UTC(2027, (index - 1) % 12, 15, 10, 0, 0)).toISOString();
		const id = `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`;
		records.push({
			id,
			referenceNumber,
			statusId,
			statusName: statusNames[statusId],
			statusColor: 'primary',
			categoryId: category.id,
			categoryName: category.name,
			categoryColor: resolvePtpColor(parsePtpColorMap(DEFAULT_PTP_CATEGORY_COLOR_CODES), category.id),
			title: `Concurso de Teste ${String(index).padStart(2, '0')}`,
			description: `Descrição do concurso de teste ${String(index).padStart(2, '0')}`,
			estimatedBudget: 10000 + index * 1000,
			deadline,
			evaluationCriteria: 'Preço e qualidade técnica da proposta.',
			awardedOrganizationName: '',
			organizationId: TEST_ORG_GUID,
			requiredDocuments:
				index === 11
					? FIXTURE_REQUIRED_DOCUMENTS.map((document) => ({ ...document }))
					: index === 3
						? FIXTURE_TEN_REQUIRED_DOCUMENTS.map((document) => ({ ...document }))
						: []
		});
	}
	return records;
}

export class FixtureCreatioGateway implements CreatioGateway {
	private readonly statusColors: Record<string, PtpColor>;
	private readonly categoryColors: Record<string, PtpColor>;

	constructor(
		options: {
			statusColors?: Record<string, PtpColor>;
			categoryColors?: Record<string, PtpColor>;
		} = {}
	) {
		this.statusColors = options.statusColors ?? parsePtpColorMap(DEFAULT_PTP_STATUS_COLOR_CODES);
		this.categoryColors =
			options.categoryColors ?? parsePtpColorMap(DEFAULT_PTP_CATEGORY_COLOR_CODES);
	}
	readonly submissions: Array<{ organizationId: string; input: PetRegistrationInput }> = [];
	readonly uploads: VaccinationFileInput[] = [];
	readonly annualPlanSubmissions: AnnualPlanInput[] = [];
	readonly annualPlanUploads: AnnualPlanFileInput[] = [];
	readonly adhocSubmissions: AdhocRequestInput[] = [];
	readonly calendarRequests: Array<{ organizationId: string; startDate: string; endDate: string }> = [];
	readonly tenderRequests: Array<{ organizationId: string; start: number; pageSize: number }> = [];
	readonly tenderDetailRequests: Array<{ organizationId: string; tenderId: string }> = [];
	readonly tenderResponseSubmissions: TenderResponseInput[] = [];
	readonly tenderSubmissionFileUploads: TenderSubmissionFileInput[] = [];
	readonly tenderRequiredFileLinks: TenderRequiredFileLinkInput[] = [];

	async getOrganizationName(organizationId: string) {
		return organizationId.trim().toLowerCase() === TEST_ORG_GUID.toLowerCase() ? TEST_ORG_NAME : null;
	}

	async getPamaOrganizationName(organizationId: string) {
		return this.getOrganizationName(organizationId);
	}

	async listSpecies() {
		return FIXTURE_SPECIES;
	}

	async listBreeds() {
		return FIXTURE_BREEDS;
	}

	async listSexes() {
		return FIXTURE_SEXES;
	}

	async createPet(organizationId: string, input: PetRegistrationInput): Promise<PetCreationResult> {
		if (!input.ownerEmail) throw new CreatioError('Owner email is required', 'fixture_validation');
		this.submissions.push({ organizationId, input });
		return {
			createdPet: 'fixture-pet-1',
			createdLicence: 'fixture-licence-1',
			createdVaccination: 'fixture-vaccination-1'
		};
	}

	async uploadVaccinationFile(input: VaccinationFileInput) {
		if (!input.vaccinationId || !input.filename || input.bytes.length === 0)
			throw new CreatioError('Invalid vaccination file payload', 'fixture_upload');
		this.uploads.push(input);
	}

	async createAnnualPlan(input: AnnualPlanInput): Promise<AnnualPlanCreationResult> {
		if (!input.organizationId || !input.associationName || !input.activities.length)
			throw new CreatioError('Invalid annual plan payload', 'fixture_validation');
		this.annualPlanSubmissions.push(input);
		return { createdPlan: `fixture-plan-${this.annualPlanSubmissions.length}` };
	}

	async uploadAnnualPlanFile(input: AnnualPlanFileInput) {
		if (!input.planId || !input.filename || input.bytes.length === 0)
			throw new CreatioError('Invalid annual plan file payload', 'fixture_upload');
		this.annualPlanUploads.push(input);
	}

	async createAdhocRequest(input: AdhocRequestInput): Promise<AdhocRequestCreationResult> {
		if (!input.organizationId || !input.subject || !input.requesterEmail)
			throw new CreatioError('Invalid ad-hoc request payload', 'fixture_validation');
		this.adhocSubmissions.push(input);
		return { createdRequest: `fixture-adhoc-${this.adhocSubmissions.length}` };
	}

	async listTenders(organizationId: string, start: number, pageSize = 10): Promise<TenderListResult> {
		this.tenderRequests.push({ organizationId, start, pageSize });
		if (organizationId.trim().toLowerCase() !== TEST_ORG_GUID.toLowerCase())
			return { totalCount: 0, items: [] };
		const records = fixtureTenderRecords().map((record) => ({
			...record,
			statusColor: resolvePtpColor(this.statusColors, record.statusId),
			categoryColor: resolvePtpColor(this.categoryColors, record.categoryId)
		}));
		// Draft tender with the highest reference: must always be excluded from the public list.
		records.push({
			id: FIXTURE_DRAFT_TENDER_ID,
			referenceNumber: FIXTURE_DRAFT_REFERENCE,
			statusId: FIXTURE_DRAFT,
			statusName: 'Em Preparação',
			statusColor: resolvePtpColor(this.statusColors, FIXTURE_DRAFT),
			categoryId: FIXTURE_CONSTRUCAO,
			categoryName: 'Construção',
			categoryColor: resolvePtpColor(this.categoryColors, FIXTURE_CONSTRUCAO),
			title: 'Rascunho que não deve aparecer',
			description: 'Rascunho interno',
			estimatedBudget: 5000,
			deadline: '2027-12-31T10:00:00Z',
			evaluationCriteria: '',
			awardedOrganizationName: '',
			organizationId: TEST_ORG_GUID,
			requiredDocuments: []
		});
		const publicItems: TenderListItem[] = records
			.filter((item) => item.statusId !== FIXTURE_DRAFT)
			.sort((a, b) => b.referenceNumber.localeCompare(a.referenceNumber))
			.map((item) => ({
				id: item.id,
				referenceNumber: item.referenceNumber,
				statusId: item.statusId,
				statusName: item.statusName,
				statusColor: item.statusColor,
				categoryId: item.categoryId,
				categoryName: item.categoryName,
				categoryColor: item.categoryColor,
				title: item.title,
				description: item.description,
				deadline: item.deadline
			}));
		return {
			totalCount: publicItems.length,
			items: publicItems.slice(start, start + pageSize)
		};
	}

	async getTenderDetail(organizationId: string, tenderId: string): Promise<TenderDetail | null> {
		this.tenderDetailRequests.push({ organizationId, tenderId });
		if (organizationId.trim().toLowerCase() !== TEST_ORG_GUID.toLowerCase()) return null;
		const record = fixtureTenderRecords().find((item) => item.id === tenderId);
		if (!record || record.statusId === FIXTURE_DRAFT) return null;
		return {
			...record,
			statusColor: resolvePtpColor(this.statusColors, record.statusId),
			categoryColor: resolvePtpColor(this.categoryColors, record.categoryId),
			requiredDocuments: record.requiredDocuments.map((document) => ({ ...document }))
		};
	}

	async createTenderResponse(input: TenderResponseInput): Promise<TenderResponseCreationResult> {
		if (
			!input.organizationId ||
			!input.tenderId ||
			!input.companyName ||
			!input.companyVat ||
			!input.contactName ||
			!input.contactEmail ||
			!input.technicalProposal ||
			!Number.isFinite(input.bidPrice) ||
			input.bidPrice <= 0
		)
			throw new CreatioError('Invalid tender response payload', 'fixture_validation');
		this.tenderResponseSubmissions.push({ ...input });
		return {
			createdResponseId: `fixture-tender-response-${this.tenderResponseSubmissions.length}`
		};
	}

	async uploadTenderSubmissionFile(input: TenderSubmissionFileInput) {
		if (!input.responseId || !input.filename || input.bytes.length === 0)
			throw new CreatioError('Invalid tender submission file payload', 'fixture_upload');
		this.tenderSubmissionFileUploads.push({ ...input });
		return { fileId: `fixture-tender-file-${this.tenderSubmissionFileUploads.length}` };
	}

	async linkTenderSubmissionRequiredFile(input: TenderRequiredFileLinkInput) {
		if (!input.requiredDocumentId || !input.fileId)
			throw new CreatioError('Invalid tender required file link payload', 'fixture_validation');
		this.tenderRequiredFileLinks.push({ ...input });
	}

	async listCalendarActivities(
		organizationId: string,
		startDate: string,
		endDate: string
	): Promise<CalendarActivity[]> {
		this.calendarRequests.push({ organizationId, startDate, endDate });
		if (organizationId.trim().toLowerCase() !== TEST_ORG_GUID.toLowerCase()) return [];
		const now = new Date();
		const year = now.getUTCFullYear();
		const month = now.getUTCMonth();
		const iso = (day: number, hour: number, minute = 0) =>
			new Date(Date.UTC(year, month, day, hour, minute, 0)).toISOString().replace('.000Z', 'Z');
		const fixture: CalendarActivity[] = [
			{
				id: 'fixture-calendar-activity-1',
				planId: 'fixture-plan-sao-joao',
				activityTitle: 'Mercado de Natal',
				location: 'Parque 1º Maio',
				description: 'Mercado de natal no centro da cidade',
				plannedStartDate: iso(12, 17),
				plannedEndDate: iso(25, 22),
				associationName: 'Associação Recreativa de São João (teste)',
				planStatusId: DEFAULT_PAMA_ACCEPTED_STATUS_GUID
			},
			{
				id: 'fixture-calendar-activity-2',
				planId: 'fixture-plan-teste',
				activityTitle: 'Atividade de Teste',
				location: 'Barreiro',
				description: 'Atividade de teste da associação.',
				plannedStartDate: iso(18, 10),
				plannedEndDate: iso(18, 12),
				associationName: 'Associação de Teste',
				planStatusId: DEFAULT_PAMA_ACCEPTED_STATUS_GUID
			}
		];
		const startBound = `${startDate}T00:00:00Z`;
		const endBound = `${endDate}T00:00:00Z`;
		return fixture
			.filter(
				(activity) =>
					activity.plannedStartDate <= endBound && activity.plannedEndDate >= startBound
			)
			.map((activity) => ({ ...activity }));
	}
}
