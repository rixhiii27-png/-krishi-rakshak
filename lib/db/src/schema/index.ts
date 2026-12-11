import {
  pgTable,
  serial,
  text,
  varchar,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  date,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Crop Categories (12 Universal Indian Agricultural Categories)
export const cropCategories = pgTable(
  'crop_categories',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('crop_categories_slug_uidx').on(table.slug)],
);

// 2. Universal Crops Registry
export const crops = pgTable(
  'crops',
  {
    id: varchar('id', { length: 128 }).primaryKey(),
    slug: varchar('slug', { length: 160 }).notNull(),
    commonName: varchar('common_name', { length: 160 }).notNull(),
    scientificName: varchar('scientific_name', { length: 180 }),
    categoryId: varchar('category_id', { length: 64 })
      .notNull()
      .references(() => cropCategories.id, { onDelete: 'restrict' }),
    defaultUnit: varchar('default_unit', { length: 32 }).notNull().default('quintal'),
    supportedUnits: jsonb('supported_units').$type<string[]>().notNull().default(['quintal', 'kg']),
    packaging: varchar('packaging', { length: 180 }),
    imageUrl: text('image_url'),
    isKarnatakaSpecialty: boolean('is_karnataka_specialty').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    source: varchar('source', { length: 64 }).notNull().default('curated_indian_catalogue'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('crops_slug_uidx').on(table.slug),
    index('crops_common_name_idx').on(table.commonName),
    index('crops_category_idx').on(table.categoryId),
    index('crops_karnataka_idx').on(table.isKarnatakaSpecialty),
  ],
);

// 3. Crop Varieties
export const cropVarieties = pgTable(
  'crop_varieties',
  {
    id: serial('id').primaryKey(),
    cropId: varchar('crop_id', { length: 128 })
      .notNull()
      .references(() => crops.id, { onDelete: 'cascade' }),
    varietyName: varchar('variety_name', { length: 140 }).notNull(),
    regionFocus: varchar('region_focus', { length: 120 }),
    season: varchar('season', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('crop_varieties_crop_idx').on(table.cropId),
    uniqueIndex('crop_varieties_crop_name_uidx').on(table.cropId, table.varietyName),
  ],
);

// 4. Crop Multilingual Translations (23 Indian Languages incl. Kannada, Hindi, Marathi, Tamil, Telugu)
export const cropTranslations = pgTable(
  'crop_translations',
  {
    id: serial('id').primaryKey(),
    cropId: varchar('crop_id', { length: 128 })
      .notNull()
      .references(() => crops.id, { onDelete: 'cascade' }),
    languageCode: varchar('language_code', { length: 12 }).notNull(),
    localizedName: varchar('localized_name', { length: 180 }).notNull(),
    synonyms: jsonb('synonyms').$type<string[]>().default([]),
  },
  (table) => [
    uniqueIndex('crop_translations_crop_lang_uidx').on(table.cropId, table.languageCode),
    index('crop_translations_name_idx').on(table.localizedName),
  ],
);

// 5. Agricultural Markets (APMCs, e-NAM Terminals, Sub-Yards)
export const agriculturalMarkets = pgTable(
  'agricultural_markets',
  {
    id: varchar('id', { length: 128 }).primaryKey(),
    marketName: varchar('market_name', { length: 200 }).notNull(),
    marketType: varchar('market_type', { length: 64 }).notNull().default('APMC Wholesale'),
    district: varchar('district', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }).notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    address: text('address'),
    enamIntegrated: boolean('enam_integrated').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('agri_markets_state_district_idx').on(table.state, table.district),
    index('agri_markets_coords_idx').on(table.latitude, table.longitude),
  ],
);

// 6. Market Data Sources Registry (AGMARKNET, e-NAM, State APMC Boards)
export const marketDataSources = pgTable(
  'market_data_sources',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    sourceName: varchar('source_name', { length: 160 }).notNull(),
    sourceType: varchar('source_type', { length: 40 }).notNull(), // 'live_api' | 'enam' | 'state_apmc' | 'historical_reference'
    baseUrl: text('base_url'),
    isActive: boolean('is_active').notNull().default(true),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    lastSyncStatus: varchar('last_sync_status', { length: 64 }),
  },
);

// 7. Verified Historical & Live Market Prices (Normalized to INR per Quintal)
export const marketPrices = pgTable(
  'market_prices',
  {
    id: serial('id').primaryKey(),
    cropId: varchar('crop_id', { length: 128 })
      .notNull()
      .references(() => crops.id, { onDelete: 'cascade' }),
    marketId: varchar('market_id', { length: 128 })
      .notNull()
      .references(() => agriculturalMarkets.id, { onDelete: 'cascade' }),
    sourceId: varchar('source_id', { length: 64 }).references(() => marketDataSources.id, {
      onDelete: 'set null',
    }),
    variety: varchar('variety', { length: 120 }).notNull().default('Standard'),
    priceDate: date('price_date').notNull(),
    minPriceInr: doublePrecision('min_price_inr').notNull(),
    modalPriceInr: doublePrecision('modal_price_inr').notNull(),
    maxPriceInr: doublePrecision('max_price_inr').notNull(),
    unit: varchar('unit', { length: 40 }).notNull().default('INR/quintal'),
    arrivalTonnes: doublePrecision('arrival_tonnes'),
    sourceType: varchar('source_type', { length: 40 }).notNull().default('live_api'),
    ingestedAt: timestamp('ingested_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('market_prices_crop_market_date_var_uidx').on(
      table.cropId,
      table.marketId,
      table.priceDate,
      table.variety,
    ),
    index('market_prices_crop_date_idx').on(table.cropId, table.priceDate),
    index('market_prices_market_date_idx').on(table.marketId, table.priceDate),
  ],
);

// 8. Statistical Price Predictions Audit Trail (Holdout-validated forecasts)
export const pricePredictions = pgTable(
  'price_predictions',
  {
    id: serial('id').primaryKey(),
    cropId: varchar('crop_id', { length: 128 })
      .notNull()
      .references(() => crops.id, { onDelete: 'cascade' }),
    marketId: varchar('market_id', { length: 128 }).references(() => agriculturalMarkets.id, {
      onDelete: 'set null',
    }),
    horizonDays: integer('horizon_days').notNull(), // 7 | 15 | 30
    selectedModel: varchar('selected_model', { length: 100 }).notNull(),
    dataOrigin: varchar('data_origin', { length: 48 }).notNull(),
    trainingPoints: integer('training_points').notNull(),
    holdoutMae: doublePrecision('holdout_mae').notNull(),
    holdoutMapePct: doublePrecision('holdout_mape_pct').notNull(),
    holdoutRmse: doublePrecision('holdout_rmse').notNull(),
    forecastPayload: jsonb('forecast_payload').notNull(),
    generatedAt: timestamp('generated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('price_predictions_crop_market_idx').on(table.cropId, table.marketId, table.generatedAt)],
);

// 9. Seller Profiles Mirror (Synced/Queryable alongside Firebase Auth UIDs)
export const sellerProfiles = pgTable(
  'seller_profiles',
  {
    userId: varchar('user_id', { length: 128 }).primaryKey(),
    displayName: varchar('display_name', { length: 140 }).notNull(),
    businessName: varchar('business_name', { length: 180 }),
    role: varchar('role', { length: 32 }).notNull().default('farmer'),
    district: varchar('district', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }).notNull(),
    approxLat: doublePrecision('approx_lat'),
    approxLng: doublePrecision('approx_lng'),
    verificationStatus: varchar('verification_status', { length: 32 }).notNull().default('unverified'),
    ratingAvg: doublePrecision('rating_avg').default(0),
    reviewCount: integer('review_count').default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('seller_profiles_location_idx').on(table.state, table.district),
    index('seller_profiles_coords_idx').on(table.approxLat, table.approxLng),
  ],
);

// 10. Marketplace Products Relational Index (Optional Geo & Analytics Mirror of Firestore Listings)
export const marketplaceProducts = pgTable(
  'marketplace_products',
  {
    id: varchar('id', { length: 128 }).primaryKey(),
    sellerId: varchar('seller_id', { length: 128 })
      .notNull()
      .references(() => sellerProfiles.userId, { onDelete: 'cascade' }),
    cropId: varchar('crop_id', { length: 128 }).references(() => crops.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 180 }).notNull(),
    category: varchar('category', { length: 80 }).notNull(),
    variety: varchar('variety', { length: 120 }),
    qualityGrade: varchar('quality_grade', { length: 40 }).notNull().default('Grade A'),
    quantityAvailable: doublePrecision('quantity_available').notNull(),
    unit: varchar('unit', { length: 32 }).notNull(),
    pricePerUnitInr: doublePrecision('price_per_unit_inr').notNull(),
    district: varchar('district', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }).notNull(),
    approxLat: doublePrecision('approx_lat'),
    approxLng: doublePrecision('approx_lng'),
    status: varchar('status', { length: 32 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('mkt_products_crop_status_idx').on(table.cropId, table.status),
    index('mkt_products_coords_idx').on(table.approxLat, table.approxLng),
    index('mkt_products_price_idx').on(table.pricePerUnitInr),
  ],
);