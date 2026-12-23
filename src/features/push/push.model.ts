import { pool } from "@/config/database.js"
import type { RowDataPacket } from "mysql2"

/** Devices kept per user. Registering another drops the least recently refreshed. */
export const MAX_TOKENS_PER_USER = 10

/** Stores a device's token for the user, taking it over from whoever had it before. */
export async function saveToken(userId: number, token: string): Promise<void> {
  await pool.execute(
    "INSERT INTO push_tokens (token, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), updated_at = NOW()",
    [token, userId],
  )
  const [rows] = await pool.execute<(RowDataPacket & { token: string })[]>(
    "SELECT token FROM push_tokens WHERE user_id = ? ORDER BY updated_at DESC, token = ? DESC",
    [userId, token],
  )
  const stale = rows.slice(MAX_TOKENS_PER_USER).map((r) => r.token)
  if (stale.length) await pool.query("DELETE FROM push_tokens WHERE user_id = ? AND token IN (?)", [userId, stale])
}

export async function tokensFor(userId: number): Promise<string[]> {
  const [rows] = await pool.execute<(RowDataPacket & { token: string })[]>(
    `SELECT token FROM push_tokens WHERE user_id = ? ORDER BY updated_at DESC LIMIT ${MAX_TOKENS_PER_USER}`,
    [userId],
  )
  return rows.map((r) => r.token)
}

export async function forgetToken(token: string): Promise<void> {
  await pool.execute("DELETE FROM push_tokens WHERE token = ?", [token])
}
