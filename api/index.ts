import { attachDatabasePool } from "@neon/functions";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { Pool } from "pg";
import {
  ChallengeMode,
  MAX_GOAL,
  getMinGoalForMode,
  normalizeTickDates,
  normalizeTickedDays,
} from "../src/utils/savingsMath";

type BoxStatus = "active" | "completed" | "archived";

interface BoxRow {
  id: string;
  user_id: string;
  name: string;
  mode: ChallengeMode;
  goal: number;
  status: BoxStatus;
  ticked_days: number[];
  tick_dates: Record<string, string>;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
attachDatabasePool(pool);

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
function getJwks() {
  if (!cachedJwks) {
    const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
    if (!jwksUrl) throw new Error("NEON_AUTH_JWKS_URL is not configured");
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
  }
  return cachedJwks;
}

function getIssuer(): string {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) throw new Error("NEON_AUTH_BASE_URL is not configured");
  return new URL(baseUrl).origin;
}

function toClientBox(row: BoxRow) {
  const mode: ChallengeMode = row.mode === "52_weeks" ? "52_weeks" : "100_days";
  const tickedDays = normalizeTickedDays(row.ticked_days, mode);
  const tickDates = normalizeTickDates(row.tick_dates, tickedDays);
  const status: BoxStatus =
    row.status === "completed" || row.status === "archived" ? row.status : "active";

  return {
    id: row.id,
    name: row.name,
    mode,
    goal: row.goal,
    status,
    tickedDays,
    tickDates,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function sanitizeBoxInput(body: Record<string, unknown>) {
  const mode: ChallengeMode = body.mode === "52_weeks" ? "52_weeks" : "100_days";
  const minGoal = getMinGoalForMode(mode);
  const rawName = typeof body.name === "string" ? body.name.trim() : "";
  const name = rawName ? rawName.slice(0, 40) : "Main Savings Box";

  const rawGoal = Number(body.goal);
  if (!Number.isInteger(rawGoal) || rawGoal < minGoal || rawGoal > MAX_GOAL) {
    return {
      ok: false as const,
      error: `Goal must be an integer between ${minGoal} and ${MAX_GOAL}.`,
    };
  }

  const status: BoxStatus =
    body.status === "completed" || body.status === "archived" ? body.status : "active";
  const tickedDays = normalizeTickedDays(body.tickedDays, mode);
  const tickDates = normalizeTickDates(body.tickDates, tickedDays);
  const completedAt =
    typeof body.completedAt === "string" && body.completedAt
      ? body.completedAt
      : status === "completed"
        ? new Date().toISOString()
        : null;

  return {
    ok: true as const,
    data: { name, mode, goal: rawGoal, status, tickedDays, tickDates, completedAt },
  };
}

type Variables = {
  userId: string;
};

const app = new Hono<{ Variables: Variables }>();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
  }),
);

app.get("/health", (c) => c.json({ ok: true }));

app.use("/boxes/*", async (c, next) => {
  const authHeader = c.req.header("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const issuer = getIssuer();
    const { payload } = await jwtVerify(token, getJwks(), {
      issuer,
      audience: issuer,
    });
    if (!payload.sub) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    c.set("userId", payload.sub);
    await next();
  } catch {
    return c.json({ error: "Unauthorized" }, 401);
  }
});

app.use("/boxes", async (c, next) => {
  const authHeader = c.req.header("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const issuer = getIssuer();
    const { payload } = await jwtVerify(token, getJwks(), {
      issuer,
      audience: issuer,
    });
    if (!payload.sub) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    c.set("userId", payload.sub);
    await next();
  } catch {
    return c.json({ error: "Unauthorized" }, 401);
  }
});

app.get("/boxes", async (c) => {
  const userId = c.get("userId");
  const { rows } = await pool.query<BoxRow>(
    `SELECT id, user_id, name, mode, goal, status, ticked_days, tick_dates, completed_at, created_at, updated_at
     FROM savings_boxes
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [userId],
  );
  return c.json({ boxes: rows.map(toClientBox) });
});

app.post("/boxes", async (c) => {
  const userId = c.get("userId");
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = sanitizeBoxInput(body);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  const rawId = typeof body.id === "string" && body.id.trim() ? body.id.trim() : "";
  const id = rawId
    ? `${userId.slice(0, 12)}-${rawId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)}`
    : `box-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const { name, mode, goal, status, tickedDays, tickDates, completedAt } = parsed.data;

  const { rows } = await pool.query<BoxRow>(
    `INSERT INTO savings_boxes (id, user_id, name, mode, goal, status, ticked_days, tick_dates, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       mode = EXCLUDED.mode,
       goal = EXCLUDED.goal,
       status = EXCLUDED.status,
       ticked_days = EXCLUDED.ticked_days,
       tick_dates = EXCLUDED.tick_dates,
       completed_at = EXCLUDED.completed_at,
       updated_at = NOW()
     WHERE savings_boxes.user_id = $2
     RETURNING id, user_id, name, mode, goal, status, ticked_days, tick_dates, completed_at, created_at, updated_at`,
    [
      id,
      userId,
      name,
      mode,
      goal,
      status,
      JSON.stringify(tickedDays),
      JSON.stringify(tickDates),
      completedAt,
    ],
  );

  if (rows.length === 0) {
    return c.json({ error: "Forbidden" }, 403);
  }
  return c.json({ box: toClientBox(rows[0]) }, 201);
});

app.patch("/boxes/:id", async (c) => {
  const userId = c.get("userId");
  const boxId = c.req.param("id");
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = sanitizeBoxInput(body);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  const { name, mode, goal, status, tickedDays, tickDates, completedAt } = parsed.data;
  const { rows } = await pool.query<BoxRow>(
    `UPDATE savings_boxes
     SET name = $3,
         mode = $4,
         goal = $5,
         status = $6,
         ticked_days = $7::jsonb,
         tick_dates = $8::jsonb,
         completed_at = $9,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, name, mode, goal, status, ticked_days, tick_dates, completed_at, created_at, updated_at`,
    [
      boxId,
      userId,
      name,
      mode,
      goal,
      status,
      JSON.stringify(tickedDays),
      JSON.stringify(tickDates),
      completedAt,
    ],
  );

  if (rows.length === 0) {
    return c.json({ error: "Not found" }, 404);
  }
  return c.json({ box: toClientBox(rows[0]) });
});

app.delete("/boxes/:id", async (c) => {
  const userId = c.get("userId");
  const boxId = c.req.param("id");
  const { rowCount } = await pool.query(
    `DELETE FROM savings_boxes WHERE id = $1 AND user_id = $2`,
    [boxId, userId],
  );
  if (!rowCount) {
    return c.json({ error: "Not found" }, 404);
  }
  return c.json({ deleted: true });
});

app.post("/boxes/import", async (c) => {
  const userId = c.get("userId");
  const body = await c.req.json<{ boxes?: Record<string, unknown>[] }>().catch(() => null);
  if (!body || !Array.isArray(body.boxes) || body.boxes.length === 0) {
    return c.json({ error: "Provide at least one savings box." }, 400);
  }
  if (body.boxes.length > 50) {
    return c.json({ error: "Maximum 50 boxes per import." }, 400);
  }

  const sanitizedList = [];
  for (const rawBox of body.boxes) {
    if (!rawBox || typeof rawBox !== "object") continue;
    const check = sanitizeBoxInput(rawBox);
    if (!check.ok) {
      return c.json({ error: check.error }, 400);
    }
    const rawId =
      typeof rawBox.id === "string" && rawBox.id.trim()
        ? rawBox.id.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
        : `box-${Math.random().toString(36).slice(2, 8)}`;
    sanitizedList.push({
      id: `${userId.slice(0, 12)}-${rawId}-${sanitizedList.length}`,
      ...check.data,
    });
  }

  if (sanitizedList.length === 0) {
    return c.json({ error: "No valid boxes found." }, 400);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM savings_boxes WHERE user_id = $1`, [userId]);
    const inserted: BoxRow[] = [];
    for (const item of sanitizedList) {
      const { rows } = await client.query<BoxRow>(
        `INSERT INTO savings_boxes (id, user_id, name, mode, goal, status, ticked_days, tick_dates, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9)
         RETURNING id, user_id, name, mode, goal, status, ticked_days, tick_dates, completed_at, created_at, updated_at`,
        [
          item.id,
          userId,
          item.name,
          item.mode,
          item.goal,
          item.status,
          JSON.stringify(item.tickedDays),
          JSON.stringify(item.tickDates),
          item.completedAt,
        ],
      );
      inserted.push(rows[0]);
    }
    await client.query("COMMIT");
    return c.json({ boxes: inserted.map(toClientBox) });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

export default app;
