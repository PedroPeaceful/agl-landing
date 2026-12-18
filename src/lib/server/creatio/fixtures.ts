import type { CalendarActivity } from '../../calendar-utils.js';
import { DEFAULT_PAMA_ACCEPTED_STATUS_GUID } from '../config.js';
import {
	DEFAULT_PTP_CATEGORY_COLOR_CODES,
	DEFAULT_PTP_STATUS_COLOR_CODES,
	parsePtpColorMap,
	resolvePtpColor,
	type PtpColor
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
	type TenderListItem,
	type TenderListResult,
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
		const items: TenderListItem[] = [];
		for (let index = 11; index >= 1; index -= 1) {
			const referenceNumber = `Ref_Num_${String(index).padStart(5, '0')}`;
			const statusId = statusCycle[(11 - index) % statusCycle.length];
			const category = categories[(11 - index) % categories.length];
			items.push({
				id: `fixture-tender-${String(index).padStart(2, '0')}`,
				referenceNumber,
				statusId,
				statusName: statusNames[statusId],
				statusColor: resolvePtpColor(this.statusColors, statusId),
				categoryId: category.id,
				categoryName: category.name,
				categoryColor: resolvePtpColor(this.categoryColors, category.id),
				title: `Concurso de Teste ${String(index).padStart(2, '0')}`,
				description: `Descrição do concurso de teste ${String(index).padStart(2, '0')}`,
				deadline: new Date(Date.UTC(2027, (index - 1) % 12, 15, 10, 0, 0)).toISOString()
			});
		}
		// Draft tender with the highest reference: must always be excluded from the public list.
		items.push({
			id: 'fixture-tender-draft',
			referenceNumber: FIXTURE_DRAFT_REFERENCE,
			statusId: FIXTURE_DRAFT,
			statusName: 'Em Preparação',
			statusColor: resolvePtpColor(this.statusColors, FIXTURE_DRAFT),
			categoryId: FIXTURE_CONSTRUCAO,
			categoryName: 'Construção',
			categoryColor: resolvePtpColor(this.categoryColors, FIXTURE_CONSTRUCAO),
			title: 'Rascunho que não deve aparecer',
			description: 'Rascunho interno',
			deadline: '2027-12-31T10:00:00Z'
		});
		const publicItems = items
			.filter((item) => item.statusId !== FIXTURE_DRAFT)
			.sort((a, b) => b.referenceNumber.localeCompare(a.referenceNumber));
		return {
			totalCount: publicItems.length,
			items: publicItems.slice(start, start + pageSize)
		};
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
