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

app.use("*", cors({ origin: env.EXPO_PUBLIC_API_URL ?? "*" }));

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json(errorBody(error.code, error.message), error.status as 400);
  }
  console.error(error);
  return c.json(errorBody("internal", "Internal error"), 500);
});

app.notFound((c) => c.json(errorBody("not_found", "Unknown route"), 404));

app.get("/health", (c) => c.json({ ok: true }));
app.route("/assets", assetRoutes);
app.route("/feeds", feedRoutes);
app.route("/builds", buildRoutes);
app.route("/media", media);
app.route("/session", sessionRoutes);

export default {
  port: env.API_PORT,
  fetch: app.fetch,
};

export { app };
