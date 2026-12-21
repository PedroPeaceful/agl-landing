import type { CalendarActivity } from '../../calendar-utils.js';
import type { PtpColor, TenderRequiredDocument } from '../../ptp-utils.js';

export type LookupItem = { id: string; name: string };

export type UploadedPhoto = {
	filename: string;
	mimeType: string;
	base64: string;
};

export type PetRegistrationInput = {
	ownerName: string;
	ownerEmail: string;
	ownerPhone: string;
	petName: string;
	microchipNumber: string;
	speciesId: string;
	breedId: string;
	dateOfBirth: string;
	sexId: string;
	colorAndMarkings: string;
	weightKg: string;
	sterilized: boolean;
	notes: string;
	validUntil: string;
	veterinarian: string;
	clinic: string;
	photo: UploadedPhoto | null;
};

export type PetCreationResult = {
	createdPet: string;
	createdLicence: string;
	createdVaccination: string;
};

export type VaccinationFileInput = {
	vaccinationId: string;
	filename: string;
	mimeType: string;
	bytes: Uint8Array;
};

export type AnnualPlanActivityInput = {
	activityTitle: string;
	activityDescription: string;
	activityLocation: string;
	plannedStartDate: string;
	plannedEndDate: string;
	requestedBudget: number;
	expectedParticipants: number;
	requestedLogisticSupport: string;
};

export type AnnualPlanInput = {
	organizationId: string;
	associationName: string;
	associationNif: string;
	planYear: number;
	planTitle: string;
	summary: string;
	requesterName: string;
	requesterPhone: string;
	requesterEmail: string;
	activities: AnnualPlanActivityInput[];
};

export type AnnualPlanCreationResult = {
	createdPlan: string;
};

export type AnnualPlanFileInput = {
	planId: string;
	filename: string;
	mimeType: string;
	bytes: Uint8Array;
};

export type AdhocRequestInput = {
	organizationId: string;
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
	requestedAmount: number;
};

export type AdhocRequestCreationResult = {
	createdRequest: string;
};

export type TenderListItem = {
	id: string;
	referenceNumber: string;
	statusId: string;
	statusName: string;
	statusColor: PtpColor;
	categoryId: string;
	categoryName: string;
	categoryColor: PtpColor;
	title: string;
	description: string;
	deadline: string;
};

export type TenderListResult = {
	totalCount: number;
	items: TenderListItem[];
};

export type TenderDetail = {
	id: string;
	referenceNumber: string;
	title: string;
	description: string;
	estimatedBudget: number;
	deadline: string;
	evaluationCriteria: string;
	awardedOrganizationName: string;
	statusId: string;
	statusName: string;
	statusColor: PtpColor;
	categoryId: string;
	categoryName: string;
	categoryColor: PtpColor;
	organizationId: string;
	requiredDocuments: TenderRequiredDocument[];
};

export type TenderResponseInput = {
	organizationId: string;
	tenderId: string;
	companyName: string;
	companyVat: string;
	contactName: string;
	contactEmail: string;
	bidPrice: number;
	technicalProposal: string;
};

export type TenderResponseCreationResult = {
	createdResponseId: string;
};

export type TenderSubmissionFileInput = {
	responseId: string;
	filename: string;
	mimeType: string;
	bytes: Uint8Array;
};

export type TenderRequiredFileLinkInput = {
	requiredDocumentId: string;
	fileId: string;
};

export interface CreatioGateway {
	getOrganizationName(organizationId: string): Promise<string | null>;
	getPamaOrganizationName(organizationId: string): Promise<string | null>;
	listSpecies(): Promise<LookupItem[]>;
	listBreeds(): Promise<LookupItem[]>;
	listSexes(): Promise<LookupItem[]>;
	createPet(organizationId: string, input: PetRegistrationInput): Promise<PetCreationResult>;
	uploadVaccinationFile(input: VaccinationFileInput): Promise<void>;
	createAnnualPlan(input: AnnualPlanInput): Promise<AnnualPlanCreationResult>;
	uploadAnnualPlanFile(input: AnnualPlanFileInput): Promise<void>;
	createAdhocRequest(input: AdhocRequestInput): Promise<AdhocRequestCreationResult>;
	listCalendarActivities(
		organizationId: string,
		startDate: string,
		endDate: string
	): Promise<CalendarActivity[]>;
	listTenders(organizationId: string, start: number, pageSize?: number): Promise<TenderListResult>;
	getTenderDetail(organizationId: string, tenderId: string): Promise<TenderDetail | null>;
	createTenderResponse(input: TenderResponseInput): Promise<TenderResponseCreationResult>;
	uploadTenderSubmissionFile(input: TenderSubmissionFileInput): Promise<{ fileId: string }>;
	linkTenderSubmissionRequiredFile(input: TenderRequiredFileLinkInput): Promise<void>;
}

export class CreatioError extends Error {
	readonly code: string;
	constructor(message: string, code = 'creatio_error') {
		super(message);
		this.name = 'CreatioError';
		this.code = code;
	}
}
