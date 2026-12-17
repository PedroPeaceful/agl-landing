import {
	PAMA_MESSAGES,
	attachmentMimeType,
	isAllowedAttachment,
	MAX_ATTACHMENT_BYTES,
	readPamaActivities,
	readPamaHeaderValues,
	toCreatioDateTime,
	validateAnnualPlan,
	type ActivityValues,
	type AnnualPlanErrors,
	type AnnualPlanHeaderValues
} from '../pama-rules.js';

export type UploadedPlanFile = {
	filename: string;
	mimeType: string;
	bytes: Uint8Array;
};

export type ValidatedAnnualPlan = {
	header: AnnualPlanHeaderValues;
	activities: ActivityValues[];
	attachments: UploadedPlanFile[];
};

export type AnnualPlanValidationResult =
	| { ok: true; data: ValidatedAnnualPlan }
	| {
			ok: false;
			header: AnnualPlanHeaderValues;
			activities: ActivityValues[];
			attachmentNames: string[];
			errors: AnnualPlanErrors;
	  };

function trimmedHeader(header: AnnualPlanHeaderValues): AnnualPlanHeaderValues {
	return {
		associationName: header.associationName.trim(),
		associationNif: header.associationNif.trim(),
		planYear: header.planYear.trim(),
		planTitle: header.planTitle.trim(),
		summary: header.summary.trim(),
		requesterName: header.requesterName.trim(),
		requesterPhone: header.requesterPhone.trim(),
		requesterEmail: header.requesterEmail.trim()
	};
}

function trimmedActivities(activities: ActivityValues[]): ActivityValues[] {
	return activities.map((activity) => ({
		title: activity.title.trim(),
		description: activity.description.trim(),
		location: activity.location.trim(),
		plannedStartDate: activity.plannedStartDate.trim(),
		plannedEndDate: activity.plannedEndDate.trim(),
		requestedBudget: activity.requestedBudget.trim(),
		expectedParticipants: activity.expectedParticipants.trim(),
		requestedLogisticSupport: activity.requestedLogisticSupport.trim()
	}));
}

export async function validateAnnualPlanSubmission(
	formData: FormData,
	planYears: number[]
): Promise<AnnualPlanValidationResult> {
	const header = trimmedHeader(readPamaHeaderValues(formData));
	const parsedActivities = readPamaActivities(formData);
	const activities = trimmedActivities(parsedActivities.activities);

	const entries = formData.getAll('attachments');
	const files: File[] = [];
	const metas: Array<{ name: string; size: number; type: string }> = [];
	for (const entry of entries) {
		if (typeof entry === 'string') continue;
		if (entry.size === 0 && entry.name === '') continue;
		files.push(entry);
		metas.push({ name: entry.name, size: entry.size, type: entry.type });
	}

	const { errors } = validateAnnualPlan(header, activities, metas, planYears);
	if (parsedActivities.invalid) errors.activities = PAMA_MESSAGES.text;

	if (Object.keys(errors).length > 0) {
		return {
			ok: false,
			header,
			activities,
			attachmentNames: metas.map((item) => item.name),
			errors
		};
	}

	const attachments: UploadedPlanFile[] = [];
	for (const file of files) {
		if (!isAllowedAttachment(file) || file.size > MAX_ATTACHMENT_BYTES) continue;
		attachments.push({
			filename: file.name,
			mimeType: attachmentMimeType(file),
			bytes: new Uint8Array(await file.arrayBuffer())
		});
	}

	return { ok: true, data: { header, activities, attachments } };
}

export function toAnnualPlanInput(
	organizationId: string,
	data: ValidatedAnnualPlan
) {
	return {
		organizationId,
		associationName: data.header.associationName,
		associationNif: data.header.associationNif,
		planYear: Number(data.header.planYear),
		planTitle: data.header.planTitle,
		summary: data.header.summary,
		requesterName: data.header.requesterName,
		requesterPhone: data.header.requesterPhone,
		requesterEmail: data.header.requesterEmail,
		activities: data.activities.map((activity) => ({
			activityTitle: activity.title,
			activityDescription: activity.description,
			activityLocation: activity.location,
			plannedStartDate: toCreatioDateTime(activity.plannedStartDate),
			plannedEndDate: toCreatioDateTime(activity.plannedEndDate),
			requestedBudget: Number(activity.requestedBudget.replace(',', '.')),
			expectedParticipants: Number(activity.expectedParticipants),
			requestedLogisticSupport: activity.requestedLogisticSupport
		}))
	};
}
