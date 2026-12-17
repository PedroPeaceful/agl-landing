import { toCreatioDateTime } from '../pama-rules.js';
import {
	readAdhocFormValues,
	todayInLisbon,
	validateAdhocValues,
	type AdhocFormErrors,
	type AdhocFormValues
} from '../pama-adhoc-rules.js';
import type { AdhocRequestInput } from './creatio/types.js';

export type AdhocSubmissionResult =
	| { ok: true; values: AdhocFormValues }
	| { ok: false; values: AdhocFormValues; errors: AdhocFormErrors };

function normalize(values: AdhocFormValues): AdhocFormValues {
	return {
		subject: values.subject.trim(),
		description: values.description.trim(),
		desiredSupportStartDate: values.desiredSupportStartDate.trim(),
		desiredSupportEndDate: values.desiredSupportEndDate.trim(),
		associationName: values.associationName.trim(),
		associationNif: values.associationNif.trim(),
		requesterName: values.requesterName.trim(),
		requesterEmail: values.requesterEmail.trim(),
		requesterPhone: values.requesterPhone.trim(),
		logisticSupportRequested: values.logisticSupportRequested.trim(),
		requestedAmount: values.requestedAmount.trim()
	};
}

export function validateAdhocSubmission(
	formData: FormData,
	today = todayInLisbon()
): AdhocSubmissionResult {
	const values = normalize(readAdhocFormValues(formData));
	const errors = validateAdhocValues(values, today);
	if (Object.keys(errors).length > 0) return { ok: false, values, errors };
	return { ok: true, values };
}

export function toAdhocInput(organizationId: string, values: AdhocFormValues): AdhocRequestInput {
	return {
		organizationId,
		subject: values.subject,
		description: values.description,
		desiredSupportStartDate: toCreatioDateTime(values.desiredSupportStartDate),
		desiredSupportEndDate: toCreatioDateTime(values.desiredSupportEndDate),
		associationName: values.associationName,
		associationNif: values.associationNif,
		requesterName: values.requesterName,
		requesterEmail: values.requesterEmail,
		requesterPhone: values.requesterPhone,
		logisticSupportRequested: values.logisticSupportRequested,
		requestedAmount: Number(values.requestedAmount.replace(',', '.'))
	};
}
