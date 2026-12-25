// The one API client (PRD-001 §4.4, D-ONE-CLIENT): every screen's HTTP goes through it. It fills the
// route's path parameters, sends the bearer and X-Workspace-ID (auth-headers.ts), JSON-encodes plain
// bodies and passes FormData through untouched (multipart, POST /api/attachments), maps every
// failure to the taxonomy (errors.ts) and parses every JSON response with the caller's zod schema:
// without a schema the body is discarded, so no unparsed data ever leaves the client. binary() is
// the one exception, for a body that is not JSON (Auto's server voice: an MP3): it hands back the
// bytes and the response's headers, for the caller to check. file() is a file on this server, by
// its address, as bytes as they arrive, for transfer.ts to write to a file (transfer-request.ts). Every body is read under a cap
// (config.ts): a JSON body or a binary one over its cap is an invalid_response, read no further,
// and an error body over its cap gives no detail, so the status alone names the kind. A redirect
// is never followed: it is an error of its status's kind that keeps where it pointed, and a 429 is
// a limit that keeps when it lifts (its Retry-After, against the injected clock). Every call
// also says the language the person chose ("I speak") as Accept-Language, so the server writes its
// copy in it (accept-language.ts); Automatic sends none. The provider's token is waited for under a
// cap, and a call the server refuses (401) has one more try with a new token before anyone is
// signed out (token-retry.ts). The transport is injected; the real one (transport.ts, expo/fetch)
// is wired by the app shell, never by tests.

import type { z } from 'zod';

import { acceptLanguageHeaders, readLanguage, type LanguageGetter } from './accept-language';
import {
  buildAuthHeaders,
  createHeadersFor,
  type AuthHeaders,
  type SessionIdGetter,
  type TokenGetter,
  type WorkspaceIdGetter,
} from './auth-headers';
import { BodyTooLargeError } from './body';
import {
  BINARY_MAX_BYTES,
  ERROR_BODY_MAX_BYTES,
  JSON_MAX_BYTES,
  REQUEST_TIMEOUT_MS,
  STREAM_CONNECT_TIMEOUT_MS,
  STREAM_IDLE_TIMEOUT_MS,
  STREAM_MAX_DURATION_MS,
} from './config';
import { callFailure, startDeadline, type Deadline } from './deadline';
import { ApiError, errorFromResponse } from './errors';
import { parseJson } from './json';
import type { Route } from './routes';
import { isServerOrigin } from '../lib/host-text';
import type { Server } from './server';
import { opened } from './opened-stream';
import { streamLimits } from './stream-limits';
import { withToken } from './token-retry';
import { openFile, type FileBody, type FileCallOptions, type FilePort } from './transfer-request';
import type {
  StreamingResponse,
  Transport,
  TransportRequest,
  TransportResponse,
} from './transport-types';
import { buildUrl, type PathParams, type QueryParams } from './url';

const CONTENT_TYPE_HEADER = 'Content-Type';
const LOCATION_HEADER = 'location';
const RETRY_AFTER_HEADER = 'retry-after';
const JSON_CONTENT_TYPE = 'application/json';

export type ApiClientOptions = {
  readonly server: Server;
  /** The active sign-in provider's token (null when signed out); a new one when asked for fresh. */
  readonly getToken: TokenGetter;
  /** Which session that token is of (token-retry.ts); left out by a provider that has only one. */
  readonly getSessionId?: SessionIdGetter;
  /** The workspace id read back from GET /api/workspaces/current (null until known). */
  readonly getWorkspaceId: WorkspaceIdGetter;
  readonly transport: Transport;
  /** "I speak" ('en', 'pt-BR', 'auto'), read on every call; none or Automatic sends no header. */
  readonly getLanguage?: LanguageGetter;
  /**
   * Called on a 401 when the provider has no newer token (token-retry.ts), with its ApiError (the
   * code says why: a paired phone's device_revoked), once per token: concurrent 401s on the same
   * token call it once.
   */
  readonly onAuthExpired?: (error?: ApiError) => void;
  /** How long the provider has to give a call its token (TOKEN_TIMEOUT_MS when not given). */
  readonly tokenTimeoutMs?: number;
  readonly timeoutMs?: number;
  readonly connectTimeoutMs?: number;
  /** The clock a limit's lift is read against (epoch ms); the phone's own when not given. */
  readonly now?: () => number;
  /** No byte for this long ends an opened stream (STREAM_IDLE_TIMEOUT_MS when not given). */
  readonly streamIdleTimeoutMs?: number;
  /** Open for this long ends an opened stream (STREAM_MAX_DURATION_MS when not given). */
  readonly streamMaxDurationMs?: number;
};

export type CallOptions = {
  readonly params?: PathParams;
  readonly query?: QueryParams;
  /** A plain value is sent as JSON; FormData is sent as is (multipart). */
  readonly body?: unknown;
  readonly signal?: AbortSignal;
};

export type ParsedCallOptions<S extends z.ZodTypeAny> = CallOptions & { readonly schema: S };

export type StreamCallOptions = CallOptions & {
  /**
   * The status must arrive within this long; the client's own when not given. A body read as it
   * arrives has no deadline after it; one read whole (bytes()) stays under it until it is in.
   */
  readonly connectTimeoutMs?: number;
  /** No byte for this long ends the opened stream; the client's own when not given. */
  readonly idleTimeoutMs?: number;
  /** Open for this long in all ends the opened stream; the client's own when not given. */
  readonly maxDurationMs?: number;
};

export type BinaryCallOptions = CallOptions & {
  /** The whole call, status and body, gives up after this long; the client's own when not given. */
  readonly timeoutMs?: number;
  /** A body larger than this is an invalid_response, read no further (BINARY_MAX_BYTES if not given). */
  readonly maxBytes?: number;
};

/** A body that is not JSON, read whole, and the response's headers. */
export type BinaryBody = {
  readonly bytes: Uint8Array;
  /** A response header by name (any case); null when the response has none. */
  readonly header: (name: string) => string | null;
};

export interface ApiClient {
  readonly server: Server;
  /** A JSON call: the response is parsed with `schema` (an invalid_response when it does not fit). */
  request<S extends z.ZodTypeAny>(
    route: Route,
    options: ParsedCallOptions<S>,
  ): Promise<z.output<S>>;
  /** A call whose response body is not needed: it resolves once the server answers OK. */
  request(route: Route, options?: CallOptions): Promise<void>;
  /** Opens a streaming body (stream.ts, sse.ts read it); a non-OK status throws first. */
  stream(route: Route, options?: StreamCallOptions): Promise<StreamingResponse>;
  /** A body read whole as bytes, with its headers; a non-OK status throws first. */
  binary(route: Route, options?: BinaryCallOptions): Promise<BinaryBody>;
  /**
   * A file on this server, by its address, as its bytes as they arrive (transfer.ts writes them to
   * a file); a non-OK status throws first (transfer-request.ts).
   */
  file(url: string, options?: FileCallOptions): Promise<FileBody>;
  /**
   * The bearer and workspace headers for a native load of `url` outside the client (an image
   * source), only when `url` is on this server; none for any other address (auth-headers.ts).
   */
  headersFor(url: string): Promise<AuthHeaders>;
}

type Context = {
  readonly server: Server;
  readonly getToken: TokenGetter;
  readonly getSessionId?: SessionIdGetter;
  readonly getWorkspaceId: WorkspaceIdGetter;
  readonly transport: Transport;
  readonly getLanguage?: LanguageGetter;
  readonly tokenTimeoutMs?: number;
  readonly timeoutMs: number;
  readonly connectTimeoutMs: number;
  readonly streamIdleTimeoutMs: number;
  readonly streamMaxDurationMs: number;
  readonly now: () => number;
  readonly expired: (token: string | null, error: ApiError) => void;
};

/** A call ready but for its token: each try makes its request from the token it is given. */
type Prepared = (token: string | null) => Omit<TransportRequest, 'signal'>;

type AnyCallOptions = CallOptions & { readonly schema?: z.ZodTypeAny };

function isOk(status: number): boolean {
  return status >= 200 && status < 300;
}

/** onAuthExpired once per token: a later token (signed in again) can expire again. */
function expiryLatch(
  onAuthExpired?: (error?: ApiError) => void,
): (token: string | null, error: ApiError) => void {
  let lastExpired: string | null | undefined;
  return (token, error) => {
    if (token === lastExpired) return;
    lastExpired = token;
    onAuthExpired?.(error);
  };
}

function encodeBody(body: unknown): { body?: string | FormData; headers: Record<string, string> } {
  if (body === undefined) return { headers: {} };
  if (typeof FormData !== 'undefined' && body instanceof FormData) return { body, headers: {} };
  return { body: JSON.stringify(body), headers: { [CONTENT_TYPE_HEADER]: JSON_CONTENT_TYPE } };
}

/** The headers every call to the client's own server carries. */
function signedHeaders(ctx: Context, token: string | null): Readonly<Record<string, string>> {
  return {
    ...acceptLanguageHeaders(readLanguage(ctx.getLanguage)),
    ...buildAuthHeaders(token, ctx.getWorkspaceId()),
  };
}

/** URL, body and headers; a bad path parameter throws here, before a token is even asked for. */
function prepare(ctx: Context, route: Route, call: CallOptions): Prepared {
  const url = buildUrl(ctx.server.apiUrl, route.path, call.params, call.query);
  const encoded = encodeBody(call.body);
  const body = encoded.body === undefined ? {} : { body: encoded.body };
  return (token) => ({
    url,
    method: route.method,
    headers: { ...encoded.headers, ...signedHeaders(ctx, token) },
    ...body,
  });
}

function decoded(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

async function errorBody(response: TransportResponse): Promise<string> {
  try {
    return decoded(await response.bytes(ERROR_BODY_MAX_BYTES));
  } catch {
    // unreadable, or over its cap (read no further): no detail; the status alone still maps
    return '';
  }
}

/** OK through; anything else is its ApiError. What a 401 leads to is token-retry.ts's to say. */
async function checked<R extends TransportResponse>(ctx: Context, response: R): Promise<R> {
  if (isOk(response.status)) return response;
  // a redirect is an answer like any other refusal: never followed (transport.ts), only reported;
  // a limit keeps when it lifts, read against the client's clock as the answer came
  const limit = { retryAfter: response.header(RETRY_AFTER_HEADER), now: ctx.now() };
  const body = await errorBody(response);
  throw errorFromResponse(response.status, body, response.header(LOCATION_HEADER), limit);
}

function failure(error: unknown, deadline: Deadline, call: CallOptions, timeoutMs: number) {
  return callFailure(error, deadline, call.signal, timeoutMs);
}

function issueSummary(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.code}`)
    .join('; ');
}

/** Paths and codes only in the cause: the values may be user content and stay out of the logs. */
function parsedBody(schema: z.ZodTypeAny, text: string): unknown {
  const json = parseJson(text);
  if (!json) throw new ApiError('invalid_response', { cause: new Error('the body is not JSON') });
  const result = schema.safeParse(json.value);
  if (!result.success) {
    throw new ApiError('invalid_response', { cause: new Error(issueSummary(result.error)) });
  }
  return result.data;
}

async function send(ctx: Context, route: Route, call: AnyCallOptions): Promise<unknown> {
  const prepared = prepare(ctx, route, call);
  return withToken(ctx, call.signal, async (token) => {
    const request = prepared(token);
    const deadline = startDeadline(ctx.timeoutMs, call.signal);
    try {
      const sent = await ctx.transport.request({ ...request, signal: deadline.signal });
      const text = decoded(await capped(await checked(ctx, sent), JSON_MAX_BYTES));
      return call.schema ? parsedBody(call.schema, text) : undefined;
    } catch (error) {
      throw failure(error, deadline, call, ctx.timeoutMs);
    } finally {
      deadline.dispose();
    }
  });
}

/** The body under its cap; past it, an invalid_response (the server sent more than it may). */
async function capped(response: TransportResponse, maxBytes: number): Promise<Uint8Array> {
  try {
    return await response.bytes(maxBytes);
  } catch (error) {
    if (error instanceof BodyTooLargeError)
      throw new ApiError('invalid_response', { cause: error });
    throw error;
  }
}

async function fetchBinary(
  ctx: Context,
  route: Route,
  call: BinaryCallOptions,
): Promise<BinaryBody> {
  const prepared = prepare(ctx, route, call);
  const timeoutMs = call.timeoutMs ?? ctx.timeoutMs;
  return withToken(ctx, call.signal, async (token) => {
    const request = prepared(token);
    const deadline = startDeadline(timeoutMs, call.signal);
    try {
      const sent = await ctx.transport.binary({ ...request, signal: deadline.signal });
      const response = await checked(ctx, sent);
      const bytes = await capped(response, call.maxBytes ?? BINARY_MAX_BYTES);
      return Object.freeze({ bytes, header: (name: string) => response.header(name) });
    } catch (error) {
      throw failure(error, deadline, call, timeoutMs);
    } finally {
      deadline.dispose();
    }
  });
}

async function open(
  ctx: Context,
  route: Route,
  call: StreamCallOptions,
): Promise<StreamingResponse> {
  const prepared = prepare(ctx, route, call);
  const connectTimeoutMs = call.connectTimeoutMs ?? ctx.connectTimeoutMs;
  return withToken(ctx, call.signal, async (token) => {
    const request = prepared(token);
    const deadline = startDeadline(connectTimeoutMs, call.signal);
    try {
      const response = await ctx.transport.stream({ ...request, signal: deadline.signal });
      const idle = call.idleTimeoutMs ?? ctx.streamIdleTimeoutMs;
      const limits = streamLimits(idle, call.maxDurationMs ?? ctx.streamMaxDurationMs);
      return opened(await checked(ctx, response), { deadline, ms: connectTimeoutMs, limits });
    } catch (error) {
      deadline.dispose();
      throw failure(error, deadline, call, connectTimeoutMs);
    }
  });
}

/** What a file's request borrows from the client (transfer-request.ts). */
function filePort(ctx: Context): FilePort {
  return {
    server: ctx.server,
    transport: ctx.transport,
    timeoutMs: ctx.timeoutMs,
    signed: (signal, attempt) =>
      withToken(ctx, signal, (token) => attempt(signedHeaders(ctx, token))),
    checked: (response) => checked(ctx, response),
  };
}

/** True in a development build only (Metro sets it); a release build and a test run are not one. */
const BUILD = Object.freeze({ development: typeof __DEV__ !== 'undefined' && __DEV__ });

/**
 * The one client, over `options.server`. Its address must be a plain origin, and plain http only to
 * a host pairing allows it for (host-text.ts isServerOrigin, the one rule the entry points ask):
 * every request and the bearer start from it, so one built by hand, outside hostedServerFrom and
 * ownServerFrom, is refused here too, with a TypeError before anything is sent.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  if (!isServerOrigin(options.server.apiUrl, BUILD)) {
    throw new TypeError('The API client needs a plain origin, and http only on a home network');
  }
  const ctx: Context = {
    server: options.server,
    getToken: options.getToken,
    getSessionId: options.getSessionId,
    getWorkspaceId: options.getWorkspaceId,
    transport: options.transport,
    getLanguage: options.getLanguage,
    tokenTimeoutMs: options.tokenTimeoutMs,
    timeoutMs: options.timeoutMs ?? REQUEST_TIMEOUT_MS,
    connectTimeoutMs: options.connectTimeoutMs ?? STREAM_CONNECT_TIMEOUT_MS,
    streamIdleTimeoutMs: options.streamIdleTimeoutMs ?? STREAM_IDLE_TIMEOUT_MS,
    streamMaxDurationMs: options.streamMaxDurationMs ?? STREAM_MAX_DURATION_MS,
    now: options.now ?? Date.now,
    expired: expiryLatch(options.onAuthExpired),
  };
  return Object.freeze({
    server: ctx.server,
    request: ((route: Route, call: AnyCallOptions = {}) =>
      send(ctx, route, call)) as ApiClient['request'],
    stream: (route: Route, call: StreamCallOptions = {}) => open(ctx, route, call),
    binary: (route: Route, call: BinaryCallOptions = {}) => fetchBinary(ctx, route, call),
    file: (url: string, call: FileCallOptions = {}) => openFile(filePort(ctx), url, call),
    headersFor: createHeadersFor(
      ctx.server.apiUrl,
      ctx.getToken,
      ctx.getWorkspaceId,
      ctx.tokenTimeoutMs,
    ),
  });
}
