import type { CalendarActivity } from '../../calendar-utils.js';
import { DEFAULT_PAMA_REVIEWED_STATUS_GUID } from '../config.js';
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

export class FixtureCreatioGateway implements CreatioGateway {
	readonly submissions: Array<{ organizationId: string; input: PetRegistrationInput }> = [];
	readonly uploads: VaccinationFileInput[] = [];
	readonly annualPlanSubmissions: AnnualPlanInput[] = [];
	readonly annualPlanUploads: AnnualPlanFileInput[] = [];
	readonly adhocSubmissions: AdhocRequestInput[] = [];
	readonly calendarRequests: Array<{ organizationId: string; startDate: string; endDate: string }> = [];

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
				planStatusId: DEFAULT_PAMA_REVIEWED_STATUS_GUID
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
				planStatusId: DEFAULT_PAMA_REVIEWED_STATUS_GUID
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
