import type { Config } from '../config.js';
import { FixtureCreatioGateway } from './fixtures.js';
import { LiveCreatioGateway } from './live.js';
import type { CreatioGateway } from './types.js';

export { CreatioError } from './types.js';
export type {
	AdhocRequestCreationResult,
	AdhocRequestInput,
	AnnualPlanActivityInput,
	AnnualPlanCreationResult,
	AnnualPlanFileInput,
	AnnualPlanInput,
	CreatioGateway,
	LookupItem,
	PetCreationResult,
	PetRegistrationInput,
	TenderDetail,
	TenderListItem,
	TenderListResult,
	TenderRequiredFileLinkInput,
	TenderResponseCreationResult,
	TenderResponseInput,
	TenderSubmissionFileInput,
	UploadedPhoto,
	VaccinationFileInput
} from './types.js';
export { TEST_ORG_GUID, TEST_ORG_NAME, TEST_OWNER_EMAIL } from './fixtures.js';

export function createGateway(config: Config): CreatioGateway {
	return config.mode === 'fixture'
		? new FixtureCreatioGateway({
				statusColors: config.ptpStatusColors,
				categoryColors: config.ptpCategoryColors
			})
		: new LiveCreatioGateway(config);
}
