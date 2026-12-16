import type { RequestHandler } from './$types';
import { legacyRedirect } from '#lib/server/legacy.js';

export const GET: RequestHandler = ({ url }) => legacyRedirect(url);
