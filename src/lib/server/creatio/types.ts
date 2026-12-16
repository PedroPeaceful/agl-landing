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

export interface CreatioGateway {
	getOrganizationName(organizationId: string): Promise<string | null>;
	listSpecies(): Promise<LookupItem[]>;
	listBreeds(): Promise<LookupItem[]>;
	listSexes(): Promise<LookupItem[]>;
	createPet(organizationId: string, input: PetRegistrationInput): Promise<PetCreationResult>;
	uploadVaccinationFile(input: VaccinationFileInput): Promise<void>;
}

export class CreatioError extends Error {
	readonly code: string;
	constructor(message: string, code = 'creatio_error') {
		super(message);
		this.name = 'CreatioError';
		this.code = code;
	}
}
