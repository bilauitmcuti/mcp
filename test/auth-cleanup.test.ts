import { describe, expect, it } from "vitest"

import { PRUNE_STATEMENTS, pruneAuthData, REVOKED_GRACE_MS } from "../src/lib/auth-cleanup"

const PROTECTED_TABLES = ["user", "account", "oauthClient", "oauthConsent", "jwks", "oauthResource"]

function fakeDb(changes: number[]) {
  const calls: { sql: string; params: unknown[] }[] = []
  const db = {
    prepare(sql: string) {
      return {
        bind(...params: unknown[]) {
          calls.push({ sql, params })
          return { sql, params }
        },
      }
    },
    async batch(statements: unknown[]) {
      return statements.map((_, index) => ({ meta: { changes: changes[index] ?? 0 } }))
    },
  }
  return { db: db as unknown as D1Database, calls }
}

describe("pruneAuthData", () => {
  const now = Date.parse("2026-12-14T00:00:00.000Z")

  it("binds now for expiry and now minus the grace window for revoked tokens", async () => {
    const { db, calls } = fakeDb([])
    await pruneAuthData(db, now)

    const revoked = calls.find((call) => call.sql.includes('"revoked" <'))
    expect(revoked?.params).toEqual([new Date(now - REVOKED_GRACE_MS).toISOString()])
    for (const call of calls.filter((c) => c !== revoked)) {
      expect(call.params).toEqual([new Date(now).toISOString()])
    }
  })

  it("only deletes from short-lived tables", async () => {
    const { db, calls } = fakeDb([])
    await pruneAuthData(db, now)

    expect(calls).toHaveLength(PRUNE_STATEMENTS.length)
    for (const { sql } of calls) {
      expect(sql.startsWith("DELETE FROM")).toBe(true)
      for (const table of PROTECTED_TABLES) expect(sql).not.toContain(`FROM "${table}"`)
    }
  })

  it("reports deleted row counts by name", async () => {
    const { db } = fakeDb([272, 0, 0, 6, 0, 0])
    const result = await pruneAuthData(db, now)
    expect(result).toEqual({
      revokedRefreshTokens: 272,
      expiredRefreshTokens: 0,
      expiredAccessTokens: 0,
      expiredSessions: 6,
      expiredVerifications: 0,
      expiredClientAssertions: 0,
    })
  })
})
