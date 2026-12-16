import {
	MESSAGES,
	MAX_FILE_BYTES,
	PHOTO_TYPES,
	CERTIFICATE_TYPES,
	readPetFormValues,
	validatePetValues,
	validatePetFiles,
	readFileMeta,
	type PetFormValues,
	type PetFormErrors
} from '../pet-rules.js';

export { MESSAGES, MAX_FILE_BYTES, normalizeWeight } from '../pet-rules.js';
export type { PetFormValues, PetFormErrors } from '../pet-rules.js';

export type UploadedFileBytes = {
	filename: string;
	mimeType: string;
	bytes: Uint8Array;
};

export type ValidatedPetSubmission = {
	values: PetFormValues;
	photo: UploadedFileBytes | null;
	certificate: UploadedFileBytes;
};

export type PetValidationResult =
	| { ok: true; data: ValidatedPetSubmission }
	| { ok: false; values: PetFormValues; errors: PetFormErrors };

export async function validatePetSubmission(formData: FormData): Promise<PetValidationResult> {
	const values = readPetFormValues(formData);
	const errors: PetFormErrors = validatePetValues(values);
	const photoFile = formData.get('photo');
	const certificateFile = formData.get('certificate');
	const photoMeta = readFileMeta(formData, 'photo');
	const certificateMeta = readFileMeta(formData, 'certificate');
	Object.assign(errors, validatePetFiles(photoMeta, certificateMeta));

	let photo: UploadedFileBytes | null = null;
	if (photoMeta && !errors.photo && photoFile instanceof File && PHOTO_TYPES.has(photoFile.type))
		photo = {
			filename: photoFile.name,
			mimeType: photoFile.type,
			bytes: new Uint8Array(await photoFile.arrayBuffer())
		};

	let certificate: UploadedFileBytes | null = null;
	if (
		certificateMeta &&
		!errors.certificate &&
		certificateFile instanceof File &&
		CERTIFICATE_TYPES.has(certificateFile.type) &&
		certificateFile.size <= MAX_FILE_BYTES
	)
		certificate = {
			filename: certificateFile.name,
			mimeType: certificateFile.type,
			bytes: new Uint8Array(await certificateFile.arrayBuffer())
		};

	if (Object.keys(errors).length > 0) return { ok: false, values, errors };
	return { ok: true, data: { values, photo, certificate: certificate! } };
}

export function bytesToBase64(bytes: Uint8Array) {
	const chunkSize = 0x8000;
	let binary = '';
	for (let index = 0; index < bytes.length; index += chunkSize)
		binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
	return btoa(binary);
}
