import { describe, expect, it } from 'vitest';
import {
	MAX_FILE_BYTES,
	MESSAGES,
	validatePetSubmission
} from '../src/lib/server/validation.js';
import { TEST_OWNER_EMAIL } from '../src/lib/server/creatio/fixtures.js';

function baseForm(overrides: Record<string, string> = {}) {
	const form = new FormData();
	const values: Record<string, string> = {
		ownerName: 'Maria Silva',
		ownerEmail: TEST_OWNER_EMAIL,
		ownerPhone: '+351 912 345 678',
		petName: 'Rex',
		microchipNumber: '982 000 123 456 789',
		speciesId: 'species-dog',
		breedId: 'breed-labrador',
		dateOfBirth: '2024-05-10',
		sexId: 'sex-male',
		colorAndMarkings: 'preto com uma mancha branca no peito',
		weightKg: '12,5',
		notes: 'Notas de teste',
		validUntil: '2027-05-10',
		veterinarian: 'Dr. Ana Costa',
		clinic: 'Clinica Veterinaria Central',
		...overrides
	};
	for (const [key, value] of Object.entries(values)) form.set(key, value);
	if (!overrides.certificate) {
		form.set(
			'certificate',
			new File([new Uint8Array([1, 2, 3])], 'certificado.pdf', { type: 'application/pdf' })
		);
	}
	if (overrides.sterilized) form.set('sterilized', 'on');
	return form;
}

describe('Canideos form validation', () => {
	it('accepts a complete submission using the testing email', async () => {
		const result = await validatePetSubmission(baseForm());
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.values.ownerEmail).toBe('pedro.isidoro@peaceful-evolution.com');
		expect(result.data.values.petName).toBe('Rex');
		expect(result.data.certificate.filename).toBe('certificado.pdf');
		expect(result.data.certificate.bytes.byteLength).toBe(3);
		expect(result.data.photo).toBeNull();
	});

	it('requires all mandatory fields with the as-is message', async () => {
		const form = new FormData();
		const result = await validatePetSubmission(form);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.ownerName).toBe('This field is required.');
		expect(result.errors.ownerEmail).toBe('This field is required.');
		expect(result.errors.ownerPhone).toBe('This field is required.');
		expect(result.errors.petName).toBe('This field is required.');
		expect(result.errors.microchipNumber).toBe('This field is required.');
		expect(result.errors.speciesId).toBe('This field is required.');
		expect(result.errors.breedId).toBe('This field is required.');
		expect(result.errors.validUntil).toBe('This field is required.');
		expect(result.errors.veterinarian).toBe('This field is required.');
		expect(result.errors.certificate).toBe('Anexe o documento de vacinação antes de submeter.');
		expect(result.errors.sexId).toBeUndefined();
		expect(result.errors.dateOfBirth).toBeUndefined();
	});

	it('validates email, phone, date and decimal formats', async () => {
		const result = await validatePetSubmission(
			baseForm({
				ownerEmail: 'not-an-email',
				ownerPhone: '123',
				dateOfBirth: '2024-02-31',
				weightKg: '-4',
				validUntil: 'not-a-date'
			})
		);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.ownerEmail).toBe('Enter a valid email.');
		expect(result.errors.ownerPhone).toBe('Enter a valid phone number.');
		expect(result.errors.dateOfBirth).toBe('Enter a valid date.');
		expect(result.errors.weightKg).toBe('Enter a valid decimal.');
		expect(result.errors.validUntil).toBe('Enter a valid date.');
	});

	it('rejects an oversized photo with the as-is English message and keeps optional fields empty otherwise', async () => {
		const form = baseForm();
		form.set(
			'photo',
			new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'grande.jpg', { type: 'image/jpeg' })
		);
		const result = await validatePetSubmission(form);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.photo).toBe(
			'The photo grande.jpg is larger than 5 MB. Please choose a smaller file.'
		);
	});

	it('forwards the optional photo bytes when a valid image is attached', async () => {
		const form = baseForm({ sexId: '', dateOfBirth: '', colorAndMarkings: '', weightKg: '', notes: '', clinic: '' });
		form.set('photo', new File([new Uint8Array([9, 8, 7])], 'rex.png', { type: 'image/png' }));
		const result = await validatePetSubmission(form);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.photo?.filename).toBe('rex.jpg'.replace('jpg', 'png'));
		expect(result.data.photo?.bytes.byteLength).toBe(3);
		expect(result.errors ?? undefined).toBeUndefined();
	});

	it('exposes the message constant for missing certificate', () => {
		expect(MESSAGES.certificateRequired).toBe('Anexe o documento de vacinação antes de submeter.');
	});
});
