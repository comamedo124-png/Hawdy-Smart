-- Optional mortality biomass measurements. Additive: existing mortality logs remain unchanged.
CREATE TABLE IF NOT EXISTS mortality_weight_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mortality_log_id UUID NOT NULL UNIQUE REFERENCES mortality_logs(id) ON DELETE RESTRICT,
  weighed_fish_count INTEGER NOT NULL CHECK (weighed_fish_count > 0),
  weighed_weight_kg NUMERIC(14,3) NOT NULL CHECK (weighed_weight_kg > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
