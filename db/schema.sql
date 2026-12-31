CREATE TABLE IF NOT EXISTS savings_boxes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT '100_days' CHECK (mode IN ('100_days', '52_weeks')),
  goal INTEGER NOT NULL CHECK (goal >= 1378 AND goal <= 1000000),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  ticked_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  tick_dates JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_savings_boxes_user_status
  ON savings_boxes (user_id, status, updated_at DESC);
