import "server-only";
import { MAX_BODY_BYTES } from "@/contracts/limits";
import { ApiError, invalid, publicError } from "./errors";

export const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

export function json(value: unknown, status = 200, headers: HeadersInit = {}): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "private, no-store");
  return Response.json(value, { status, headers: responseHeaders });
}

export function errorResponse(error: unknown): Response {
  const safe = publicError(error);
  return json({ error: { code: safe.code, message: safe.message, ...(safe.fieldErrors ? { fieldErrors: safe.fieldErrors } : {}), ...(safe.details ? { details: safe.details } : {}) } }, safe.status);
}

export async function endpoint(work: () => Promise<Response>): Promise<Response> {
  try { return await work(); } catch (error) { return errorResponse(error); }
}

export async function readMutation(request: Request): Promise<unknown> {
  const expectedOrigin = process.env.APP_ORIGIN;
  if (!expectedOrigin) throw new ApiError("INTERNAL_ERROR", "Application origin is not configured.");
  if (request.headers.get("origin") !== expectedOrigin) throw new ApiError("FORBIDDEN", "Request origin is not allowed.");
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json.");
  const length = request.headers.get("content-length");
  if (length && /^\d+$/.test(length) && Number(length) > MAX_BODY_BYTES) throw new ApiError("PAYLOAD_TOO_LARGE", "Request body exceeds 16 KiB.");
  const reader = request.body?.getReader();
  if (!reader) invalid("body", "A JSON body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new ApiError("PAYLOAD_TOO_LARGE", "Request body exceeds 16 KiB.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { invalid("body", "Body must contain valid JSON."); }
}
