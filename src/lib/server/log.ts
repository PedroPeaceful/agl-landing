type FieldValue = string | number | boolean | null | undefined;

/** Structured server log. Secrets are never passed to this helper. */
export function logEvent(event: string, fields: Record<string, FieldValue> = {}) {
	const payload: Record<string, FieldValue> = { event, at: new Date().toISOString(), ...fields };
	console.log(JSON.stringify(payload));
}

export function logError(event: string, fields: Record<string, FieldValue> = {}) {
	const payload: Record<string, FieldValue> = { event, at: new Date().toISOString(), ...fields };
	console.error(JSON.stringify(payload));
}

export function newReference() {
	return crypto.randomUUID();
}
