import { defineConfig } from "@neon/config/v1";

// Seeded by `neon config init --from-branch` from production.
export default defineConfig({
  preview: {
    realtime: true,
  },
  auth: true,
  buckets: {
    uploads: { access: "private" },
  },
  functions: {
    api: {
      name: "savings api",
      source: "api/index.ts",
    },
  },
});
