import { redirect } from '@sveltejs/kit';
import { logError, newReference } from './log.js';

type Context = Record<string, string | number | boolean | undefined>;

/** Record a failure server-side and send the visitor to the shared error page (R-26). */
export function toErrorPage(error: unknown, context: Context = {}): never {
	const reference = newReference();
	logError('request.failure', {
		reference,
		...context,
		errorName: error instanceof Error ? error.name : typeof error,
		errorMessage: error instanceof Error ? error.message : String(error)
	});
	redirect(303, `/erro?ref=${encodeURIComponent(reference)}`);
}
