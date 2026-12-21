import { describe, expect, it, beforeEach } from 'vitest';
import {
	FIXTURE_DRAFT_TENDER_ID,
	FIXTURE_EXPIRED_TENDER_ID,
	FIXTURE_NON_PUBLISHED_TENDER_ID,
	FIXTURE_OPEN_TENDER_ID,
	FIXTURE_REQUIRED_DOCUMENTS,
	FixtureCreatioGateway,
	TEST_ORG_GUID,
	TEST_ORG_NAME,
	TEST_OWNER_EMAIL
} from '../src/lib/server/creatio/fixtures.js';
import { LiveCreatioGateway, resetTokenCacheForTests } from '../src/lib/server/creatio/live.js';
import { CreatioError } from '../src/lib/server/creatio/types.js';
import { DEFAULT_PTP_DRAFT_STATUS_GUID } from '../src/lib/server/config.js';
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
	turnstileBypass: false,
	pamaAcceptedStatusGuid: '8e2962c8-a919-46cf-a7fd-0c29c5e531c7',
	pamaAcceptedStatusGuids: ['8e2962c8-a919-46cf-a7fd-0c29c5e531c7'],
	ptpDraftStatusGuid: '7e64ae73-ce3e-4024-a74e-82bcc1bad04b',
	ptpPublishedStatusGuid: '65f01e85-69cb-43be-84c6-11016615cc83',
	ptpStatusColors: {
		'65f01e85-69cb-43be-84c6-11016615cc83': 'blue',
		'bf100fdb-940e-4544-a0f9-f1ff613a14d6': 'yellow'
	},
	ptpCategoryColors: {
		'6d033c48-c916-4b94-b871-4e68c55f0561': 'orange'
	}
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

describe('PAMA gateway contract', () => {
	beforeEach(() => resetTokenCacheForTests());

	it('fixture gateway creates a plan and uploads files with the testing email', async () => {
		const gateway = new FixtureCreatioGateway();
		expect(await gateway.getPamaOrganizationName(TEST_ORG_GUID)).toBe(TEST_ORG_NAME);
		const created = await gateway.createAnnualPlan({
			organizationId: TEST_ORG_GUID,
			associationName: 'Associação de Teste',
			associationNif: '509442013',
			planYear: 2027,
			planTitle: 'Plano de Teste',
			summary: 'Resumo',
			requesterName: 'Pedro Isidoro',
			requesterPhone: '+351912345678',
			requesterEmail: TEST_OWNER_EMAIL,
			activities: [
				{
					activityTitle: 'Atividade',
					activityDescription: 'Descrição',
					activityLocation: 'Barreiro',
					plannedStartDate: '2027-06-10T10:00:00',
					plannedEndDate: '2027-06-10T12:00:00',
					requestedBudget: 100,
					expectedParticipants: 10,
					requestedLogisticSupport: 'Apoio'
				}
			]
		});
		expect(created.createdPlan).toBe('fixture-plan-1');
		expect(gateway.annualPlanSubmissions[0].requesterEmail).toBe(TEST_OWNER_EMAIL);
		await gateway.uploadAnnualPlanFile({
			planId: created.createdPlan,
			filename: 'plano.pdf',
			mimeType: 'application/pdf',
			bytes: new Uint8Array([1, 2, 3])
		});
		expect(gateway.annualPlanUploads).toHaveLength(1);
		expect(gateway.annualPlanUploads[0].planId).toBe('fixture-plan-1');
	});

	it('live gateway resolves the PAMA organisation and calls the annual plan process with the JSON payload', async () => {
		const processBodies: Array<Record<string, unknown>> = [];
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/ProcessEngineService.svc/RunProcess')) {
				const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
				processBodies.push(body);
				if (body.schemaName === 'UsrPAMAGetOrganizationName')
					return json({ success: true, resultParameterValues: { UsrName: TEST_ORG_NAME } });
				if (body.schemaName === 'UsrPAMACreateAnnualPlanAndActivities')
					return json({
						success: true,
						resultParameterValues: { UsrCreatedAnnualPlan: 'plan-123' }
					});
			}
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		expect(await gateway.getPamaOrganizationName(TEST_ORG_GUID)).toBe(TEST_ORG_NAME);
		const params = processBodies[0].parameterValues as Array<{ name: string; value: string }>;
		expect(processBodies[0].schemaName).toBe('UsrPAMAGetOrganizationName');
		expect(params).toEqual([{ name: 'UsrOrganizationId', value: TEST_ORG_GUID }]);

		const created = await gateway.createAnnualPlan({
			organizationId: TEST_ORG_GUID,
			associationName: 'Associação de Teste',
			associationNif: '509442013',
			planYear: 2027,
			planTitle: 'Plano de Teste',
			summary: 'Resumo',
			requesterName: 'Pedro Isidoro',
			requesterPhone: '+351912345678',
			requesterEmail: TEST_OWNER_EMAIL,
			activities: [
				{
					activityTitle: 'Atividade',
					activityDescription: 'Descrição',
					activityLocation: 'Barreiro',
					plannedStartDate: '2027-06-10T10:00:00',
					plannedEndDate: '2027-06-10T12:00:00',
					requestedBudget: 1500,
					expectedParticipants: 50,
					requestedLogisticSupport: 'Apoio'
				}
			]
		});
		expect(created.createdPlan).toBe('plan-123');
		const createCall = processBodies[1];
		expect(createCall.schemaName).toBe('UsrPAMACreateAnnualPlanAndActivities');
		expect(createCall.resultParameterNames).toEqual(['UsrCreatedAnnualPlan']);
		const createParams = createCall.parameterValues as Array<{ name: string; value: string }>;
		expect(createParams).toHaveLength(1);
		expect(createParams[0].name).toBe('UsrPlanInfo');
		const planInfo = JSON.parse(createParams[0].value) as Record<string, any>;
		expect(planInfo.UsrCityCouncilRecipient).toBe(TEST_ORG_GUID);
		expect(planInfo.UsrAssociationName).toBe('Associação de Teste');
		expect(planInfo.UsrRequesterEmail).toBe(TEST_OWNER_EMAIL);
		expect(planInfo.UsrPlanYear).toBe(2027);
		expect(planInfo.UsrPlanActivitiesList).toHaveLength(1);
		expect(planInfo.UsrPlanActivitiesList[0].UsrRequestedBudget).toBe(1500);
		expect(planInfo.UsrPlanActivitiesList[0].UsrExpectedParticipants).toBe(50);
	});

	it('live gateway uploads annual plan files to UsrAnnualPlanFile with the UsrAnnualPlan parent', async () => {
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
		await gateway.uploadAnnualPlanFile({
			planId: 'plan-123',
			filename: 'plano anual.pdf',
			mimeType: 'application/pdf',
			bytes: new Uint8Array([1, 2, 3])
		});
		expect(uploadUrl?.searchParams.get('entitySchemaName')).toBe('UsrAnnualPlanFile');
		expect(uploadUrl?.searchParams.get('parentColumnName')).toBe('UsrAnnualPlan');
		expect(uploadUrl?.searchParams.get('parentColumnValue')).toBe('plan-123');
		expect(uploadUrl?.searchParams.get('columnName')).toBe('Data');
		expect(uploadUrl?.searchParams.get('fileName')).toBe('plano anual.pdf');
		expect(uploadInit?.headers as Record<string, string>).toMatchObject({
			'Content-Type': 'application/pdf',
			'Content-Range': 'bytes 0-2/3',
			'Content-Disposition': 'attachment; filename="plano anual.pdf"'
		});
	});
});


describe('PAMA ad-hoc request gateway contract', () => {
	beforeEach(() => resetTokenCacheForTests());

	const input = {
		organizationId: TEST_ORG_GUID,
		subject: 'Pedido de Teste',
		description: 'Descrição do pedido',
		desiredSupportStartDate: '2027-06-10T10:00:00',
		desiredSupportEndDate: '2027-06-10T12:00:00',
		associationName: 'Associação de Teste',
		associationNif: '509442013',
		requesterName: 'Pedro Isidoro',
		requesterEmail: TEST_OWNER_EMAIL,
		requesterPhone: '+351912345678',
		logisticSupportRequested: 'Apoio logístico de teste',
		requestedAmount: 1500
	};

	it('fixture gateway records the ad-hoc request with the testing email', async () => {
		const gateway = new FixtureCreatioGateway();
		const created = await gateway.createAdhocRequest(input);
		expect(created.createdRequest).toBe('fixture-adhoc-1');
		expect(gateway.adhocSubmissions).toHaveLength(1);
		expect(gateway.adhocSubmissions[0].requesterEmail).toBe(TEST_OWNER_EMAIL);
	});

	it('live gateway calls UsrPAMACreateAdhocRequest with the UsrAdHocRequest JSON payload', async () => {
		let body: Record<string, unknown> | undefined;
		const fetchMock: typeof fetch = async (urlInput, init) => {
			const url = typeof urlInput === 'string' ? urlInput : urlInput.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/ProcessEngineService.svc/RunProcess')) {
				body = JSON.parse(String(init?.body)) as Record<string, unknown>;
				return json({
					success: true,
					resultParameterValues: { UsrCreatedAdHocRequest: 'adhoc-123' }
				});
			}
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const created = await gateway.createAdhocRequest(input);
		expect(created.createdRequest).toBe('adhoc-123');
		expect(body?.schemaName).toBe('UsrPAMACreateAdhocRequest');
		expect(body?.resultParameterNames).toEqual(['UsrCreatedAdHocRequest']);
		const params = body?.parameterValues as Array<{ name: string; value: string }>;
		expect(params).toHaveLength(1);
		expect(params[0].name).toBe('UsrAdHocRequest');
		const payload = JSON.parse(params[0].value) as Record<string, unknown>;
		expect(payload).toEqual({
			UsrSubject: 'Pedido de Teste',
			UsrDescription: 'Descrição do pedido',
			UsrDesiredSupportStartDate: '2027-06-10T10:00:00',
			UsrDesiredSupportEndDate: '2027-06-10T12:00:00',
			UsrAssociationName: 'Associação de Teste',
			UsrAssociationNIF: '509442013',
			UsrCityCouncilRecipient: TEST_ORG_GUID,
			UsrRequesterName: 'Pedro Isidoro',
			UsrRequesterEmail: TEST_OWNER_EMAIL,
			UsrRequesterPhone: '+351912345678',
			UsrLogisticSupportRequested: 'Apoio logístico de teste',
			UsrRequestedAmount: 1500
		});
	});

	it('live gateway rejects an empty ad-hoc creation result', async () => {
		const fetchMock: typeof fetch = async (urlInput, init) => {
			const url = typeof urlInput === 'string' ? urlInput : urlInput.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
			if (body.schemaName === 'UsrPAMACreateAdhocRequest')
				return json({ success: true, resultParameterValues: {} });
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		await expect(gateway.createAdhocRequest(input)).rejects.toBeInstanceOf(CreatioError);
	});
});


describe('PAMA public calendar gateway contract', () => {
	beforeEach(() => resetTokenCacheForTests());

	it('fixture gateway returns overlapping activities for the test organisation', async () => {
		const gateway = new FixtureCreatioGateway();
		const now = new Date();
		const year = now.getUTCFullYear();
		const month = now.getUTCMonth();
		const pad = (value: number) => String(value).padStart(2, '0');
		const start = `${year}-${pad(month + 1)}-01`;
		const end = `${year}-${pad(month + 1)}-28`;
		const activities = await gateway.listCalendarActivities(TEST_ORG_GUID, start, end);
		expect(activities.length).toBe(2);
		expect(activities.map((item) => item.activityTitle)).toContain('Mercado de Natal');
		expect(activities.map((item) => item.associationName)).toContain(
			'Associação Recreativa de São João (teste)'
		);
		expect(gateway.calendarRequests).toHaveLength(1);
		expect(await gateway.listCalendarActivities('22222222-2222-4222-8222-222222222222', start, end)).toEqual([]);
		// Window before the fixture month returns nothing.
		expect(await gateway.listCalendarActivities(TEST_ORG_GUID, '2020-01-01', '2020-01-31')).toEqual([]);
	});

	it('live gateway queries UsrAnnualPlanActivity with the accepted status, org and overlap filter', async () => {
		let requestedUrl: URL | undefined;
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/0/odata/UsrAnnualPlanActivity')) {
				requestedUrl = new URL(url);
				expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer token-1');
				return json({
					value: [
						{
							Id: 'activity-1',
							UsrParentPlanId: 'plan-1',
							UsrActivityTitle: 'Mercado de Natal',
							UsrLocation: 'Parque 1º Maio',
							UsrDescription: 'Mercado de natal no centro da cidade',
							UsrPlannedStartDate: '2026-12-12T17:00:00Z',
							UsrPlannedEndDate: '2026-12-25T22:00:00Z',
							UsrParentPlan: {
								Id: 'plan-1',
								UsrPlanTitle: 'Plano',
								UsrAssociationName: 'Associação Recreativa de São João (teste)',
								UsrStatus: { Id: '9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3' }
							}
						}
					]
				});
			}
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const result = await gateway.listCalendarActivities(
			TEST_ORG_GUID,
			'2026-11-24',
			'2027-01-11'
		);
		expect(result).toEqual([
			{
				id: 'activity-1',
				planId: 'plan-1',
				activityTitle: 'Mercado de Natal',
				location: 'Parque 1º Maio',
				description: 'Mercado de natal no centro da cidade',
				plannedStartDate: '2026-12-12T17:00:00Z',
				plannedEndDate: '2026-12-25T22:00:00Z',
				associationName: 'Associação Recreativa de São João (teste)',
				planStatusId: '9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3'
			}
		]);
		expect(requestedUrl?.pathname).toBe('/0/odata/UsrAnnualPlanActivity');
		expect(requestedUrl?.searchParams.get('$select')).toBe(
			'Id,UsrParentPlanId,UsrActivityTitle,UsrLocation,UsrDescription,UsrPlannedStartDate,UsrPlannedEndDate'
		);
		expect(requestedUrl?.searchParams.get('$expand')).toBe(
			'UsrParentPlan($select=Id,UsrPlanTitle,UsrAssociationName;$expand=UsrStatus($select=Id))'
		);
		expect(requestedUrl?.searchParams.get('$filter')).toBe(
			`UsrParentPlan/UsrCityCouncilRecipient/Id eq ${TEST_ORG_GUID} and UsrParentPlan/UsrStatus/Id eq 8e2962c8-a919-46cf-a7fd-0c29c5e531c7 and UsrPlannedStartDate le 2027-01-11T00:00:00Z and UsrPlannedEndDate ge 2026-11-24T00:00:00Z`
		);
	});

	it('live gateway ORs every accepted status when several are configured', async () => {
		let requestedUrl: URL | undefined;
		const fetchMock: typeof fetch = async (input) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/0/odata/UsrAnnualPlanActivity')) {
				requestedUrl = new URL(url);
				return json({ value: [] });
			}
			throw new Error(`unexpected ${url}`);
		};
		const multiConfig = {
			...config,
			pamaAcceptedStatusGuid: '8e2962c8-a919-46cf-a7fd-0c29c5e531c7',
			pamaAcceptedStatusGuids: [
				'8e2962c8-a919-46cf-a7fd-0c29c5e531c7',
				'9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3'
			]
		};
		const gateway = new LiveCreatioGateway(multiConfig, fetchMock);
		await gateway.listCalendarActivities(TEST_ORG_GUID, '2026-12-01', '2026-12-31');
		expect(requestedUrl?.searchParams.get('$filter')).toBe(
			`UsrParentPlan/UsrCityCouncilRecipient/Id eq ${TEST_ORG_GUID} and (UsrParentPlan/UsrStatus/Id eq 8e2962c8-a919-46cf-a7fd-0c29c5e531c7 or UsrParentPlan/UsrStatus/Id eq 9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3) and UsrPlannedStartDate le 2026-12-31T00:00:00Z and UsrPlannedEndDate ge 2026-12-01T00:00:00Z`
		);
	});

	it('live gateway rejects invalid query parameters before any network call', async () => {
		const fetchMock: typeof fetch = async () => {
			throw new Error('should not fetch');
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		await expect(gateway.listCalendarActivities('bad', '2026-11-24', '2027-01-11')).rejects.toBeInstanceOf(
			CreatioError
		);
		await expect(gateway.listCalendarActivities(TEST_ORG_GUID, 'bad', '2027-01-11')).rejects.toBeInstanceOf(
			CreatioError
		);
	});
});


describe('PTP tender catalogue gateway contract', () => {
	beforeEach(() => resetTokenCacheForTests());

	it('fixture gateway excludes drafts, orders by reference desc and paginates', async () => {
		const gateway = new FixtureCreatioGateway();
		const page1 = await gateway.listTenders(TEST_ORG_GUID, 0, 10);
		expect(page1.totalCount).toBe(11);
		expect(page1.items).toHaveLength(10);
		expect(page1.items[0].referenceNumber).toBe('Ref_Num_00011');
		expect(page1.items.map((item) => item.referenceNumber)).not.toContain('Ref_Num_00012');
		expect(page1.items.some((item) => item.title.includes('Rascunho'))).toBe(false);
		expect(page1.items[0].statusColor).toBe('blue');
		expect(page1.items[0].categoryColor).toBe('orange');
		const page2 = await gateway.listTenders(TEST_ORG_GUID, 10, 10);
		expect(page2.totalCount).toBe(11);
		expect(page2.items).toHaveLength(1);
		expect(page2.items[0].referenceNumber).toBe('Ref_Num_00001');
		expect(gateway.tenderRequests).toEqual([
			{ organizationId: TEST_ORG_GUID, start: 0, pageSize: 10 },
			{ organizationId: TEST_ORG_GUID, start: 10, pageSize: 10 }
		]);
		expect(await gateway.listTenders('22222222-2222-4222-8222-222222222222', 0, 10)).toEqual({
			totalCount: 0,
			items: []
		});
	});

	it('live gateway calls the draft-excluding OData catalogue query and maps colours', async () => {
		let requestedUrl: URL | undefined;
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/0/odata/UsrPublicTenderProcurement')) {
				requestedUrl = new URL(url);
				expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer token-1');
				return json({
					'@odata.count': 20,
					value: [
						{
							Id: 'tender-1',
							UsrTenderReferenceNumber: 'Ref_Num_00051',
							UsrTitle: 'Novo Teste RG',
							UsrDescription: 'Novo Teste RG',
							UsrSubmissionDeadline: '2026-11-30T00:00:00Z',
							UsrStatusId: 'bf100fdb-940e-4544-a0f9-f1ff613a14d6',
							UsrProcurementCategoryId: '6d033c48-c916-4b94-b871-4e68c55f0561',
							UsrStatus: { Name: 'Em Análise' },
							UsrProcurementCategory: { Name: 'Construção' }
						}
					]
				});
			}
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const result = await gateway.listTenders(TEST_ORG_GUID, 10, 10);
		expect(result.totalCount).toBe(20);
		expect(result.items).toEqual([
			{
				id: 'tender-1',
				referenceNumber: 'Ref_Num_00051',
				statusId: 'bf100fdb-940e-4544-a0f9-f1ff613a14d6',
				statusName: 'Em Análise',
				statusColor: 'yellow',
				categoryId: '6d033c48-c916-4b94-b871-4e68c55f0561',
				categoryName: 'Construção',
				categoryColor: 'orange',
				title: 'Novo Teste RG',
				description: 'Novo Teste RG',
				deadline: '2026-11-30T00:00:00Z'
			}
		]);
		expect(requestedUrl?.pathname).toBe('/0/odata/UsrPublicTenderProcurement');
		expect(requestedUrl?.searchParams.get('$top')).toBe('10');
		expect(requestedUrl?.searchParams.get('$skip')).toBe('10');
		expect(requestedUrl?.searchParams.get('$count')).toBe('true');
		expect(requestedUrl?.searchParams.get('$expand')).toBe(
			'UsrStatus($select=Name),UsrProcurementCategory($select=Name)'
		);
		expect(requestedUrl?.searchParams.get('$orderby')).toBe('UsrTenderReferenceNumber desc');
		expect(requestedUrl?.searchParams.get('$select')).toBe(
			'Id,UsrTenderReferenceNumber,UsrTitle,UsrDescription,UsrSubmissionDeadline,UsrStatusId,UsrProcurementCategoryId'
		);
		expect(requestedUrl?.searchParams.get('$filter')).toBe(
			`UsrStatus/Id ne ${DEFAULT_PTP_DRAFT_STATUS_GUID} and UsrOrganization/Id eq ${TEST_ORG_GUID}`
		);
	});

	it('live gateway rejects invalid tender query parameters and surfaces OData errors', async () => {
		let calls = 0;
		const fetchMock: typeof fetch = async (input) => {
			calls += 1;
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			return json({ error: { message: 'OData failure' } });
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		await expect(gateway.listTenders('bad', 0, 10)).rejects.toBeInstanceOf(CreatioError);
		await expect(gateway.listTenders(TEST_ORG_GUID, -1, 10)).rejects.toBeInstanceOf(CreatioError);
		await expect(gateway.listTenders(TEST_ORG_GUID, 0, 0)).rejects.toBeInstanceOf(CreatioError);
		expect(calls).toBe(0);
		await expect(gateway.listTenders(TEST_ORG_GUID, 0, 10)).rejects.toBeInstanceOf(CreatioError);
	});
});


describe('PTP tender detail and bid gateway contract', () => {
	beforeEach(() => resetTokenCacheForTests());

	it('fixture gateway returns the tender detail with required documents and hides drafts/foreign tenders', async () => {
		const gateway = new FixtureCreatioGateway();
		const tender = await gateway.getTenderDetail(TEST_ORG_GUID, FIXTURE_OPEN_TENDER_ID);
		expect(tender).toMatchObject({
			id: FIXTURE_OPEN_TENDER_ID,
			referenceNumber: 'Ref_Num_00011',
			title: 'Concurso de Teste 11',
			statusId: '65f01e85-69cb-43be-84c6-11016615cc83',
			statusName: 'Publicado',
			statusColor: 'blue',
			categoryId: '6d033c48-c916-4b94-b871-4e68c55f0561',
			categoryName: 'Construção',
			categoryColor: 'orange',
			estimatedBudget: 21000,
			deadline: '2027-11-15T10:00:00.000Z',
			requiredDocuments: FIXTURE_REQUIRED_DOCUMENTS
		});
		const expired = await gateway.getTenderDetail(TEST_ORG_GUID, FIXTURE_EXPIRED_TENDER_ID);
		expect(expired?.deadline).toBe('2026-01-15T10:00:00Z');
		expect(expired?.statusId).toBe('65f01e85-69cb-43be-84c6-11016615cc83');
		const nonPublished = await gateway.getTenderDetail(
			TEST_ORG_GUID,
			FIXTURE_NON_PUBLISHED_TENDER_ID
		);
		expect(nonPublished?.statusName).toBe('Em Análise');
		expect(await gateway.getTenderDetail(TEST_ORG_GUID, FIXTURE_DRAFT_TENDER_ID)).toBeNull();
		expect(await gateway.getTenderDetail(TEST_ORG_GUID, 'missing-tender')).toBeNull();
		expect(
			await gateway.getTenderDetail('22222222-2222-4222-8222-222222222222', FIXTURE_OPEN_TENDER_ID)
		).toBeNull();
		expect(gateway.tenderDetailRequests[0]).toEqual({
			organizationId: TEST_ORG_GUID,
			tenderId: FIXTURE_OPEN_TENDER_ID
		});
	});

	it('fixture gateway records bid creation, per-file uploads and required-file links', async () => {
		const gateway = new FixtureCreatioGateway();
		const created = await gateway.createTenderResponse({
			organizationId: TEST_ORG_GUID,
			tenderId: FIXTURE_OPEN_TENDER_ID,
			companyName: 'Empresa de Teste Lda',
			companyVat: '509442013',
			contactName: 'Pedro Isidoro',
			contactEmail: TEST_OWNER_EMAIL,
			bidPrice: 1234.56,
			technicalProposal: 'Proposta técnica de teste.'
		});
		expect(created).toEqual({ createdResponseId: 'fixture-tender-response-1' });
		expect(gateway.tenderResponseSubmissions[0].contactEmail).toBe(TEST_OWNER_EMAIL);
		const upload = await gateway.uploadTenderSubmissionFile({
			responseId: created.createdResponseId,
			filename: 'cc.pdf',
			mimeType: 'application/pdf',
			bytes: new Uint8Array([37, 80, 68, 70])
		});
		expect(upload).toEqual({ fileId: 'fixture-tender-file-1' });
		await gateway.linkTenderSubmissionRequiredFile({
			requiredDocumentId: FIXTURE_REQUIRED_DOCUMENTS[0].id,
			fileId: upload.fileId
		});
		expect(gateway.tenderSubmissionFileUploads).toHaveLength(1);
		expect(gateway.tenderRequiredFileLinks).toEqual([
			{ requiredDocumentId: FIXTURE_REQUIRED_DOCUMENTS[0].id, fileId: 'fixture-tender-file-1' }
		]);
		await expect(
			gateway.createTenderResponse({
				organizationId: TEST_ORG_GUID,
				tenderId: FIXTURE_OPEN_TENDER_ID,
				companyName: '',
				companyVat: '509442013',
				contactName: 'Pedro Isidoro',
				contactEmail: TEST_OWNER_EMAIL,
				bidPrice: 1,
				technicalProposal: 'x'
			})
		).rejects.toBeInstanceOf(CreatioError);
	});

	it('live gateway reads tender detail and required documents via OData and maps colours', async () => {
		const requested: URL[] = [];
		const fetchMock: typeof fetch = async (input) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			const parsed = new URL(url);
			requested.push(parsed);
			if (parsed.pathname === '/0/odata/UsrPublicTenderProcurement') {
				return json({
					value: [
						{
							Id: 'ec89a5c8-f218-4dc5-b1d3-35948677ab23',
							UsrTenderReferenceNumber: 'Ref_Num_00055',
							UsrTitle: 'Modernização',
							UsrDescription: 'desc',
							UsrEstimatedBudget: 185000,
							UsrSubmissionDeadline: '2027-04-14T12:00:00Z',
							UsrEvaluationCriteria: 'scre',
							UsrAwardedOrganizationName: '',
							UsrProcurementCategoryId: '2e961888-71f0-41e4-aa07-90f33e776ed5',
							UsrStatusId: '65f01e85-69cb-43be-84c6-11016615cc83',
							UsrOrganizationId: TEST_ORG_GUID,
							UsrStatus: { Name: 'Publicado' },
							UsrProcurementCategory: { Name: 'Serviços de TI' }
						}
					]
				});
			}
			if (parsed.pathname === '/0/odata/UsrTenderSubmissionRequiredFiles') {
				return json({
					value: [
						{
							Id: '037c4806-be86-4358-b321-e9602bfbf26a',
							UsrDocumentName: 'Cópia CC',
							UsrDocumentDescription: 'Frente'
						}
					]
				});
			}
			throw new Error(`unexpected ${url}`);
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const detail = await gateway.getTenderDetail(
			TEST_ORG_GUID,
			'ec89a5c8-f218-4dc5-b1d3-35948677ab23'
		);
		expect(detail).toEqual({
			id: 'ec89a5c8-f218-4dc5-b1d3-35948677ab23',
			referenceNumber: 'Ref_Num_00055',
			title: 'Modernização',
			description: 'desc',
			estimatedBudget: 185000,
			deadline: '2027-04-14T12:00:00Z',
			evaluationCriteria: 'scre',
			awardedOrganizationName: '',
			statusId: '65f01e85-69cb-43be-84c6-11016615cc83',
			statusName: 'Publicado',
			statusColor: 'blue',
			categoryId: '2e961888-71f0-41e4-aa07-90f33e776ed5',
			categoryName: 'Serviços de TI',
			categoryColor: 'primary',
			organizationId: TEST_ORG_GUID,
			requiredDocuments: [
				{
					id: '037c4806-be86-4358-b321-e9602bfbf26a',
					name: 'Cópia CC',
					description: 'Frente'
				}
			]
		});
		expect(requested).toHaveLength(2);
		expect(requested[0].pathname).toBe('/0/odata/UsrPublicTenderProcurement');
		expect(requested[0].searchParams.get('$filter')).toBe(
			'Id eq ec89a5c8-f218-4dc5-b1d3-35948677ab23'
		);
		expect(requested[0].searchParams.get('$expand')).toBe(
			'UsrStatus($select=Name),UsrProcurementCategory($select=Name)'
		);
		expect(requested[0].searchParams.get('$select')).toBe(
			'Id,UsrTenderReferenceNumber,UsrTitle,UsrDescription,UsrEstimatedBudget,UsrSubmissionDeadline,UsrEvaluationCriteria,UsrAwardedOrganizationName,UsrProcurementCategoryId,UsrStatusId,UsrOrganizationId'
		);
		expect(requested[1].pathname).toBe('/0/odata/UsrTenderSubmissionRequiredFiles');
		expect(requested[1].searchParams.get('$filter')).toBe(
			'UsrPublicTenderProcurement/Id eq ec89a5c8-f218-4dc5-b1d3-35948677ab23'
		);
		expect(requested[1].searchParams.get('$select')).toBe(
			'Id,UsrDocumentName,UsrDocumentDescription'
		);
	});

	it('live gateway rejects foreign or draft tenders and invalid detail parameters', async () => {
		let calls = 0;
		let row: Record<string, unknown> = {};
		const fetchMock: typeof fetch = async (input) => {
			calls += 1;
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			return json({ value: [row] });
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const id = 'ec89a5c8-f218-4dc5-b1d3-35948677ab23';
		await expect(gateway.getTenderDetail('bad', id)).rejects.toBeInstanceOf(CreatioError);
		await expect(gateway.getTenderDetail(TEST_ORG_GUID, 'bad')).rejects.toBeInstanceOf(
			CreatioError
		);
		expect(calls).toBe(0);
		row = {
			Id: id,
			UsrOrganizationId: '22222222-2222-4222-8222-222222222222',
			UsrStatusId: '65f01e85-69cb-43be-84c6-11016615cc83'
		};
		expect(await gateway.getTenderDetail(TEST_ORG_GUID, id)).toBeNull();
		row = {
			Id: id,
			UsrOrganizationId: TEST_ORG_GUID,
			UsrStatusId: DEFAULT_PTP_DRAFT_STATUS_GUID
		};
		expect(await gateway.getTenderDetail(TEST_ORG_GUID, id)).toBeNull();
		// Only the tender lookup ran for each rejected case; no required-document query.
		expect(calls).toBe(3);
	});

	it('live gateway creates a tender response with the Creatio process payload', async () => {
		let processBody: Record<string, unknown> | undefined;
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			processBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
			return json({ success: true, resultParameterValues: { UsrCreatedResponseId: 'resp-123' } });
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const result = await gateway.createTenderResponse({
			organizationId: TEST_ORG_GUID,
			tenderId: 'ec89a5c8-f218-4dc5-b1d3-35948677ab23',
			companyName: 'Empresa de Teste Lda',
			companyVat: '509442013',
			contactName: 'Pedro Isidoro',
			contactEmail: TEST_OWNER_EMAIL,
			bidPrice: 1234.56,
			technicalProposal: 'Proposta técnica de teste.'
		});
		expect(result).toEqual({ createdResponseId: 'resp-123' });
		expect(processBody?.schemaName).toBe('Usr_PTP_CreateTenderResponse');
		expect(processBody?.resultParameterNames).toEqual(['UsrCreatedResponseId']);
		const params = new Map(
			(processBody?.parameterValues as Array<{ name: string; value: string }>).map((item) => [
				item.name,
				item.value
			])
		);
		expect(params.get('UsrOrganizationId')).toBe(TEST_ORG_GUID);
		expect(JSON.parse(params.get('UsrTenderResponseRecord') ?? '{}')).toEqual({
			UsrBidPrice: 1234.56,
			UsrCompanyName: 'Empresa de Teste Lda',
			UsrContactEmail: TEST_OWNER_EMAIL,
			UsrContactName: 'Pedro Isidoro',
			UsrTechnicalProposal: 'Proposta técnica de teste.',
			UsrTenderId: 'ec89a5c8-f218-4dc5-b1d3-35948677ab23',
			UsrCompanyVAT: '509442013'
		});
	});

	it('live gateway uploads each bid file as binary and links the returned file id', async () => {
		const bodies: Record<string, unknown>[] = [];
		const uploadUrls: URL[] = [];
		const headersSeen: RequestInit['headers'][] = [];
		const fetchMock: typeof fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (url.includes('/0/rest/FileApiService/UploadFile')) {
				uploadUrls.push(new URL(url));
				headersSeen.push(init?.headers);
				return json({ Success: true });
			}
			bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
			return json({ success: true, resultParameterValues: { UsrSucess: true } });
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		const upload = await gateway.uploadTenderSubmissionFile({
			responseId: 'resp-123',
			filename: 'cc.pdf',
			mimeType: 'application/pdf',
			bytes: new Uint8Array([37, 80, 68, 70])
		});
		expect(upload.fileId).toMatch(/^[0-9a-f-]{36}$/);
		expect(uploadUrls).toHaveLength(1);
		expect(uploadUrls[0].pathname).toBe('/0/rest/FileApiService/UploadFile');
		expect(uploadUrls[0].searchParams.get('fileId')).toBe(upload.fileId);
		expect(uploadUrls[0].searchParams.get('entitySchemaName')).toBe('UsrTenderSubmissionFile');
		expect(uploadUrls[0].searchParams.get('parentColumnName')).toBe('UsrTenderSubmission');
		expect(uploadUrls[0].searchParams.get('parentColumnValue')).toBe('resp-123');
		expect(uploadUrls[0].searchParams.get('fileName')).toBe('cc.pdf');
		expect(uploadUrls[0].searchParams.get('totalFileLength')).toBe('4');
		const headers = headersSeen[0] as Record<string, string>;
		expect(headers['Content-Range']).toBe('bytes 0-3/4');
		expect(headers['Content-Disposition']).toBe('attachment; filename="cc.pdf"');
		expect(headers['Content-Type']).toBe('application/pdf');

		await gateway.linkTenderSubmissionRequiredFile({
			requiredDocumentId: '037c4806-be86-4358-b321-e9602bfbf26a',
			fileId: upload.fileId
		});
		expect(bodies).toHaveLength(1);
		expect(bodies[0].schemaName).toBe('Usr_PTP_UpdateTenderSubmissionFile');
		expect(bodies[0].resultParameterNames).toEqual(['UsrSucess']);
		expect(bodies[0].parameterValues).toEqual([
			{
				name: 'UsrTenderSubmissionRequiredFileId',
				value: '037c4806-be86-4358-b321-e9602bfbf26a'
			},
			{ name: 'UsrTenderSubmissionFileId', value: upload.fileId }
		]);
	});

	it('live gateway reports missing response ids and failed link confirmation', async () => {
		let mode: 'missing-id' | 'link-false' = 'missing-id';
		const fetchMock: typeof fetch = async (input) => {
			const url = typeof input === 'string' ? input : input.toString();
			if (url.startsWith('https://auth.example.test'))
				return json({ access_token: 'token-1', expires_in: 3600 });
			if (mode === 'missing-id') return json({ success: true, resultParameterValues: {} });
			return json({ success: true, resultParameterValues: { UsrSucess: false } });
		};
		const gateway = new LiveCreatioGateway(config, fetchMock);
		await expect(
			gateway.createTenderResponse({
				organizationId: TEST_ORG_GUID,
				tenderId: 'ec89a5c8-f218-4dc5-b1d3-35948677ab23',
				companyName: 'Empresa',
				companyVat: '509442013',
				contactName: 'Pedro',
				contactEmail: TEST_OWNER_EMAIL,
				bidPrice: 10,
				technicalProposal: 'Proposta'
			})
		).rejects.toBeInstanceOf(CreatioError);
		mode = 'link-false';
		await expect(
			gateway.linkTenderSubmissionRequiredFile({
				requiredDocumentId: '037c4806-be86-4358-b321-e9602bfbf26a',
				fileId: 'b2a3347b-1f72-4073-a69e-2052a8c68df2'
			})
		).rejects.toBeInstanceOf(CreatioError);
	});
});
