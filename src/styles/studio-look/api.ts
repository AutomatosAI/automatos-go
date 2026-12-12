// Studio's own look over the one client (D-ONE-CLIENT, STYLE_ROUTES): GET
// /api/themes/studio-look/resolved, asked only when the discovery document lists studio_look
// (automatos-ai PRD-301 §4.9), so an older server keeps plain Studio on the phone. Without the
// capability, or with a 404, the answer is no look. Any other failure (the network, a 5xx, an answer
// the schema refuses) is logged and the phone keeps the look it had: a passing fault never drops it.

import type { ApiClient } from '../../api/client';
import { canStudioLook, type GateInput } from '../../api/capabilities';
import { isApiError } from '../../api/errors';
import { logger } from '../../lib/logger';
import { STYLE_ROUTES } from '../routes';
import { studioLookPaint, type StudioLookPaint } from './paint';
import { ResolvedStudioLookSchema, type ResolvedStudioLook } from './schema';

const NOT_FOUND = 404;

/** A read of the look: what to keep (null: plain Studio), or undefined to keep what the phone had. */
export type StudioLookRead = StudioLookPaint | null | undefined;

/** The resolved answer, or null when the server answers 404. */
export async function fetchStudioLook(
  client: ApiClient,
  signal?: AbortSignal,
): Promise<ResolvedStudioLook | null> {
  try {
    return await client.request(STYLE_ROUTES.themes.studioLook, {
      schema: ResolvedStudioLookSchema,
      signal,
    });
  } catch (error) {
    if (isApiError(error) && error.status === NOT_FOUND) return null;
    throw error;
  }
}

/** The look to keep after one read; undefined when the read failed (keep what the phone had). */
export async function readStudioLook(
  client: ApiClient,
  discovery: GateInput,
  signal?: AbortSignal,
): Promise<StudioLookRead> {
  if (!canStudioLook(discovery)) return null;
  try {
    const answer = await fetchStudioLook(client, signal);
    return answer ? studioLookPaint(answer) : null;
  } catch (error) {
    logger.warn("[styles] Studio's look could not be read; keeping the last one", error);
    return undefined;
  }
}
