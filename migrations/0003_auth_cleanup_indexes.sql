-- Indexes for the daily prune in src/lib/auth-cleanup.ts.
CREATE INDEX IF NOT EXISTS "oauthRefreshToken_revoked_idx" ON "oauthRefreshToken" ("revoked");
CREATE INDEX IF NOT EXISTS "oauthRefreshToken_expiresAt_idx" ON "oauthRefreshToken" ("expiresAt");
CREATE INDEX IF NOT EXISTS "oauthAccessToken_expiresAt_idx" ON "oauthAccessToken" ("expiresAt");
CREATE INDEX IF NOT EXISTS "session_expiresAt_idx" ON "session" ("expiresAt");
CREATE INDEX IF NOT EXISTS "verification_expiresAt_idx" ON "verification" ("expiresAt");
