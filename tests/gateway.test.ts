import { describe, expect, it, beforeEach } from 'vitest';
import { FixtureCreatioGateway, TEST_ORG_GUID, TEST_ORG_NAME, TEST_OWNER_EMAIL } from '../src/lib/server/creatio/fixtures.js';
import { LiveCreatioGateway, resetTokenCacheForTests } from '../src/lib/server/creatio/live.js';
import { CreatioError } from '../src/lib/server/creatio/types.js';
import type { Config } from '../src/lib/server/config.js';

const config: Config = {
	mode: 'live',
	creatioDataUrl: 'https://crm.example.test',
	creatioAuthUrl: 'https://auth.example.test',
	creatioTokenPath: '/connect/token',
	creatioClientId: 'client-id',
	creatioClientSecret: 'client-secret',
	turnstileSiteKey: '',
	turnstileSecretKey: '',
	turnstileBypass: false
};

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('fixture gateway', () => {
	it('resolves the test organisation and the three lookups', async () => {
		const gateway = new FixtureCreatioGateway();
		expect(await gateway.getOrganizationName(TEST_ORG_GUID)).toBe(TEST_ORG_NAME);
		expect(await gateway.getOrganizationName('22222222-2222-4222-8222-222222222222')).toBeNull();
		const species = await gateway.listSpecies();
		const breeds = await gateway.listBreeds();
		const sexes = await gateway.listSexes();
		expect(species.length).toBeGreaterThan(0);
		expect(breeds.some((item) => item.name === 'Labrador Retriever')).toBe(true);
		expect(sexes.map((item) => item.name)).toEqual(['Macho', 'Fêmea']);
	});

	it('creates a pet and records the testing email; accepts the vaccination file', async () => {
		const gateway = new FixtureCreatioGateway();
		const created = await gateway.createPet(TEST_ORG_GUID, {
			ownerName: 'Maria Silva',
			ownerEmail: TEST_OWNER_EMAIL,
			ownerPhone: '+351 912 345 678',
			petName: 'Rex',
			microchipNumber: '982 000 123 456 789',
			speciesId: 'species-dog',
			breedId: 'breed-labrador',
			dateOfBirth: '2024-05-10',
			sexId: 'sex-male',
			colorAndMarkings: '',
			weightKg: '12.5',
			sterilized: false,
			notes: '',
			validUntil: '2027-05-10',
			veterinarian: 'Dr. Ana Costa',
			clinic: '',
			photo: null
		});
		expect(created.createdPet).toBeTruthy();
		expect(created.createdVaccination).toBeTruthy();
		expect(gateway.submissions[0].input.ownerEmail).toBe('pedro.isidoro@peaceful-evolution.com');
		await gateway.uploadVaccinationFile({
			vaccinationId: created.createdVaccination,
			filename: 'certificado.pdf',
			mimeType: 'application/pdf',
			bytes: new Uint8Array([1, 2, 3])
		});
		expect(gateway.uploads).toHaveLength(1);
		expect(gateway.uploads[0].filename).toBe('certificado.pdf');
	});
});

describe('live gateway wire contract', () => {
	beforeEach(() => resetTokenCacheForTests());

	it('mints a client-credentials token once and reads OData with structured query parameters', async () => {
		const calls: Array<{ url: string; init?: RequestInit }> = [];
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			calls.push({ url, init });
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/0/odata/UsrPetSpecies'))
				return json({ value: [{ Id: 'species-dog', Name: 'Cão' }] });
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		expect(await gateway.listSpecies()).toEqual([{ id: 'species-dog', name: 'Cão' }]);
		expect(await gateway.listSpecies()).toEqual([{ id: 'species-dog', name: 'Cão' }]);

		const tokenCalls = calls.filter((call) => call.url.startsWith('https://auth.example.test'));
		expect(tokenCalls).toHaveLength(1);
		expect(tokenCalls[0].url).toBe('https://auth.example.test/connect/token');
		expect(tokenCalls[0].init?.method).toBe('POST');
		expect(String(tokenCalls[0].init?.body)).toContain('grant_type=client_credentials');
		expect(String(tokenCalls[0].init?.body)).toContain('client_id=client-id');
		expect(String(tokenCalls[0].init?.body)).toContain('client_secret=client-secret');

		const odata = calls.find((call) => call.url.includes('/0/odata/UsrPetSpecies'))!;
		const url = new URL(odata.url);
		expect(url.pathname).toBe('/0/odata/UsrPetSpecies');
		expect(url.searchParams.get('$select')).toBe('Id,Name');
		expect(url.searchParams.get('$orderby')).toBe('Name');
		expect((odata.init?.headers as Record<string, string>).Authorization).toBe('Bearer token-1');
		expect(url.searchParams.has('x-parameters')).toBe(false);
	});

	it('calls the process engine with the 20 pet parameters and parses the envelope', async () => {
		let processBody: Record<string, unknown> | undefined;
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/ProcessEngineService.svc/RunProcess')) {
				processBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
				return json({
					success: true,
					resultParameterValues: {
						CreatedPetParameter: 'pet-1',
						CreatedLicenceParameter: 'licence-1',
						CreatedVaccinationParameter: 'vacc-1'
					}
				});
			}
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const result = await gateway.createPet(TEST_ORG_GUID, {
			ownerName: 'Maria Silva',
			ownerEmail: TEST_OWNER_EMAIL,
			ownerPhone: '+351 912 345 678',
			petName: 'Rex',
			microchipNumber: '982 000 123 456 789',
			speciesId: 'species-dog',
			breedId: 'breed-labrador',
			dateOfBirth: '',
			sexId: '',
			colorAndMarkings: '',
			weightKg: '12.5',
			sterilized: true,
			notes: '',
			validUntil: '2027-05-10',
			veterinarian: 'Dr. Ana Costa',
			clinic: '',
			photo: { filename: 'rex.png', mimeType: 'image/png', base64: 'AQID' }
		});
		expect(result).toEqual({
			createdPet: 'pet-1',
			createdLicence: 'licence-1',
			createdVaccination: 'vacc-1'
		});
		expect(processBody?.schemaName).toBe('UsrPetCreateWithLicence');
		expect(processBody?.resultParameterNames).toEqual([
			'CreatedPetParameter',
			'CreatedLicenceParameter',
			'CreatedVaccinationParameter'
		]);
		const params = processBody?.parameterValues as Array<{ name: string; value: string }>;
		expect(params).toHaveLength(20);
		const byName = Object.fromEntries(params.map((item) => [item.name, item.value]));
		expect(byName.PhotoBase64Parameter).toBe('AQID');
		expect(byName.OwnerEmailParameter).toBe('pedro.isidoro@peaceful-evolution.com');
		expect(byName.SterilizedParameter).toBe('true');
		expect(byName.OrganizationParameter).toBe(TEST_ORG_GUID);
		expect(byName.VaccineTypeParameter).toBe('');
	});

	it('surfaces a process error envelope as a typed error', async () => {
		const fetchMock: typeof fetch = async (input) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			return json({ success: false, errorInfo: { message: 'Business failure' } });
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		await expect(gateway.getOrganizationName(TEST_ORG_GUID)).rejects.toBeInstanceOf(CreatioError);
		await expect(gateway.getOrganizationName(TEST_ORG_GUID)).rejects.toThrow('Business failure');
	});

	it('uploads the vaccination file as binary with Content-Range, Content-Disposition and query parameters', async () => {
		let uploadUrl: URL | undefined;
		let uploadInit: RequestInit | undefined;
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/0/rest/FileApiService/UploadFile')) {
				uploadUrl = new URL(url);
				uploadInit = init;
				return json({ Success: true });
			}
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		await gateway.uploadVaccinationFile({
			vaccinationId: 'vacc-1',
			filename: 'certificado.pdf',
			mimeType: 'application/pdf',
			bytes: new Uint8Array([1, 2, 3])
		});
		expect(uploadUrl?.pathname).toBe('/0/rest/FileApiService/UploadFile');
		expect(uploadUrl?.searchParams.get('totalFileLength')).toBe('3');
		expect(uploadUrl?.searchParams.get('mimeType')).toBe('application/pdf');
		expect(uploadUrl?.searchParams.get('fileName')).toBe('certificado.pdf');
		expect(uploadUrl?.searchParams.get('columnName')).toBe('Data');
		expect(uploadUrl?.searchParams.get('entitySchemaName')).toBe('UsrVaccinationRecordFile');
		expect(uploadUrl?.searchParams.get('parentColumnName')).toBe('UsrVaccinationRecord');
		expect(uploadUrl?.searchParams.get('parentColumnValue')).toBe('vacc-1');
		expect(uploadUrl?.searchParams.get('fileId')).toBeTruthy();
		const headers = uploadInit?.headers as Record<string, string>;
		expect(headers['Content-Type']).toBe('application/pdf');
		expect(headers['Content-Range']).toBe('bytes 0-2/3');
		expect(headers['Content-Disposition']).toBe('attachment; filename="certificado.pdf"');
		expect(headers.Authorization).toBe('Bearer token-1');
	});
});
