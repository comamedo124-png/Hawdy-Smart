-- Safe additive migration: extend manual water measurements without changing existing records.
ALTER TABLE water_measurements
  ADD COLUMN IF NOT EXISTS ec_ms_cm NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS turbidity_ntu NUMERIC(12,2);
