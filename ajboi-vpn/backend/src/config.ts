/**
 * Runtime configuration, read from the environment only.
 *
 * No secrets in source, no secrets in the Android APK. Every value below must be supplied by
 * the operator (see .env.example). Startup fails loudly when a production-critical value is
 * missing rather than silently running insecurely.
 */
export interface Config {
  env: "development" | "production" | "test";
  host: string;
  port: number;
  databasePath: string;
  publicBaseUrl: string;
  adminSessionHours: number;
  trustProxy: boolean;
  dashboardDir: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode = (env.NODE_ENV ?? "development") as Config["env"];
  if (mode === "production" && !env.AJBOI_PUBLIC_BASE_URL) {
    throw new Error("AJBOI_PUBLIC_BASE_URL is required in production");
  }
  return {
    env: mode,
    host: env.HOST ?? "0.0.0.0",
    port: Number(env.PORT ?? 8080),
    databasePath:
      env.AJBOI_DB_PATH ?? (mode === "test" ? ":memory:" : "./data/ajboi.db"),
    publicBaseUrl:
      env.AJBOI_PUBLIC_BASE_URL ?? `http://localhost:${env.PORT ?? 8080}`,
    adminSessionHours: Number(env.AJBOI_ADMIN_SESSION_HOURS ?? 12),
    trustProxy: env.AJBOI_TRUST_PROXY === "true" || mode === "production",
    dashboardDir: env.AJBOI_DASHBOARD_DIR ?? "admin",
  };
}
