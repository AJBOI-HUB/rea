/**
 * Fastify application factory.
 *
 * Security posture:
 *  - strict CSP, HSTS (in production), no framing, no referrer leakage
 *  - JSON body limit; no multipart
 *  - security headers applied to both API and dashboard
 *  - no request logging of bodies (they can contain bearer tokens)
 */
import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { type Db } from "./db.ts";
import { publicRoutes } from "./routes/public.ts";
import { adminRoutes } from "./routes/admin.ts";
import { AgentClient } from "./services/agent.ts";

export interface BuildOptions {
  db: Db;
  agent?: AgentClient;
  dashboardDir?: string;
  secureCookies?: boolean;
  production?: boolean;
  logger?: boolean;
}

export async function buildApp(opts: BuildOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger
      ? {
          level: process.env.LOG_LEVEL ?? "info",
          redact: [
            "req.headers.authorization",
            "req.headers.cookie",
            'res.headers["set-cookie"]',
          ],
        }
      : false,
    trustProxy: true,
    bodyLimit: 64 * 1024,
    disableRequestLogging: true,
  });

  app.addHook("onSend", async (_req, reply, payload) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("x-frame-options", "DENY");
    reply.header("referrer-policy", "no-referrer");
    reply.header(
      "permissions-policy",
      "geolocation=(), microphone=(), camera=(), interest-cohort=()",
    );
    reply.header(
      "content-security-policy",
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; " +
        "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    if (opts.production) {
      reply.header(
        "strict-transport-security",
        "max-age=31536000; includeSubDomains",
      );
    }
    return payload;
  });

  app.addContentTypeParser(
    "application/json",
    { parseAs: "string" },
    (req, body, done) => {
      if (!body || (typeof body === "string" && body.trim() === ""))
        return done(null, {});
      try {
        done(null, JSON.parse(body as string));
      } catch {
        done(
          Object.assign(new Error("invalid JSON body"), { statusCode: 400 }),
          undefined,
        );
      }
    },
  );

  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    const status = err.statusCode ?? 500;
    if (status >= 500) {
      // Log the failure without request bodies or headers that may carry secrets.
      console.error("[ajboi] unhandled", err.name, err.message);
    }
    reply.code(status).send({
      error: status >= 500 ? "internal_error" : "bad_request",
      message: status >= 500 ? "internal error" : err.message,
    });
  });

  await app.register(publicRoutes, {
    db: opts.db,
    agent: opts.agent ?? new AgentClient(),
  });
  await app.register(adminRoutes, {
    db: opts.db,
    agent: opts.agent ?? new AgentClient(),
    secureCookies: opts.secureCookies ?? false,
    sessionHours: Number(process.env.AJBOI_ADMIN_SESSION_HOURS ?? 12),
  });

  const dir =
    opts.dashboardDir ??
    path.join(fileURLToPath(new URL("..", import.meta.url)), "admin", "public");
  await app.register(fastifyStatic, {
    root: dir,
    prefix: "/admin/",
    index: ["index.html"],
    wildcard: false,
  });
  app.get("/", async (_req, reply) => reply.redirect("/admin/"));

  return app;
}
