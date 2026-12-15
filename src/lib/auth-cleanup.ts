/**
 * Deletes Better Auth rows that can never be used again, so D1 stays small.
 * Never touches user, account, oauthClient, oauthConsent, or jwks.
 */
export async function pruneAuthData(db: D1Database, now = Date.now()): Promise<PruneResult> {
  const nowIso = new Date(now).toISOString()
  const graceIso = new Date(now - REVOKED_GRACE_MS).toISOString()
  const statements = PRUNE_STATEMENTS.map(({ sql, cutoff }) =>
    db.prepare(sql).bind(cutoff === "grace" ? graceIso : nowIso),
  )
  const results = await db.batch(statements)
  return Object.fromEntries(
    PRUNE_STATEMENTS.map(({ name }, index) => [name, results[index]?.meta?.changes ?? 0]),
  ) as PruneResult
}

/** Rotated refresh tokens are kept this long for Better Auth's replay window and reuse detection. */
export const REVOKED_GRACE_MS = 24 * 60 * 60 * 1000

/** Better Auth stores dates as ISO-8601 text, so string comparison orders them correctly. */
export const PRUNE_STATEMENTS = [
  {
    name: "revokedRefreshTokens",
    sql: `DELETE FROM "oauthRefreshToken" WHERE "revoked" IS NOT NULL AND "revoked" < ?`,
    cutoff: "grace",
  },
  {
    name: "expiredRefreshTokens",
    sql: `DELETE FROM "oauthRefreshToken" WHERE "expiresAt" < ?`,
    cutoff: "now",
  },
  {
    name: "expiredAccessTokens",
    sql: `DELETE FROM "oauthAccessToken" WHERE "expiresAt" < ?`,
    cutoff: "now",
  },
  { name: "expiredSessions", sql: `DELETE FROM "session" WHERE "expiresAt" < ?`, cutoff: "now" },
  {
    name: "expiredVerifications",
    sql: `DELETE FROM "verification" WHERE "expiresAt" < ?`,
    cutoff: "now",
  },
  {
    name: "expiredClientAssertions",
    sql: `DELETE FROM "oauthClientAssertion" WHERE "expiresAt" < ?`,
    cutoff: "now",
  },
] as const satisfies readonly PruneStatement[]

interface PruneStatement {
  name: string
  sql: string
  cutoff: "now" | "grace"
}

export type PruneResult = Record<(typeof PRUNE_STATEMENTS)[number]["name"], number>
