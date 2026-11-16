import { networkInterfaces } from "node:os";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env";
import { ApiError, errorBody } from "./errors";
import { setBuildRunner } from "./jobs";
import { assetRoutes, media } from "./routes/assets";
import { buildRoutes, runBuild } from "./routes/builds";
import { feedRoutes } from "./routes/feeds";
import { sessionRoutes } from "./routes/session";

setBuildRunner(runBuild);

const app = new Hono();

app.use(
  "*",
  cors({
    origin: env.EXPO_PUBLIC_API_URL ?? "*",
    exposeHeaders: ["content-range", "accept-ranges", "content-length"],
  }),
);

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json(errorBody(error.code, error.message), error.status as 400);
  }
  console.error(error);
  return c.json(errorBody("internal", "Internal error"), 500);
});

app.notFound((c) => c.json(errorBody("not_found", "Unknown route"), 404));

/** A phone on the same network needs the LAN address, so print all of them. */
function announce(): void {
  const hosts = new Set<string>(["localhost"]);
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) hosts.add(entry.address);
    }
  }
  const urls = [...hosts].map((host) => `http://${host}:${env.API_PORT}`);
  console.log(`reels api on ${urls.join("  ")}`);
}

announce();

app.get("/health", (c) => c.json({ ok: true }));
app.route("/assets", assetRoutes);
app.route("/feeds", feedRoutes);
app.route("/builds", buildRoutes);
app.route("/media", media);
app.route("/session", sessionRoutes);

export default {
  hostname: env.API_HOST,
  port: env.API_PORT,
  fetch: app.fetch,
};

export { app };
