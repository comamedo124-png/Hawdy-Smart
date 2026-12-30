-- Harvest records are additive; existing tables and rows are not modified.
CREATE TABLE IF NOT EXISTS harvest_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES production_cycles(id) ON DELETE RESTRICT,
  harvested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  harvested_fish_count INTEGER NOT NULL CHECK (harvested_fish_count > 0),
  harvested_weight_kg NUMERIC(14,3) NOT NULL CHECK (harvested_weight_kg > 0),
  rejected_fish_count INTEGER NOT NULL DEFAULT 0 CHECK (rejected_fish_count >= 0),
  rejected_weight_kg NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (rejected_weight_kg >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT harvest_rejected_fish_within_total
    CHECK (rejected_fish_count <= harvested_fish_count),
  CONSTRAINT harvest_rejected_weight_within_total
    CHECK (rejected_weight_kg <= harvested_weight_kg)
);

CREATE INDEX IF NOT EXISTS idx_harvest_records_cycle_time
  ON harvest_records(cycle_id, harvested_at DESC);
