import type { Config } from '../config.js';
import type { CalendarActivity } from '../../calendar-utils.js';
import { resolvePtpColor } from '../../ptp-utils.js';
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

type FetchLike = typeof fetch;
type TokenCacheEntry = { token: string; expiresAt: number };

// Workers' native fetch must not receive the gateway instance as its receiver.
const defaultFetch: FetchLike = (input, init) => fetch(input, init);
const tokenCache = new Map<string, TokenCacheEntry>();

/** Test helper: clear the per-isolate token cache. */
export function resetTokenCacheForTests() {
	tokenCache.clear();
}

function normalizeResultValue(raw: unknown): Record<string, unknown> {
	let value = raw;
	if (typeof value === 'string') {
		try {
			value = JSON.parse(value);
		} catch {
			return {};
		}
	}
	if (Array.isArray(value)) {
		const out: Record<string, unknown> = {};
		for (const item of value) {
			if (item && typeof item === 'object') {
				const entry = item as Record<string, unknown>;
				const name = entry.name ?? entry.Name;
				if (typeof name === 'string') out[name] = entry.value ?? entry.Value ?? '';
			}
		}
		return out;
	}
	if (value && typeof value === 'object') {
		const record = value as Record<string, unknown>;
		if (record.Data && typeof record.Data === 'object' && !Array.isArray(record.Data))
			return record.Data as Record<string, unknown>;
		return record;
	}
	return {};
}

function asText(value: unknown) {
	return value == null ? '' : String(value).trim();
}

export class LiveCreatioGateway implements CreatioGateway {
	private readonly config: Config;
	private readonly fetchImpl: FetchLike;

	constructor(config: Config, fetchImpl: FetchLike = defaultFetch) {
		this.config = config;
		this.fetchImpl = fetchImpl;
	}

	private async getToken() {
		const cached = tokenCache.get(this.config.creatioClientId);
		if (cached && cached.expiresAt > Date.now() + 5_000) return cached.token;

		const body = new URLSearchParams({
			grant_type: 'client_credentials',
			client_id: this.config.creatioClientId,
			client_secret: this.config.creatioClientSecret
		});
		let response: Response;
		try {
			response = await this.fetchImpl(`${this.config.creatioAuthUrl}${this.config.creatioTokenPath}`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded',
					Accept: 'application/json'
				},
				body
			});
		} catch {
			throw new CreatioError('Could not reach the Creatio token endpoint', 'token_network');
		}
		const text = await response.text();
		if (!response.ok)
			throw new CreatioError(`Creatio token endpoint returned HTTP ${response.status}`, 'token_http');
		let data: Record<string, unknown>;
		try {
			data = JSON.parse(text) as Record<string, unknown>;
		} catch {
			throw new CreatioError('Creatio token endpoint returned invalid JSON', 'token_parse');
		}
		const token = asText(data.access_token);
		const expiresIn = Number(data.expires_in);
		if (!token) throw new CreatioError('Creatio token response has no access_token', 'token_response');
		if (!Number.isFinite(expiresIn) || expiresIn <= 0)
			throw new CreatioError('Creatio token response has no expires_in', 'token_response');
		tokenCache.set(this.config.creatioClientId, {
			token,
			expiresAt: Date.now() + Math.max(0, expiresIn * 1000 - 30_000)
		});
		return token;
	}

	private async odataList(object: string): Promise<LookupItem[]> {
		const token = await this.getToken();
		const url = new URL(`${this.config.creatioDataUrl}/0/odata/${object}`);
		url.searchParams.set('$select', 'Id,Name');
		url.searchParams.set('$orderby', 'Name');
		let response: Response;
		try {
			response = await this.fetchImpl(url.toString(), {
				method: 'GET',
				headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
			});
		} catch {
			throw new CreatioError(`Could not reach Creatio OData ${object}`, 'odata_network');
		}
		const text = await response.text();
		if (!response.ok)
			throw new CreatioError(`Creatio OData ${object} returned HTTP ${response.status}`, 'odata_http');
		let data: Record<string, unknown>;
		try {
			data = JSON.parse(text) as Record<string, unknown>;
		} catch {
			throw new CreatioError(`Creatio OData ${object} returned invalid JSON`, 'odata_parse');
		}
		if (data.error) throw new CreatioError(`Creatio OData ${object} returned an error`, 'odata_error');
		const values = data.value;
		if (!Array.isArray(values))
			throw new CreatioError(`Creatio OData ${object} returned no value array`, 'odata_shape');
		return values
			.map((row) => {
				const item = (row ?? {}) as Record<string, unknown>;
				const id = item.Id ?? item.id;
				const name = item.Name ?? item.name;
				return { id: id == null ? '' : String(id), name: name == null ? '' : String(name) };
			})
			.filter((item) => item.id !== '' && item.name !== '');
	}

	private async runProcess(
		schemaName: string,
		parameterValues: Array<{ name: string; value: string }>,
		outputs: string[]
	) {
		const token = await this.getToken();
		let response: Response;
		try {
			response = await this.fetchImpl(
				`${this.config.creatioDataUrl}/0/ServiceModel/ProcessEngineService.svc/RunProcess`,
				{
					method: 'POST',
					headers: {
						Authorization: `Bearer ${token}`,
						'Content-Type': 'application/json',
						Accept: 'application/json'
					},
					body: JSON.stringify({
						schemaName,
						parameterValues,
						resultParameterNames: outputs
					})
				}
			);
		} catch {
			throw new CreatioError(`Could not reach Creatio process ${schemaName}`, 'process_network');
		}
		const text = await response.text();
		if (!response.ok)
			throw new CreatioError(
				`Creatio process ${schemaName} returned HTTP ${response.status}`,
				'process_http'
			);
		let parsed: Record<string, unknown>;
		try {
			parsed = JSON.parse(text) as Record<string, unknown>;
		} catch {
			throw new CreatioError(`Creatio process ${schemaName} returned invalid JSON`, 'process_parse');
		}
		const success =
			parsed.success === true || String(parsed.success ?? '').toLowerCase() === 'true';
		if (!success) {
			const errorInfo = parsed.errorInfo as Record<string, unknown> | undefined;
			const message = asText(errorInfo?.message) || `Creatio process ${schemaName} failed`;
			throw new CreatioError(message, 'process_failed');
		}
		return normalizeResultValue(parsed.resultParameterValues);
	}

	async getOrganizationName(organizationId: string) {
		const result = await this.runProcess(
			'UsrPetGetOrganizationName',
			[{ name: 'UsrOrganizationId', value: organizationId }],
			['UsrName']
		);
		const name = asText(result.UsrName ?? result.Usrname ?? result.Usrname);
		return name || null;
	}

	async getPamaOrganizationName(organizationId: string) {
		const result = await this.runProcess(
			'UsrPAMAGetOrganizationName',
			[{ name: 'UsrOrganizationId', value: organizationId }],
			['UsrName']
		);
		const name = asText(result.UsrName ?? result.Usrname);
		return name || null;
	}

	async listSpecies() {
		return this.odataList('UsrPetSpecies');
	}

	async listBreeds() {
		return this.odataList('UsrPetBreed');
	}

	async listSexes() {
		return this.odataList('UsrPetSex');
	}

	async createPet(organizationId: string, input: PetRegistrationInput): Promise<PetCreationResult> {
		const parameters: Array<{ name: string; value: string }> = [
			{ name: 'PetNameParameter', value: input.petName },
			{ name: 'SpeciesParameter', value: input.speciesId },
			{ name: 'BreedParameter', value: input.breedId },
			{ name: 'SexParameter', value: input.sexId },
			{ name: 'MicrochipNumberParameter', value: input.microchipNumber },
			{ name: 'ColorMarkingsParameter', value: input.colorAndMarkings },
			{ name: 'WeightParameter', value: input.weightKg },
			{ name: 'NotesParameter', value: input.notes },
			{ name: 'OwnerEmailParameter', value: input.ownerEmail },
			{ name: 'OwnerPhoneParameter', value: input.ownerPhone },
			{ name: 'OwnerNameParameter', value: input.ownerName },
			{ name: 'OrganizationParameter', value: organizationId },
			{ name: 'BirthDateParameter', value: input.dateOfBirth },
			{ name: 'VaccineTypeParameter', value: '' },
			{ name: 'AdministeredOnParameter', value: '' },
			{ name: 'ValidUntilParameter', value: input.validUntil },
			{ name: 'VeterinarianParameter', value: input.veterinarian },
			{ name: 'ClinicParameter', value: input.clinic },
			{ name: 'SterilizedParameter', value: input.sterilized ? 'true' : 'false' },
			{ name: 'PhotoBase64Parameter', value: input.photo?.base64 ?? '' }
		];
		const result = await this.runProcess('UsrPetCreateWithLicence', parameters, [
			'CreatedPetParameter',
			'CreatedLicenceParameter',
			'CreatedVaccinationParameter'
		]);
		const createdPet = asText(result.CreatedPetParameter);
		const createdLicence = asText(result.CreatedLicenceParameter);
		const createdVaccination = asText(result.CreatedVaccinationParameter);
		if (!createdPet)
			throw new CreatioError('The process ran but returned no pet identifier.', 'missing_pet_id');
		return { createdPet, createdLicence, createdVaccination };
	}

	async createAnnualPlan(input: AnnualPlanInput): Promise<AnnualPlanCreationResult> {
		if (!input.organizationId || !input.associationName || !input.activities.length)
			throw new CreatioError('Annual plan payload is incomplete', 'plan_validation');
		const payload = {
			UsrAssociationName: input.associationName,
			UsrCityCouncilRecipient: input.organizationId,
			UsrAssociationNIF: input.associationNif,
			UsrPlanActivitiesList: input.activities.map((activity) => ({
				UsrActivityDescription: activity.activityDescription,
				UsrActivityLocation: activity.activityLocation,
				UsrActivityTitle: activity.activityTitle,
				UsrRequestedBudget: activity.requestedBudget,
				UsrExpectedParticipants: activity.expectedParticipants,
				UsrPlannedEndDate: activity.plannedEndDate,
				UsrPlannedStartDate: activity.plannedStartDate,
				UsrRequestedLogisticSupport: activity.requestedLogisticSupport
			})),
			UsrPlanTitle: input.planTitle,
			UsrPlanYear: input.planYear,
			UsrRequesterEmail: input.requesterEmail,
			UsrRequesterName: input.requesterName,
			UsrRequesterPhone: input.requesterPhone,
			UsrSummary: input.summary
		};
		const result = await this.runProcess(
			'UsrPAMACreateAnnualPlanAndActivities',
			[{ name: 'UsrPlanInfo', value: JSON.stringify(payload) }],
			['UsrCreatedAnnualPlan']
		);
		const createdPlan = asText(result.UsrCreatedAnnualPlan);
		if (!createdPlan)
			throw new CreatioError('The process ran but returned no annual plan identifier.', 'missing_plan_id');
		return { createdPlan };
	}

	private async uploadFileToCreatio(input: {
		entitySchemaName: string;
		parentColumnName: string;
		parentColumnValue: string;
		filename: string;
		mimeType: string;
		bytes: Uint8Array;
	}) {
		const token = await this.getToken();
		const fileId = crypto.randomUUID();
		const query = new URLSearchParams({
			fileId,
			totalFileLength: String(input.bytes.length),
			mimeType: input.mimeType,
			fileName: input.filename,
			columnName: 'Data',
			entitySchemaName: input.entitySchemaName,
			parentColumnName: input.parentColumnName,
			parentColumnValue: input.parentColumnValue
		});
		const safeFilename = input.filename.replace(/["\r\n]/g, '_');
		let response: Response;
		try {
			response = await this.fetchImpl(
				`${this.config.creatioDataUrl}/0/rest/FileApiService/UploadFile?${query.toString()}`,
				{
					method: 'POST',
					headers: {
						Authorization: `Bearer ${token}`,
						'Content-Type': input.mimeType,
						'Content-Range': `bytes 0-${input.bytes.length - 1}/${input.bytes.length}`,
						'Content-Disposition': `attachment; filename="${safeFilename}"`
					},
					body: new Blob([input.bytes as unknown as BlobPart], { type: input.mimeType })
				}
			);
		} catch {
			throw new CreatioError('Could not reach the Creatio file endpoint', 'upload_network');
		}
		const text = await response.text();
		if (!response.ok)
			throw new CreatioError(`Creatio file import returned HTTP ${response.status}`, 'upload_http');
		let data: Record<string, unknown>;
		try {
			data = JSON.parse(text) as Record<string, unknown>;
		} catch {
			throw new CreatioError('Creatio file import returned invalid JSON', 'upload_parse');
		}
		const ok = data.Success === true || data.success === true;
		if (!ok) throw new CreatioError('Creatio file import was not accepted', 'upload_rejected');
		return { fileId };
	}

	async uploadVaccinationFile(input: VaccinationFileInput) {
		if (!input.vaccinationId || !input.filename || input.bytes.length === 0)
			throw new CreatioError('Vaccination file payload is incomplete', 'upload_validation');
		await this.uploadFileToCreatio({
			entitySchemaName: 'UsrVaccinationRecordFile',
			parentColumnName: 'UsrVaccinationRecord',
			parentColumnValue: input.vaccinationId,
			filename: input.filename,
			mimeType: input.mimeType,
			bytes: input.bytes
		});
	}

	async uploadAnnualPlanFile(input: AnnualPlanFileInput) {
		if (!input.planId || !input.filename || input.bytes.length === 0)
			throw new CreatioError('Annual plan file payload is incomplete', 'upload_validation');
		await this.uploadFileToCreatio({
			entitySchemaName: 'UsrAnnualPlanFile',
			parentColumnName: 'UsrAnnualPlan',
			parentColumnValue: input.planId,
			filename: input.filename,
			mimeType: input.mimeType,
			bytes: input.bytes
		});
	}

	private async odataGetJson(url: URL, label: string) {
		const token = await this.getToken();
		let response: Response;
		try {
			response = await this.fetchImpl(url.toString(), {
				method: 'GET',
				headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
			});
		} catch {
			throw new CreatioError(`Could not reach Creatio OData ${label}`, 'odata_network');
		}
		const text = await response.text();
		if (!response.ok)
			throw new CreatioError(`Creatio OData ${label} returned HTTP ${response.status}`, 'odata_http');
		let data: Record<string, unknown>;
		try {
			data = JSON.parse(text) as Record<string, unknown>;
		} catch {
			throw new CreatioError(`Creatio OData ${label} returned invalid JSON`, 'odata_parse');
		}
		if (data.error)
			throw new CreatioError(`Creatio OData ${label} returned an error`, 'odata_error');
		return data;
	}

	async getTenderDetail(organizationId: string, tenderId: string): Promise<TenderDetail | null> {
		const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
		if (!uuid.test(organizationId) || !uuid.test(tenderId))
			throw new CreatioError('Invalid tender detail parameters', 'tender_validation');
		const url = new URL(`${this.config.creatioDataUrl}/0/odata/UsrPublicTenderProcurement`);
		url.searchParams.set('$filter', `Id eq ${tenderId}`);
		url.searchParams.set('$expand', 'UsrStatus($select=Name),UsrProcurementCategory($select=Name)');
		url.searchParams.set(
			'$select',
			'Id,UsrTenderReferenceNumber,UsrTitle,UsrDescription,UsrEstimatedBudget,UsrSubmissionDeadline,UsrEvaluationCriteria,UsrAwardedOrganizationName,UsrProcurementCategoryId,UsrStatusId,UsrOrganizationId'
		);
		const data = await this.odataGetJson(url, 'UsrPublicTenderProcurement');
		const values = data.value;
		if (!Array.isArray(values))
			throw new CreatioError(
				'Creatio OData UsrPublicTenderProcurement returned no value array',
				'odata_shape'
			);
		if (values.length === 0) return null;
		const row = (values[0] ?? {}) as Record<string, unknown>;
		const rowOrganizationId = asText(row.UsrOrganizationId);
		if (rowOrganizationId.toLowerCase() !== organizationId.toLowerCase()) return null;
		const statusId = asText(row.UsrStatusId);
		if (statusId.toLowerCase() === this.config.ptpDraftStatusGuid.toLowerCase()) return null;
		const categoryId = asText(row.UsrProcurementCategoryId);
		const statusRaw = row.UsrStatus;
		const categoryRaw = row.UsrProcurementCategory;
		const status = (Array.isArray(statusRaw) ? statusRaw[0] : statusRaw) as
			| Record<string, unknown>
			| undefined;
		const category = (Array.isArray(categoryRaw) ? categoryRaw[0] : categoryRaw) as
			| Record<string, unknown>
			| undefined;

		const docsUrl = new URL(
			`${this.config.creatioDataUrl}/0/odata/UsrTenderSubmissionRequiredFiles`
		);
		docsUrl.searchParams.set('$filter', `UsrPublicTenderProcurement/Id eq ${tenderId}`);
		docsUrl.searchParams.set('$select', 'Id,UsrDocumentName,UsrDocumentDescription');
		const docsData = await this.odataGetJson(docsUrl, 'UsrTenderSubmissionRequiredFiles');
		const docValues = docsData.value;
		if (!Array.isArray(docValues))
			throw new CreatioError(
				'Creatio OData UsrTenderSubmissionRequiredFiles returned no value array',
				'odata_shape'
			);
		const requiredDocuments = docValues
			.map((value) => {
				const doc = (value ?? {}) as Record<string, unknown>;
				return {
					id: asText(doc.Id),
					name: asText(doc.UsrDocumentName),
					description: asText(doc.UsrDocumentDescription)
				};
			})
			.filter((document) => document.id !== '');

		const estimatedBudget = Number(row.UsrEstimatedBudget ?? 0);
		return {
			id: asText(row.Id),
			referenceNumber: asText(row.UsrTenderReferenceNumber),
			title: asText(row.UsrTitle),
			description: asText(row.UsrDescription),
			estimatedBudget: Number.isFinite(estimatedBudget) ? estimatedBudget : 0,
			deadline: asText(row.UsrSubmissionDeadline),
			evaluationCriteria: asText(row.UsrEvaluationCriteria),
			awardedOrganizationName: asText(row.UsrAwardedOrganizationName),
			statusId,
			statusName: asText(status?.Name ?? row.UsrStatusName),
			statusColor: resolvePtpColor(this.config.ptpStatusColors, statusId),
			categoryId,
			categoryName: asText(category?.Name ?? row.UsrProcurementCategoryName),
			categoryColor: resolvePtpColor(this.config.ptpCategoryColors, categoryId),
			organizationId: rowOrganizationId,
			requiredDocuments
		};
	}

	async createTenderResponse(input: TenderResponseInput): Promise<TenderResponseCreationResult> {
		const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
		if (
			!uuid.test(input.organizationId) ||
			!uuid.test(input.tenderId) ||
			!input.companyName.trim() ||
			!input.companyVat.trim() ||
			!input.contactName.trim() ||
			!input.contactEmail.trim() ||
			!input.technicalProposal.trim() ||
			!Number.isFinite(input.bidPrice) ||
			input.bidPrice <= 0
		)
			throw new CreatioError('Invalid tender response payload', 'tender_validation');
		const payload = {
			UsrBidPrice: input.bidPrice,
			UsrCompanyName: input.companyName,
			UsrContactEmail: input.contactEmail,
			UsrContactName: input.contactName,
			UsrTechnicalProposal: input.technicalProposal,
			UsrTenderId: input.tenderId,
			UsrCompanyVAT: input.companyVat
		};
		const result = await this.runProcess(
			'Usr_PTP_CreateTenderResponse',
			[
				{ name: 'UsrOrganizationId', value: input.organizationId },
				{ name: 'UsrTenderResponseRecord', value: JSON.stringify(payload) }
			],
			['UsrCreatedResponseId']
		);
		const createdResponseId = asText(result.UsrCreatedResponseId);
		if (!createdResponseId)
			throw new CreatioError(
				'The process ran but returned no tender response identifier.',
				'missing_tender_response_id'
			);
		return { createdResponseId };
	}

	async uploadTenderSubmissionFile(input: TenderSubmissionFileInput) {
		if (!input.responseId || !input.filename || !input.mimeType || input.bytes.length === 0)
			throw new CreatioError('Tender submission file payload is incomplete', 'upload_validation');
		return this.uploadFileToCreatio({
			entitySchemaName: 'UsrTenderSubmissionFile',
			parentColumnName: 'UsrTenderSubmission',
			parentColumnValue: input.responseId,
			filename: input.filename,
			mimeType: input.mimeType,
			bytes: input.bytes
		});
	}

	async linkTenderSubmissionRequiredFile(input: TenderRequiredFileLinkInput) {
		const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
		if (!uuid.test(input.requiredDocumentId) || !input.fileId)
			throw new CreatioError('Invalid tender required file link payload', 'tender_validation');
		const result = await this.runProcess(
			'Usr_PTP_UpdateTenderSubmissionFile',
			[
				{ name: 'UsrTenderSubmissionRequiredFileId', value: input.requiredDocumentId },
				{ name: 'UsrTenderSubmissionFileId', value: input.fileId }
			],
			['UsrSucess']
		);
		const output = result.UsrSucess ?? result.UsrSuccess;
		if (output !== undefined && String(output).trim().toLowerCase() === 'false')
			throw new CreatioError(
				'Creatio did not confirm the required-document file link',
				'tender_link_failed'
			);
	}

	async listTenders(
		organizationId: string,
		start: number,
		pageSize = 10
	): Promise<TenderListResult> {
		const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
		if (
			!uuid.test(organizationId) ||
			!uuid.test(this.config.ptpDraftStatusGuid) ||
			!Number.isInteger(start) ||
			start < 0 ||
			!Number.isInteger(pageSize) ||
			pageSize <= 0 ||
			pageSize > 50
		)
			throw new CreatioError('Invalid tender query parameters', 'tender_validation');
		const token = await this.getToken();
		const url = new URL(`${this.config.creatioDataUrl}/0/odata/UsrPublicTenderProcurement`);
		url.searchParams.set('$top', String(pageSize));
		url.searchParams.set('$skip', String(start));
		url.searchParams.set(
			'$filter',
			`UsrStatus/Id ne ${this.config.ptpDraftStatusGuid} and UsrOrganization/Id eq ${organizationId}`
		);
		url.searchParams.set('$count', 'true');
		url.searchParams.set('$expand', 'UsrStatus($select=Name),UsrProcurementCategory($select=Name)');
		url.searchParams.set('$orderby', 'UsrTenderReferenceNumber desc');
		url.searchParams.set(
			'$select',
			'Id,UsrTenderReferenceNumber,UsrTitle,UsrDescription,UsrSubmissionDeadline,UsrStatusId,UsrProcurementCategoryId'
		);
		let response: Response;
		try {
			response = await this.fetchImpl(url.toString(), {
				method: 'GET',
				headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
			});
		} catch {
			throw new CreatioError(
				'Could not reach Creatio OData UsrPublicTenderProcurement',
				'odata_network'
			);
		}
		const text = await response.text();
		if (!response.ok)
			throw new CreatioError(
				`Creatio OData UsrPublicTenderProcurement returned HTTP ${response.status}`,
				'odata_http'
			);
		let data: Record<string, unknown>;
		try {
			data = JSON.parse(text) as Record<string, unknown>;
		} catch {
			throw new CreatioError(
				'Creatio OData UsrPublicTenderProcurement returned invalid JSON',
				'odata_parse'
			);
		}
		if (data.error)
			throw new CreatioError(
				'Creatio OData UsrPublicTenderProcurement returned an error',
				'odata_error'
			);
		const values = data.value;
		if (!Array.isArray(values))
			throw new CreatioError(
				'Creatio OData UsrPublicTenderProcurement returned no value array',
				'odata_shape'
			);
		const totalRaw = data['@odata.count'] ?? data.odata_count;
		const totalCount = Number(totalRaw);
		if (!Number.isFinite(totalCount) || totalCount < 0)
			throw new CreatioError(
				'Creatio OData UsrPublicTenderProcurement returned no count',
				'odata_shape'
			);
		const items: TenderListItem[] = values
			.map((value) => {
				const row = (value ?? {}) as Record<string, unknown>;
				const statusRaw = row.UsrStatus;
				const categoryRaw = row.UsrProcurementCategory;
				const status = (Array.isArray(statusRaw) ? statusRaw[0] : statusRaw) as
					| Record<string, unknown>
					| undefined;
				const category = (Array.isArray(categoryRaw) ? categoryRaw[0] : categoryRaw) as
					| Record<string, unknown>
					| undefined;
				const statusId = asText(row.UsrStatusId ?? status?.Id);
				const categoryId = asText(row.UsrProcurementCategoryId ?? category?.Id);
				return {
					id: asText(row.Id),
					referenceNumber: asText(row.UsrTenderReferenceNumber),
					statusId,
					statusName: asText(status?.Name ?? row.UsrStatusName),
					statusColor: resolvePtpColor(this.config.ptpStatusColors, statusId),
					categoryId,
					categoryName: asText(category?.Name ?? row.UsrProcurementCategoryName),
					categoryColor: resolvePtpColor(this.config.ptpCategoryColors, categoryId),
					title: asText(row.UsrTitle),
					description: asText(row.UsrDescription),
					deadline: asText(row.UsrSubmissionDeadline)
				};
			})
			.filter((item) => item.id !== '');
		return { totalCount, items };
	}

	async listCalendarActivities(
		organizationId: string,
		startDate: string,
		endDate: string
	): Promise<CalendarActivity[]> {
		const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
		const date = /^\d{4}-\d{2}-\d{2}$/;
		const statusGuids = this.config.pamaAcceptedStatusGuids;
		if (
			!uuid.test(organizationId) ||
			statusGuids.length === 0 ||
			statusGuids.some((status) => !uuid.test(status)) ||
			!date.test(startDate) ||
			!date.test(endDate)
		)
			throw new CreatioError('Invalid calendar query parameters', 'calendar_validation');
		const statusFilter =
			statusGuids.length === 1
				? `UsrParentPlan/UsrStatus/Id eq ${statusGuids[0]}`
				: `(${statusGuids.map((status) => `UsrParentPlan/UsrStatus/Id eq ${status}`).join(' or ')})`;
		const token = await this.getToken();
		const url = new URL(`${this.config.creatioDataUrl}/0/odata/UsrAnnualPlanActivity`);
		url.searchParams.set(
			'$select',
			'Id,UsrParentPlanId,UsrActivityTitle,UsrLocation,UsrDescription,UsrPlannedStartDate,UsrPlannedEndDate'
		);
		url.searchParams.set(
			'$expand',
			'UsrParentPlan($select=Id,UsrPlanTitle,UsrAssociationName;$expand=UsrStatus($select=Id))'
		);
		url.searchParams.set(
			'$filter',
			`UsrParentPlan/UsrCityCouncilRecipient/Id eq ${organizationId} and ${statusFilter} and UsrPlannedStartDate le ${endDate}T00:00:00Z and UsrPlannedEndDate ge ${startDate}T00:00:00Z`
		);
		let response: Response;
		try {
			response = await this.fetchImpl(url.toString(), {
				method: 'GET',
				headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
			});
		} catch {
			throw new CreatioError('Could not reach Creatio OData UsrAnnualPlanActivity', 'odata_network');
		}
		const text = await response.text();
		if (!response.ok)
			throw new CreatioError(
				`Creatio OData UsrAnnualPlanActivity returned HTTP ${response.status}`,
				'odata_http'
			);
		let data: Record<string, unknown>;
		try {
			data = JSON.parse(text) as Record<string, unknown>;
		} catch {
			throw new CreatioError('Creatio OData UsrAnnualPlanActivity returned invalid JSON', 'odata_parse');
		}
		if (data.error)
			throw new CreatioError('Creatio OData UsrAnnualPlanActivity returned an error', 'odata_error');
		const values = data.value;
		if (!Array.isArray(values))
			throw new CreatioError('Creatio OData UsrAnnualPlanActivity returned no value array', 'odata_shape');
		const activities = values
			.map((value) => {
				const row = (value ?? {}) as Record<string, unknown>;
				const parentRaw = row.UsrParentPlan;
				const parent = (Array.isArray(parentRaw) ? parentRaw[0] : parentRaw) as
					| Record<string, unknown>
					| undefined;
				const statusRaw = parent?.UsrStatus;
				const status = (Array.isArray(statusRaw) ? statusRaw[0] : statusRaw) as
					| Record<string, unknown>
					| undefined;
				return {
					id: asText(row.Id),
					planId: asText(row.UsrParentPlanId ?? parent?.Id),
					activityTitle: asText(row.UsrActivityTitle),
					location: asText(row.UsrLocation),
					description: asText(row.UsrDescription),
					plannedStartDate: asText(row.UsrPlannedStartDate),
					plannedEndDate: asText(row.UsrPlannedEndDate),
					associationName: asText(parent?.UsrAssociationName),
					planStatusId: asText(status?.Id)
				};
			})
			.filter((activity) => activity.id && activity.activityTitle && activity.plannedStartDate)
			.sort((a, b) =>
				a.plannedStartDate === b.plannedStartDate
					? a.activityTitle.localeCompare(b.activityTitle, 'pt-PT')
					: a.plannedStartDate.localeCompare(b.plannedStartDate)
			);
		return activities;
	}

	async createAdhocRequest(input: AdhocRequestInput): Promise<AdhocRequestCreationResult> {
		if (!input.organizationId || !input.subject || !input.requesterEmail)
			throw new CreatioError('Ad-hoc request payload is incomplete', 'adhoc_validation');
		const payload = {
			UsrSubject: input.subject,
			UsrDescription: input.description,
			UsrDesiredSupportStartDate: input.desiredSupportStartDate,
			UsrDesiredSupportEndDate: input.desiredSupportEndDate,
			UsrAssociationName: input.associationName,
			UsrAssociationNIF: input.associationNif,
			UsrCityCouncilRecipient: input.organizationId,
			UsrRequesterName: input.requesterName,
			UsrRequesterEmail: input.requesterEmail,
			UsrRequesterPhone: input.requesterPhone,
			UsrLogisticSupportRequested: input.logisticSupportRequested,
			UsrRequestedAmount: input.requestedAmount
		};
		const result = await this.runProcess(
			'UsrPAMACreateAdhocRequest',
			[{ name: 'UsrAdHocRequest', value: JSON.stringify(payload) }],
			['UsrCreatedAdHocRequest']
		);
		const createdRequest = asText(result.UsrCreatedAdHocRequest);
		if (!createdRequest)
			throw new CreatioError(
				'The process ran but returned no ad-hoc request identifier.',
				'missing_adhoc_id'
			);
		return { createdRequest };
	}
}
