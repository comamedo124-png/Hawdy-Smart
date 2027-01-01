-- Additive migration: representative fish weight samples.
-- Existing farm, pond, cycle and operational records are left untouched.
CREATE TABLE IF NOT EXISTS growth_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES production_cycles(id) ON DELETE RESTRICT,
  sampled_at timestamptz NOT NULL DEFAULT now(),
  sampled_fish_count integer NOT NULL CHECK (sampled_fish_count > 0),
  average_weight_g numeric(12,3) NOT NULL CHECK (average_weight_g > 0),
  min_weight_g numeric(12,3),
  max_weight_g numeric(12,3),
  notes varchar(1500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT growth_samples_weight_range_check
    CHECK (min_weight_g IS NULL OR min_weight_g > 0),
  CONSTRAINT growth_samples_max_weight_check
    CHECK (max_weight_g IS NULL OR max_weight_g > 0),
  CONSTRAINT growth_samples_weight_order_check
    CHECK (min_weight_g IS NULL OR max_weight_g IS NULL OR min_weight_g <= max_weight_g)
);
CREATE INDEX IF NOT EXISTS growth_samples_cycle_sampled_at_idx
  ON growth_samples (cycle_id, sampled_at DESC);
