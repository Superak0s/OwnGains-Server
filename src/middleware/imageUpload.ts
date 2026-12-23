import multer from "multer"
import type { Request, Response, NextFunction } from "express"
import { AppError, ValidationError } from "./errorHandler.js"

// Transport-level gate for /api/tracking/photos/muscle uploads. The model
// still enforces its own narrower mime list.
// Kept in sync with the model's list deliberately: multer accepting a type the
// model rejects meant a 10 MB GIF was uploaded in full and then 400'd.
const ALLOWED_MIMETYPES = new Set(["image/jpeg", "image/png", "image/webp"])

/** Multer instance for photo uploads: one image in memory, 10 MB cap, JPEG, PNG or WebP only. */
export const photoUpload = multer({
  storage: multer.memoryStorage(),
  // Every limit, not just fileSize: busboy's defaults are unlimited fields and
  // parts at 1 MiB each, all buffered into req.body before any handler runs, and
  // the 50 kb JSON cap never sees multipart. The upload form is one file plus
  // five short text fields (muscleGroups, takenAt, note, angle, customSideName).
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
    files: 1,
    fields: 8,
    fieldSize: 4096,
    parts: 10,
    fieldNameSize: 64,
    headerPairs: 50,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIMETYPES.has(file.mimetype)) cb(null, true)
    else cb(new ValidationError("Only JPEG, PNG, or WebP images are allowed"))
  },
})

// Content-Type is client-supplied and unverified, so check the magic bytes.
function matchesImageSignature(mimetype: string, buf: Buffer): boolean {
  switch (mimetype) {
    case "image/jpeg":
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    case "image/png":
      return buf
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    case "image/gif":
      return (
        buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
        buf.subarray(0, 6).toString("ascii") === "GIF89a"
      )
    case "image/webp":
      return (
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
      )
    default:
      return false
  }
}

/** Throws unless `file` is present and its bytes match its declared type. */
export function assertImageUpload(
  file: Express.Multer.File | undefined,
): asserts file is Express.Multer.File {
  if (!file) throw new ValidationError("No photo file provided")
  if (!matchesImageSignature(file.mimetype, file.buffer))
    throw new ValidationError("File content does not match declared image type")
}

// ─── Decode slots ─────────────────────────────────────────────────────────────
//
// A photo upload is up to 10 MB of body in memory and then a sharp decode of
// up to 40 MP (see progressPhoto.model.ts). Two at a time is what a small box
// carries without starving everything else of memory and of the libuv pool
// sharp shares with gzip, fs and DNS. Past that a caller gets 503 + Retry-After
// instead of a place in an unbounded queue. In-process state, like every other
// limiter here: the server is single-instance.
/** Photo decodes allowed at once, process-wide. */
export const MAX_CONCURRENT_DECODES = 2
let decodesInFlight = 0

/** All photo decode slots are taken (503 `UPLOAD_BUSY`). */
export class UploadBusyError extends AppError {
  constructor() {
    super("Server is busy processing other photos; retry shortly", 503, null, "UPLOAD_BUSY")
  }
}

/** Decode slots currently held, for the admin metrics page. */
export function decodesInUse(): number {
  return decodesInFlight
}

/** Claim a decode slot, or null when all are taken. The release is idempotent. */
export function tryAcquireDecodeSlot(): (() => void) | null {
  if (decodesInFlight >= MAX_CONCURRENT_DECODES) return null
  decodesInFlight++
  let released = false
  return () => {
    if (released) return
    released = true
    decodesInFlight--
  }
}

/**
 * Releases a claim once the route has answered, not when the client hangs up.
 * `close` fires the moment the socket drops while the decode and the insert
 * keep running, so releasing then let a client that disconnects right after
 * its body start upload after upload, each decoding in parallel. Every path
 * ends in res.end (the handler or errorHandler), even on a dead socket. The
 * timer is only a backstop for a handler that never answers.
 */
function releaseOnAnswer(res: Response, release: () => void): void {
  const end = res.end.bind(res) as (...args: unknown[]) => Response
  res.end = ((...args: unknown[]) => {
    release()
    return end(...args)
  }) as Response["end"]
  res.once("close", () => setTimeout(release, 60_000).unref())
}

/**
 * Route middleware, mounted *after* multer, so the slot covers the decode and
 * the insert only. Claimed before the body, a client trickling its upload held
 * one of the two slots for the whole request timeout, and two accounts could
 * block every photo upload on the instance. The slot is held until the
 * route answers (see releaseOnAnswer).
 *
 * @param _req - Unused.
 * @param res - Gets `Retry-After: 5` when no slot is free. The slot is released when the route answers.
 * @param next - Called once a slot is held.
 * @throws UploadBusyError when all slots are taken.
 */
export function uploadSlot(_req: Request, res: Response, next: NextFunction): void {
  const release = tryAcquireDecodeSlot()
  if (!release) {
    res.set("Retry-After", "5")
    throw new UploadBusyError()
  }
  releaseOnAnswer(res, release)
  next()
}

// Accounts with an upload body still being received. One per account bounds
// what one account can make the server buffer to one 10 MB body at a time.
const uploadingUsers = new Set<number>()

/** Mark an account as uploading, or null when it already is. The release is idempotent. */
export function tryClaimUserUpload(userId: number): (() => void) | null {
  if (uploadingUsers.has(userId)) return null
  uploadingUsers.add(userId)
  let released = false
  return () => {
    if (released) return
    released = true
    uploadingUsers.delete(userId)
  }
}

/**
 * Route middleware, mounted after authenticateToken and *before* multer:
 * an account may have one photo upload in flight, refused with 429
 * `UPLOAD_IN_PROGRESS` before its body is read.
 *
 * @param req - Authenticated request.
 * @param res - The claim is released when the route answers.
 * @param next - Called once the claim is held.
 */
export function oneUploadPerUser(req: Request, res: Response, next: NextFunction): void {
  const release = tryClaimUserUpload(req.user!.id)
  if (!release)
    throw new AppError("Another photo upload is still in progress", 429, null, "UPLOAD_IN_PROGRESS")
  releaseOnAnswer(res, release)
  next()
}
