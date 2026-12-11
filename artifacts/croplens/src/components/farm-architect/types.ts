export type FarmCategory =
  | 'agriculture'
  | 'aquaculture'
  | 'livestock'
  | 'renewable_energy'
  | 'infrastructure'
  | 'smart_farming';

export type FarmComponentType =
  // Agriculture (12)
  | 'rice_paddy'
  | 'wheat_field'
  | 'vegetable_farm'
  | 'coconut_grove'
  | 'banana_plantation'
  | 'mango_orchard'
  | 'sugarcane_plot'
  | 'orchard'
  | 'greenhouse'
  | 'vertical_farm'
  | 'hydroponics'
  | 'agroforestry'
  // Aquaculture (6)
  | 'fish_pond'
  | 'breeding_tanks'
  | 'water_reservoir'
  | 'filtration_system'
  | 'aerator'
  | 'aquatic_vegetation'
  // Livestock (5)
  | 'duck_shelter'
  | 'poultry_house'
  | 'dairy_shed'
  | 'goat_shelter'
  | 'grazing_area'
  // Renewable Energy (5)
  | 'solar_panels'
  | 'solar_pump'
  | 'battery_storage'
  | 'wind_turbine'
  | 'biogas_system'
  // Infrastructure (7)
  | 'farmhouse'
  | 'storage'
  | 'cold_storage'
  | 'composting'
  | 'irrigation_channel'
  | 'rainwater_harvesting'
  | 'farm_road'
  // Smart Farming (5)
  | 'iot_sensor'
  | 'soil_moisture_sensor'
  | 'weather_station'
  | 'automated_irrigation'
  | 'water_level_monitor';

export type TerrainType = 'flat' | 'terraced' | 'wetland_dyke' | 'gentle_slope';

export type LandUnit = 'acres' | 'hectares';

export type CameraPreset = 'perspective' | 'top' | 'isometric' | 'front';

export type SimulationLayer = 'water' | 'energy' | 'irrigation' | 'resourceCycle';

export interface SimulationState {
  water: boolean;
  energy: boolean;
  irrigation: boolean;
  resourceCycle: boolean;
}

export interface FarmObjectInstance {
  id: string;
  type: FarmComponentType;
  label: string;
  position: { x: number; z: number };
  dimensions: { width: number; depth: number };
  rotationDeg: number; // 0 - 360
  notes?: string;
}

export interface FarmDesign {
  id: string;
  farmName: string;
  description: string;
  terrain: TerrainType;
  landArea: number;
  landUnit: LandUnit;
  /** Physical plot footprint in meters */
  plotWidthM: number;
  plotDepthM: number;
  location?: string;
  templateId?: string;
  objects: FarmObjectInstance[];
  recommendations: string[];
  aiSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FarmComponentDefinition {
  type: FarmComponentType;
  name: string;
  category: FarmCategory;
  shortDesc: string;
  accentHex: string;
  defaultDimensions: { width: number; depth: number };
  minDimensions: { width: number; depth: number };
  maxDimensions: { width: number; depth: number };
  /** Estimated water usage in liters per m² per day (positive = demand, negative = storage/catchment indicator) */
  waterLitersPerSqmDay: number;
  /** Storage capacity in liters per m² (for reservoirs / rainwater / ponds) */
  waterStorageLitersPerSqm: number;
  /** Estimated energy demand in kWh per m² per day */
  energyDemandKwhPerSqmDay: number;
  /** Estimated renewable generation in kWh per m² per day */
  energyGenKwhPerSqmDay: number;
  /** Irrigation delivery capacity in L/hr per unit */
  irrigationCapacityLph: number;
  /** Agronomic advisor baseline metadata */
  purpose: string;
  operatingRequirements: string[];
  suitableSpecies: string[];
  environmentalConsiderations: string[];
  maintenanceTips: string[];
  keywords: string[];
}

export interface WorldFarmTemplate {
  id: string;
  name: string;
  origin: string;
  tagline: string;
  accentHex: string;
  landArea: number;
  landUnit: LandUnit;
  plotWidthM: number;
  plotDepthM: number;
  terrain: TerrainType;
  howItWorks: string;
  keySynergies: string[];
  environmentalSuitability: string;
  limitations: string[];
  defaultSimulations: SimulationState;
  objects: Omit<FarmObjectInstance, 'id'>[];
  recommendations: string[];
}

export interface FlowLink {
  id: string;
  layer: SimulationLayer;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  label: string;
}

export interface SimulationMetrics {
  plotAreaSqm: number;
  occupiedAreaSqm: number;
  landUtilizationPct: number;
  dailyWaterDemandLiters: number;
  waterStorageCapacityLiters: number;
  storageDaysBuffer: number;
  dailyEnergyDemandKwh: number;
  dailyRenewableGenKwh: number;
  energySelfSufficiencyPct: number;
  irrigationCapacityLph: number;
  irrigableAreaSqm: number;
  cropAreaSqm: number;
  irrigationCoveragePct: number;
  nutrientCycleLinks: number;
  assumptions: string[];
}

export interface AiFarmGenerateResponse {
  farmName: string;
  terrain: TerrainType;
  landArea: number;
  landUnit: LandUnit;
  location?: string;
  explanation: string;
  zones: Array<{
    type: string;
    label?: string;
    position: { x: number; z: number };
    dimensions: { width: number; depth: number };
    rotationDeg?: number;
    notes?: string;
  }>;
  recommendations: string[];
  sourceModel?: string;
}

export const CATEGORY_LABELS: Record<FarmCategory, string> = {
  agriculture: 'Agriculture',
  aquaculture: 'Aquaculture',
  livestock: 'Livestock',
  renewable_energy: 'Renewable Energy',
  infrastructure: 'Infrastructure',
  smart_farming: 'Smart Farming',
};

export function computePlotDimensionsFromArea(
  landArea: number,
  landUnit: LandUnit,
): { plotWidthM: number; plotDepthM: number } {
  const safeArea = Number.isFinite(landArea) ? Math.max(0.25, Math.min(25, landArea)) : 2;
  const sqm = landUnit === 'hectares' ? safeArea * 10000 : safeArea * 4046.86;
  // Use a practical visual scale (compressed gently for very large farms so 3D editing stays crisp)
  // 1 acre (~4047 sqm) maps cleanly to ~68m x 60m; clamp between 40m and 140m per side
  const side = Math.sqrt(sqm);
  const plotWidthM = Math.round(Math.max(44, Math.min(136, side * 1.08)));
  const plotDepthM = Math.round(Math.max(40, Math.min(124, side * 0.94)));
  return { plotWidthM, plotDepthM };
}

export function createInstanceId(prefix = 'obj'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
