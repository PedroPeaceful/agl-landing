export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const MESSAGES = {
	required: 'This field is required.',
	email: 'Enter a valid email.',
	phone: 'Enter a valid phone number.',
	date: 'Enter a valid date.',
	decimal: 'Enter a valid decimal.',
	text: 'Enter a valid text.',
	certificateRequired: 'Anexe o documento de vacinação antes de submeter.',
	generic: 'Ocorreu um erro. Por favor, tente novamente.',
	photoTooLarge: (name: string) =>
		`The photo ${name} is larger than 5 MB. Please choose a smaller file.`
} as const;

export const PHOTO_TYPES = new Set(['image/jpeg', 'image/png']);
export const CERTIFICATE_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

export type PetFormValues = {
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
};

export type PetFormErrors = Partial<
	Record<keyof PetFormValues | 'photo' | 'certificate' | 'form' | 'turnstile', string>
>;

export const EMPTY_PET_VALUES: PetFormValues = {
	ownerName: '',
	ownerEmail: '',
	ownerPhone: '',
	petName: '',
	microchipNumber: '',
	speciesId: '',
	breedId: '',
	dateOfBirth: '',
	sexId: '',
	colorAndMarkings: '',
	weightKg: '',
	sterilized: false,
	notes: '',
	validUntil: '',
	veterinarian: '',
	clinic: ''
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_RE = /^\d+(?:[.,]\d+)?$/;

export function isValidDateInput(value: string) {
	if (!DATE_RE.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidPhone(value: string) {
	return /^\+?[0-9]{10,15}$/.test(value.replace(/[\s().-]/g, ''));
}

export function normalizeWeight(value: string) {
	return value.replace(',', '.');
}

function text(formData: FormData, name: string) {
	const value = formData.get(name);
	return typeof value === 'string' ? value.trim() : '';
}

export function readPetFormValues(formData: FormData): PetFormValues {
	return {
		ownerName: text(formData, 'ownerName'),
		ownerEmail: text(formData, 'ownerEmail'),
		ownerPhone: text(formData, 'ownerPhone'),
		petName: text(formData, 'petName'),
		microchipNumber: text(formData, 'microchipNumber'),
		speciesId: text(formData, 'speciesId'),
		breedId: text(formData, 'breedId'),
		dateOfBirth: text(formData, 'dateOfBirth'),
		sexId: text(formData, 'sexId'),
		colorAndMarkings: text(formData, 'colorAndMarkings'),
		weightKg: text(formData, 'weightKg'),
		sterilized: ['on', 'true', '1', 'yes'].includes(text(formData, 'sterilized').toLowerCase()),
		notes: text(formData, 'notes'),
		validUntil: text(formData, 'validUntil'),
		veterinarian: text(formData, 'veterinarian'),
		clinic: text(formData, 'clinic')
	};
}

function required(errors: PetFormErrors, key: keyof PetFormValues, value: string) {
	if (!value) {
		errors[key] = MESSAGES.required;
		return false;
	}
	return true;
}

function maxLength(errors: PetFormErrors, key: keyof PetFormValues, value: string, max: number) {
	if (value.length > max) errors[key] = MESSAGES.text;
}

export function validatePetValues(values: PetFormValues): PetFormErrors {
	const errors: PetFormErrors = {};
	if (required(errors, 'ownerName', values.ownerName))
		maxLength(errors, 'ownerName', values.ownerName, 250);
	if (required(errors, 'ownerEmail', values.ownerEmail)) {
		if (!EMAIL_RE.test(values.ownerEmail) || values.ownerEmail.length > 254)
			errors.ownerEmail = MESSAGES.email;
	}
	if (required(errors, 'ownerPhone', values.ownerPhone)) {
		if (!isValidPhone(values.ownerPhone)) errors.ownerPhone = MESSAGES.phone;
	}
	if (required(errors, 'petName', values.petName)) maxLength(errors, 'petName', values.petName, 250);
	if (required(errors, 'microchipNumber', values.microchipNumber))
		maxLength(errors, 'microchipNumber', values.microchipNumber, 50);
	required(errors, 'speciesId', values.speciesId);
	required(errors, 'breedId', values.breedId);
	if (values.dateOfBirth && !isValidDateInput(values.dateOfBirth))
		errors.dateOfBirth = MESSAGES.date;
	if (values.colorAndMarkings)
		maxLength(errors, 'colorAndMarkings', values.colorAndMarkings, 250);
	if (values.weightKg && !DECIMAL_RE.test(values.weightKg))
		errors.weightKg = MESSAGES.decimal;
	if (values.notes) maxLength(errors, 'notes', values.notes, 2000);
	if (required(errors, 'validUntil', values.validUntil)) {
		if (!isValidDateInput(values.validUntil)) errors.validUntil = MESSAGES.date;
	}
	if (required(errors, 'veterinarian', values.veterinarian))
		maxLength(errors, 'veterinarian', values.veterinarian, 250);
	if (values.clinic) maxLength(errors, 'clinic', values.clinic, 250);
	return errors;
}

export type FileMeta = { name: string; size: number; type: string };

export function readFileMeta(formData: FormData, name: string): FileMeta | null {
	const value = formData.get(name);
	if (!value || typeof value === 'string') return null;
	if (value.size === 0 && value.name === '') return null;
	return { name: value.name, size: value.size, type: value.type };
}

export function validatePetFiles(
	photo: FileMeta | null,
	certificate: FileMeta | null
): PetFormErrors {
	const errors: PetFormErrors = {};
	if (photo) {
		if (photo.size > MAX_FILE_BYTES) errors.photo = MESSAGES.photoTooLarge(photo.name);
		else if (!PHOTO_TYPES.has(photo.type)) errors.photo = MESSAGES.generic;
	}
	if (!certificate) errors.certificate = MESSAGES.certificateRequired;
	else if (certificate.size > MAX_FILE_BYTES) errors.certificate = MESSAGES.generic;
	else if (!CERTIFICATE_TYPES.has(certificate.type)) errors.certificate = MESSAGES.generic;
	return errors;
}
