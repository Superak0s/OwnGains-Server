import { OAuth2Client } from "google-auth-library"
import { AppError, ForbiddenError, UnauthorizedError } from "@/middleware/errorHandler.js"

const client = new OAuth2Client()

/** The verified claims taken from a Google ID token. */
export interface GoogleIdentity {
  sub: string
  email: string
  name: string | null
}

/**
 * Verifies a Google ID token against `GOOGLE_WEB_CLIENT_ID`.
 *
 * @param idToken - The raw token sent by the app.
 * @returns The Google account id, email and display name (null when absent).
 * @throws UnauthorizedError `GOOGLE_TOKEN_INVALID` for a bad token.
 * @throws ForbiddenError `GOOGLE_EMAIL_UNVERIFIED` when Google has not verified the email.
 * @throws AppError 503 `GOOGLE_UNAVAILABLE` when Google's signing certificates cannot be fetched.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
  let payload
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_WEB_CLIENT_ID,
    })
    payload = ticket.getPayload()
  } catch (err) {
    // The library prefixes this when it cannot fetch Google's signing certs
    // (network, DNS, TLS). That is our outage, not a bad token, so the app
    // must not be told to drop the user's Google sign-in.
    if (err instanceof Error && err.message.startsWith("Failed to retrieve verification certificates"))
      throw new AppError("Google sign-in is temporarily unavailable", 503, null, "GOOGLE_UNAVAILABLE")
    throw new UnauthorizedError("Invalid Google token", "GOOGLE_TOKEN_INVALID")
  }
  if (!payload?.sub || !payload.email)
    throw new UnauthorizedError("Invalid Google token", "GOOGLE_TOKEN_INVALID")
  if (payload.email_verified !== true)
    throw new ForbiddenError("This Google account's email is not verified", "GOOGLE_EMAIL_UNVERIFIED")
  return { sub: payload.sub, email: payload.email, name: payload.name ?? null }
}
