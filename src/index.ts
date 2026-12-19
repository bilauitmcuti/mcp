import { waitUntil } from "cloudflare:workers"

import { mcpCorsHeaders } from "./cors"
import type { Env } from "./env"
import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from "./version"

const DOCS_MCP_URL = "https://docs.bilauitmcuti.com/mcp-server"
const X_ROBOTS_NOINDEX = "noindex, nofollow"

/** Some MCP clients probe host-root AS metadata before path-insertion URLs. */
const WELL_KNOWN_AUTH_ALIAS: Record<string, string> = {
  "/.well-known/oauth-authorization-server": "/.well-known/oauth-authorization-server/api/auth",
}

function withWellKnownAuthAlias(request: Request, pathname: string): Request {
  const target = WELL_KNOWN_AUTH_ALIAS[pathname]
  if (!target) return request
  const url = new URL(request.url)
  url.pathname = target
  return new Request(url, request)
}

function withRobots(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set("X-Robots-Tag", X_ROBOTS_NOINDEX)
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

async function readRpcMethod(request: Request): Promise<string | undefined> {
  if (request.method !== "POST") return undefined
  try {
    const body = (await request.clone().json()) as { method?: string }
    return typeof body.method === "string" ? body.method : undefined
  } catch {
    return undefined
  }
}

/**
 * Indexable host root. Favicon crawlers (Google's favicon service, which Claude's
 * connector list uses) read icons from this page, so it must not redirect or be noindex.
 */
function landingPage(): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bila UiTM Cuti MCP</title>
<meta name="description" content="Remote MCP server for the UiTM academic calendar and Malaysia public holidays.">
<link rel="canonical" href="https://mcp.bilauitmcuti.com/">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon-32x32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/favicon-16x16.png" sizes="16x16" type="image/png">
<link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<style>body{font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;line-height:1.5}img{border-radius:12px}</style>
</head>
<body>
<img src="/icon-192.png" width="64" height="64" alt="Bila UiTM Cuti">
<h1>Bila UiTM Cuti MCP</h1>
<p>Remote MCP server for the UiTM academic calendar and Malaysia public holidays. Connect it at <code>https://mcp.bilauitmcuti.com/mcp</code>.</p>
<p><a href="${DOCS_MCP_URL}">Setup guide and documentation</a></p>
</body>
</html>`
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  })
}

function healthResponse(): Response {
  return Response.json(
    { status: "ok", name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
    {
      status: 200,
      headers: {
        ...mcpCorsHeaders(),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  )
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)

    if (pathname === "/") return landingPage()

    if (pathname === "/mcp/health") {
      if (request.method === "OPTIONS") {
        return withRobots(new Response(null, { status: 204, headers: mcpCorsHeaders() }))
      }
      if (request.method !== "GET") {
        return withRobots(new Response("Method Not Allowed", { status: 405 }))
      }
      return withRobots(healthResponse())
    }

    if (
      pathname === "/sign-in" ||
      pathname === "/sign-in/error" ||
      pathname === "/consent" ||
      pathname.startsWith("/.well-known/") ||
      pathname === "/api/auth" ||
      pathname.startsWith("/api/auth/")
    ) {
      const [{ handleAuthMigrate, handleAuthRequest }, { authErrorPage, consentPage, signInPage }] = await Promise.all([
        import("./lib/auth-http"),
        import("./lib/auth-pages"),
      ])
      const authRuntime = { backgroundTasks: waitUntil }
      if (pathname === "/sign-in/error") return withRobots(authErrorPage(request))
      if (pathname === "/sign-in") return withRobots(signInPage())
      if (pathname === "/consent") return withRobots(await consentPage(request, env, authRuntime))
      if (pathname === "/api/auth/__migrate") {
        return withRobots(await handleAuthMigrate(request, env, authRuntime))
      }
      const authRequest = withWellKnownAuthAlias(request, pathname)
      return withRobots(await handleAuthRequest(authRequest, env, authRuntime))
    }

    if (pathname !== "/mcp") {
      return withRobots(new Response("Not Found", { status: 404 }))
    }

    if (request.method === "OPTIONS") {
      return withRobots(
        new Response(null, {
          status: 204,
          headers: {
            ...mcpCorsHeaders(),
            "Access-Control-Max-Age": "86400",
          },
        }),
      )
    }

    if (request.method !== "GET" && request.method !== "POST") {
      return withRobots(new Response("Method Not Allowed", { status: 405 }))
    }

    if (!env.DB || !env.BETTER_AUTH_SECRET?.trim()) {
      return withRobots(
        Response.json(
          { error: "Authentication is not configured" },
          { status: 503, headers: { ...mcpCorsHeaders(), "cache-control": "private, no-store" } },
        ),
      )
    }

    const started = Date.now()
    const rpcMethod = await readRpcMethod(request)
    const { handleProtectedMcp } = await import("./lib/mcp-guard")
    const finalResponse = await handleProtectedMcp(request, env, { backgroundTasks: waitUntil }, rpcMethod)

    console.info("[mcp] request", {
      method: request.method,
      rpcMethod,
      status: finalResponse.status,
      ms: Date.now() - started,
    })
    return withRobots(finalResponse)
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (!env.DB) return
    const { pruneAuthData } = await import("./lib/auth-cleanup")
    ctx.waitUntil(
      pruneAuthData(env.DB)
        .then((deleted) => console.info("[auth-cleanup] pruned", deleted))
        .catch((error: unknown) => console.error("[auth-cleanup] failed", { error })),
    )
  },
} satisfies ExportedHandler<Env>
