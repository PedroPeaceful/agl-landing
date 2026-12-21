import { attachmentMimeType } from '../pama-rules.js';
import {
	PTP_BID_MESSAGES,
	parseBidPrice,
	readTenderBidValues,
	trimmedTenderBidValues,
	validateBidFile,
	validateTenderBidValues,
	type TenderBidErrors,
	type TenderBidValues
} from '../ptp-bid-rules.js';
import type { TenderRequiredDocument } from '../ptp-utils.js';

export type UploadedTenderFile = {
	requiredDocument: TenderRequiredDocument;
	filename: string;
	mimeType: string;
	bytes: Uint8Array;
};

export type ValidatedTenderBid = {
	values: TenderBidValues;
	bidPrice: number;
	files: UploadedTenderFile[];
};

export type TenderBidValidationResult =
	| { ok: true; data: ValidatedTenderBid }
	| { ok: false; values: TenderBidValues; errors: TenderBidErrors };

function documentFieldName(documentId: string) {
	return `document-${documentId}`;
}

/**
 * Server-side validation of a PTP bid. `requiredDocuments` must come fresh from Creatio,
 * never from the browser, so a tender's changed upload checklist is enforced here.
 */
export async function validateTenderBidSubmission(
	formData: FormData,
	requiredDocuments: TenderRequiredDocument[]
): Promise<TenderBidValidationResult> {
	const values = trimmedTenderBidValues(readTenderBidValues(formData));
	const errors: TenderBidErrors = validateTenderBidValues(values);
	const selected: Array<{ document: TenderRequiredDocument; file: File }> = [];
	let filesError: string | null = null;

	for (const document of requiredDocuments) {
		const entries = formData
			.getAll(documentFieldName(document.id))
			.filter((entry): entry is File => typeof entry !== 'string');
		const file = entries[0];
		if (!file || file.size === 0) {
			filesError ??= PTP_BID_MESSAGES.filesMissing;
			continue;
		}
		const problem = validateBidFile(file);
		if (problem) {
			filesError ??= problem;
			continue;
		}
		selected.push({ document, file });
	}
	if (filesError) errors.files = filesError;

	if (Object.keys(errors).length > 0) return { ok: false, values, errors };

	const bidPrice = parseBidPrice(values.bidPrice);
	if (bidPrice === null) {
		return {
			ok: false,
			values,
			errors: { bidPrice: PTP_BID_MESSAGES.bidPriceInvalid }
		};
	}

	const files: UploadedTenderFile[] = [];
	for (const { document, file } of selected) {
		files.push({
			requiredDocument: document,
			filename: file.name,
			mimeType: attachmentMimeType(file),
			bytes: new Uint8Array(await file.arrayBuffer())
		});
	}
	return { ok: true, data: { values, bidPrice, files } };
}
