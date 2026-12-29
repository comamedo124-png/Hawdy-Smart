-- Identity, farm access control and immutable audit foundation
CREATE TABLE IF NOT EXISTS app_users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), full_name TEXT NOT NULL, email TEXT NOT NULL,
 password_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','invited')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_app_users_email_lower ON app_users(lower(email));
CREATE TABLE IF NOT EXISTS farm_memberships (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
 user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
 role TEXT NOT NULL CHECK(role IN ('owner','admin','manager','aquaculture_specialist','accountant','worker','viewer')),
 permissions JSONB NOT NULL DEFAULT '{}'::jsonb, invited_by UUID REFERENCES app_users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(farm_id,user_id)
);
CREATE TABLE IF NOT EXISTS app_sessions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL,
 last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_events (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, farm_id UUID REFERENCES farms(id) ON DELETE RESTRICT,
 actor_user_id UUID REFERENCES app_users(id) ON DELETE SET NULL, entity_type TEXT NOT NULL, entity_id TEXT,
 action TEXT NOT NULL CHECK(action IN ('create','update','archive','restore','login','logout','permission_change')),
 before_data JSONB, after_data JSONB, ip_address INET, user_agent TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS archived_records (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
 entity_type TEXT NOT NULL, entity_id UUID NOT NULL, reason TEXT,
 archived_by UUID REFERENCES app_users(id) ON DELETE SET NULL, archived_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 restored_at TIMESTAMPTZ, restored_by UUID REFERENCES app_users(id) ON DELETE SET NULL, UNIQUE(entity_type,entity_id)
);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON farm_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_farm_role ON farm_memberships(farm_id,role);
CREATE INDEX IF NOT EXISTS idx_sessions_user_expiry ON app_sessions(user_id,expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_farm_created ON audit_events(farm_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type,entity_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_archived_farm ON archived_records(farm_id,archived_at DESC);
