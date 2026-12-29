CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS farms (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, location TEXT,
 area_feddan NUMERIC(10,2) CHECK (area_feddan IS NULL OR area_feddan >= 0), notes TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ponds (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
 name TEXT NOT NULL, pond_type TEXT NOT NULL DEFAULT 'ترابي', area_m2 NUMERIC(12,2) CHECK (area_m2 IS NULL OR area_m2 > 0),
 water_depth_m NUMERIC(6,2) CHECK (water_depth_m IS NULL OR water_depth_m > 0), species TEXT,
 status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','preparing','harvested','inactive')),
 notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(farm_id,name)
);
CREATE TABLE IF NOT EXISTS production_cycles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), pond_id UUID NOT NULL REFERENCES ponds(id) ON DELETE RESTRICT,
 name TEXT NOT NULL, species TEXT NOT NULL, stocking_date DATE NOT NULL, expected_harvest_date DATE,
 initial_fish_count INTEGER NOT NULL CHECK(initial_fish_count >= 0),
 initial_avg_weight_g NUMERIC(10,2) CHECK(initial_avg_weight_g IS NULL OR initial_avg_weight_g >= 0),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','cancelled')), notes TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(expected_harvest_date IS NULL OR expected_harvest_date >= stocking_date)
);
CREATE TABLE IF NOT EXISTS feed_logs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), cycle_id UUID NOT NULL REFERENCES production_cycles(id) ON DELETE RESTRICT,
 fed_at TIMESTAMPTZ NOT NULL DEFAULT now(), feed_name TEXT NOT NULL, feed_percentage NUMERIC(5,2),
 quantity_kg NUMERIC(12,3) NOT NULL CHECK(quantity_kg > 0), unit_cost_egp NUMERIC(12,2) CHECK(unit_cost_egp IS NULL OR unit_cost_egp >= 0),
 notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS water_measurements (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), pond_id UUID NOT NULL REFERENCES ponds(id) ON DELETE RESTRICT,
 measured_at TIMESTAMPTZ NOT NULL DEFAULT now(), temperature_c NUMERIC(5,2), dissolved_oxygen_mg_l NUMERIC(6,2),
 ph NUMERIC(4,2), ammonia_mg_l NUMERIC(8,4), nitrite_mg_l NUMERIC(8,4), salinity_ppt NUMERIC(7,3),
 measured_by TEXT, notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mortality_logs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), cycle_id UUID NOT NULL REFERENCES production_cycles(id) ON DELETE RESTRICT,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(), fish_count INTEGER NOT NULL CHECK(fish_count > 0),
 suspected_cause TEXT, notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS inventory_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
 name TEXT NOT NULL, category TEXT NOT NULL CHECK(category IN ('feed','fingerlings','medicine','disinfectant','fuel','spare_parts','other')),
 unit TEXT NOT NULL DEFAULT 'كجم', quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK(quantity >= 0),
 reorder_level NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK(reorder_level >= 0),
 average_unit_cost_egp NUMERIC(12,2) CHECK(average_unit_cost_egp IS NULL OR average_unit_cost_egp >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(farm_id,name)
);
CREATE TABLE IF NOT EXISTS stock_movements (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
 movement_type TEXT NOT NULL CHECK(movement_type IN ('in','out','adjustment')), quantity NUMERIC(14,3) NOT NULL CHECK(quantity > 0),
 unit_cost_egp NUMERIC(12,2) CHECK(unit_cost_egp IS NULL OR unit_cost_egp >= 0), reference TEXT,
 moved_at TIMESTAMPTZ NOT NULL DEFAULT now(), notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS expenses (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
 pond_id UUID REFERENCES ponds(id) ON DELETE SET NULL, cycle_id UUID REFERENCES production_cycles(id) ON DELETE SET NULL,
 category TEXT NOT NULL, description TEXT NOT NULL, amount_egp NUMERIC(14,2) NOT NULL CHECK(amount_egp > 0),
 expense_date DATE NOT NULL DEFAULT CURRENT_DATE, payment_method TEXT, notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sales (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
 cycle_id UUID REFERENCES production_cycles(id) ON DELETE SET NULL, sale_date DATE NOT NULL DEFAULT CURRENT_DATE,
 buyer_name TEXT, quantity_kg NUMERIC(14,3) NOT NULL CHECK(quantity_kg > 0),
 unit_price_egp NUMERIC(12,2) NOT NULL CHECK(unit_price_egp >= 0),
 total_amount_egp NUMERIC(14,2) GENERATED ALWAYS AS(quantity_kg * unit_price_egp) STORED,
 notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS farm_alerts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
 pond_id UUID REFERENCES ponds(id) ON DELETE CASCADE, alert_type TEXT NOT NULL,
 severity TEXT NOT NULL DEFAULT 'info' CHECK(severity IN ('info','warning','critical')),
 title TEXT NOT NULL, message TEXT NOT NULL, is_read BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_ponds_farm_id ON ponds(farm_id);
CREATE INDEX IF NOT EXISTS idx_cycles_pond_status ON production_cycles(pond_id,status);
CREATE INDEX IF NOT EXISTS idx_feed_logs_cycle_time ON feed_logs(cycle_id,fed_at DESC);
CREATE INDEX IF NOT EXISTS idx_water_measurements_pond_time ON water_measurements(pond_id,measured_at DESC);
CREATE INDEX IF NOT EXISTS idx_mortality_cycle_time ON mortality_logs(cycle_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_farm_category ON inventory_items(farm_id,category);
CREATE INDEX IF NOT EXISTS idx_stock_movements_item_time ON stock_movements(item_id,moved_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_farm_date ON expenses(farm_id,expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_farm_date ON sales(farm_id,sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_farm_read_time ON farm_alerts(farm_id,is_read,created_at DESC);
