-- KRISHI RAKSHAK 2.0 — Neon PostgreSQL Marketplace & Market Intelligence Schema
-- Safe, idempotent migration (0001_krishi_marketplace_schema.sql)

CREATE TABLE IF NOT EXISTS crop_categories (
  id VARCHAR(64) PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS crops (
  id VARCHAR(128) PRIMARY KEY,
  slug VARCHAR(160) NOT NULL UNIQUE,
  common_name VARCHAR(160) NOT NULL,
  scientific_name VARCHAR(180),
  category_id VARCHAR(64) NOT NULL REFERENCES crop_categories(id) ON DELETE RESTRICT,
  default_unit VARCHAR(32) NOT NULL DEFAULT 'quintal',
  supported_units JSONB NOT NULL DEFAULT '["quintal","kg"]'::jsonb,
  packaging VARCHAR(180),
  image_url TEXT,
  is_karnataka_specialty BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  source VARCHAR(64) NOT NULL DEFAULT 'curated_indian_catalogue',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS crops_common_name_idx ON crops (common_name);
CREATE INDEX IF NOT EXISTS crops_category_idx ON crops (category_id);
CREATE INDEX IF NOT EXISTS crops_karnataka_idx ON crops (is_karnataka_specialty);

CREATE TABLE IF NOT EXISTS crop_varieties (
  id SERIAL PRIMARY KEY,
  crop_id VARCHAR(128) NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
  variety_name VARCHAR(140) NOT NULL,
  region_focus VARCHAR(120),
  season VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (crop_id, variety_name)
);

CREATE INDEX IF NOT EXISTS crop_varieties_crop_idx ON crop_varieties (crop_id);

CREATE TABLE IF NOT EXISTS crop_translations (
  id SERIAL PRIMARY KEY,
  crop_id VARCHAR(128) NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
  language_code VARCHAR(12) NOT NULL,
  localized_name VARCHAR(180) NOT NULL,
  synonyms JSONB DEFAULT '[]'::jsonb,
  UNIQUE (crop_id, language_code)
);

CREATE INDEX IF NOT EXISTS crop_translations_name_idx ON crop_translations (localized_name);

CREATE TABLE IF NOT EXISTS agricultural_markets (
  id VARCHAR(128) PRIMARY KEY,
  market_name VARCHAR(200) NOT NULL,
  market_type VARCHAR(64) NOT NULL DEFAULT 'APMC Wholesale',
  district VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  address TEXT,
  enam_integrated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS agri_markets_state_district_idx ON agricultural_markets (state, district);
CREATE INDEX IF NOT EXISTS agri_markets_coords_idx ON agricultural_markets (latitude, longitude);

CREATE TABLE IF NOT EXISTS market_data_sources (
  id VARCHAR(64) PRIMARY KEY,
  source_name VARCHAR(160) NOT NULL,
  source_type VARCHAR(40) NOT NULL,
  base_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ,
  last_sync_status VARCHAR(64)
);

CREATE TABLE IF NOT EXISTS market_prices (
  id SERIAL PRIMARY KEY,
  crop_id VARCHAR(128) NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
  market_id VARCHAR(128) NOT NULL REFERENCES agricultural_markets(id) ON DELETE CASCADE,
  source_id VARCHAR(64) REFERENCES market_data_sources(id) ON DELETE SET NULL,
  variety VARCHAR(120) NOT NULL DEFAULT 'Standard',
  price_date DATE NOT NULL,
  min_price_inr DOUBLE PRECISION NOT NULL,
  modal_price_inr DOUBLE PRECISION NOT NULL,
  max_price_inr DOUBLE PRECISION NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'INR/quintal',
  arrival_tonnes DOUBLE PRECISION,
  source_type VARCHAR(40) NOT NULL DEFAULT 'live_api',
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (crop_id, market_id, price_date, variety)
);

CREATE INDEX IF NOT EXISTS market_prices_crop_date_idx ON market_prices (crop_id, price_date DESC);
CREATE INDEX IF NOT EXISTS market_prices_market_date_idx ON market_prices (market_id, price_date DESC);

CREATE TABLE IF NOT EXISTS price_predictions (
  id SERIAL PRIMARY KEY,
  crop_id VARCHAR(128) NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
  market_id VARCHAR(128) REFERENCES agricultural_markets(id) ON DELETE SET NULL,
  horizon_days INTEGER NOT NULL,
  selected_model VARCHAR(100) NOT NULL,
  data_origin VARCHAR(48) NOT NULL,
  training_points INTEGER NOT NULL,
  holdout_mae DOUBLE PRECISION NOT NULL,
  holdout_mape_pct DOUBLE PRECISION NOT NULL,
  holdout_rmse DOUBLE PRECISION NOT NULL,
  forecast_payload JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS price_predictions_crop_market_idx ON price_predictions (crop_id, market_id, generated_at DESC);

CREATE TABLE IF NOT EXISTS seller_profiles (
  user_id VARCHAR(128) PRIMARY KEY,
  display_name VARCHAR(140) NOT NULL,
  business_name VARCHAR(180),
  role VARCHAR(32) NOT NULL DEFAULT 'farmer',
  district VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  approx_lat DOUBLE PRECISION,
  approx_lng DOUBLE PRECISION,
  verification_status VARCHAR(32) NOT NULL DEFAULT 'unverified',
  rating_avg DOUBLE PRECISION DEFAULT 0,
  review_count INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS seller_profiles_location_idx ON seller_profiles (state, district);
CREATE INDEX IF NOT EXISTS seller_profiles_coords_idx ON seller_profiles (approx_lat, approx_lng);

CREATE TABLE IF NOT EXISTS marketplace_products (
  id VARCHAR(128) PRIMARY KEY,
  seller_id VARCHAR(128) NOT NULL REFERENCES seller_profiles(user_id) ON DELETE CASCADE,
  crop_id VARCHAR(128) REFERENCES crops(id) ON DELETE SET NULL,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  variety VARCHAR(120),
  quality_grade VARCHAR(40) NOT NULL DEFAULT 'Grade A',
  quantity_available DOUBLE PRECISION NOT NULL,
  unit VARCHAR(32) NOT NULL,
  price_per_unit_inr DOUBLE PRECISION NOT NULL,
  district VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  approx_lat DOUBLE PRECISION,
  approx_lng DOUBLE PRECISION,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS mkt_products_crop_status_idx ON marketplace_products (crop_id, status);
CREATE INDEX IF NOT EXISTS mkt_products_coords_idx ON marketplace_products (approx_lat, approx_lng);
CREATE INDEX IF NOT EXISTS mkt_products_price_idx ON marketplace_products (price_per_unit_inr);
