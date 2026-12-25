// Tunables of the one API client (D-NO-HARDCODE): every timeout and limit it applies is named here.

/**
 * The sign-in provider has this long to give a call its token, before the call's own deadline
 * starts; past it the call fails as the network and is never sent. Clerk's own retries take
 * minutes with no connection: this is room for three of them, and short enough that an Approve or
 * an answer tapped with no signal fails while the person is still looking at it.
 */
export const TOKEN_TIMEOUT_MS = 10_000;

/** A JSON request, headers and body together, gives up after this long (a network error). */
export const REQUEST_TIMEOUT_MS = 30_000;

/**
 * A stream (a chat turn, the live events) must answer with its status within this long; the body
 * then runs for as long as the server keeps it open, under the stream limits below, until the
 * caller aborts. A stream's body read whole (bytes()) stays under this deadline until it is in.
 */
export const STREAM_CONNECT_TIMEOUT_MS = 30_000;

/**
 * A chat turn (POST /api/chat) answers its status only once the server has saved the message and
 * chosen who answers (an LLM call): a healthy turn may take a while to answer, so it gets this hard
 * cap instead (>= 120 s, Gerard, 28 Oct 2026). After the status the turn's body is read for as long
 * as the server keeps sending it, however long it runs, under the stream limits below.
 */
export const CHAT_TURN_CONNECT_TIMEOUT_MS = 120_000;

/**
 * The live events (GET /api/v1/tasks/stream) end when no byte has come for this long. The server
 * sends a heartbeat comment whenever no event has gone for BOARD_SSE_HEARTBEAT_SECONDS (20 s by
 * default): this is four and a half of them, so only a stream that has died ends here. The live
 * connection then reconnects (live-connection.ts).
 */
export const STREAM_IDLE_TIMEOUT_MS = 90_000;

/**
 * A chat turn ends when no byte has come for this long. Its stream has no heartbeat: between two
 * frames the server may be waiting on one model call or one tool. The platform's model client sets
 * no timeout of its own, so the provider SDK's 600 s per try holds; this is half as long again.
 * A turn ended here is read again from the server (thread.ts readBroke): it may still be running.
 */
export const CHAT_TURN_IDLE_TIMEOUT_MS = 15 * 60_000;

/**
 * A chat turn ends when it has been open this long, however steadily it sends. The server gives a
 * turn at most chatbot.max_tool_iterations rounds (40 by default, 100 at most), each a model call
 * and a tool, a tool of a minute or so at most (Auto's wait for a ticket is 90 s): a heavy turn
 * runs well under 40 minutes. This is half as long again. A turn ended here is read again from the
 * server (thread.ts readBroke): it may still be running there.
 */
export const CHAT_TURN_MAX_MS = 60 * 60_000;

/**
 * The live events end when they have been open this long, and reconnect at once through the path
 * a dropped stream takes (live-connection.ts: a 'stream' error, then a new stream within a second).
 * The new stream's first frame is a board_changed, which refetches the board; nothing else is
 * replayed, as after any drop. Once an hour costs one reconnect, and bounds a stream that a server
 * keeps open with a heartbeat for ever.
 */
export const STREAM_MAX_DURATION_MS = 60 * 60_000;

/**
 * One line of a chat turn, or one event of the live events, held or whole, is at most this many
 * characters; a longer one ends the stream. The largest legitimate are a chat frame carrying a
 * round's whole text (a model's answer, at most tens of thousands of tokens, JSON-escaped) and a
 * card's data, a few hundred KB at the very most; a live event is a Postgres NOTIFY payload,
 * under 8,000 bytes.
 */
export const STREAM_LINE_MAX_CHARS = 1024 * 1024;

/**
 * One stream carries at most this many characters in all; past it, it ends (the live events then
 * reconnect). A long chat turn sends a few MB; the live events send a heartbeat of a few bytes
 * every 20 s and small events, so a phone left in the foreground on a busy board reaches this
 * after many hours.
 */
export const STREAM_MAX_CHARS = 32 * 1024 * 1024;

/** A binary body (binary()) larger than this is refused unless the caller sets its own cap. */
export const BINARY_MAX_BYTES = 10 * 1024 * 1024;

/**
 * A JSON body (request()) larger than this is refused, read no further: an invalid_response. The
 * largest the app asks for is a long conversation's messages; this is far above any seen.
 */
export const JSON_MAX_BYTES = 10 * 1024 * 1024;

/**
 * An error body ({"detail": ...}, a validation error's list) is read no further than this. One
 * over it carries no detail: the status alone still says which kind of error it is.
 */
export const ERROR_BODY_MAX_BYTES = 64 * 1024;

/** A redirect's Location longer than this is dropped: no real address of a server is. */
export const REDIRECT_TARGET_MAX_CHARS = 2048;

/**
 * A storage redirect (transfer-request.ts) to an address longer than this is not followed. A
 * presigned address carries its signature, and with temporary keys a session token, in its query:
 * a few KB at most.
 */
export const STORAGE_REDIRECT_MAX_CHARS = 8192;

/**
 * A file written to the phone (transfer.ts) larger than this is refused unless the caller sets
 * its own cap (a theme's fonts and mascot files do). A Deliverable's file for the system viewer is
 * a PDF, DOCX or XLSX: this is twice the largest file the app may send (an attachment, 50 MB).
 */
export const DOWNLOAD_MAX_BYTES = 100 * 1024 * 1024;

/** A server message (a 409's detail.message) longer than this is cut before anyone sees it. */
export const SERVER_MESSAGE_MAX_CHARS = 500;

/**
 * A server's error code longer than this is cut: it goes into the error's message, for the logs.
 * The server's codes are short identifiers (digest_rate_limited, pending_invitation).
 */
export const SERVER_CODE_MAX_CHARS = 64;

/**
 * A limit's wait (a 429's Retry-After) longer than this is not believed: the words say "later".
 * The server's own windows are a minute to an hour (its rate limiter, readiness, the digest).
 */
export const RETRY_AFTER_MAX_MS = 24 * 60 * 60 * 1000;
