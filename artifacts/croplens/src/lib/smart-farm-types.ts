export type IrrigationMethod = 'drip' | 'sprinkler' | 'surface' | 'manual' | 'rainfed';
export type FarmingMethod = 'conventional' | 'organic' | 'natural' | 'integrated' | 'protected';
export type FarmZoneType = 'crop' | 'greenhouse' | 'water_storage' | 'path' | 'orchard' | 'nursery';

export interface FarmLayoutZone {
  id: string;
  name: string;
  zoneType: FarmZoneType;
  cropName?: string;
  irrigationType?: IrrigationMethod;
  x: number; // normalized 0..100 on farm parcel
  y: number; // normalized 0..100
  width: number; // normalized 5..100
  height: number; // normalized 5..100
  areaAcres: number;
  color?: string;
}

export interface FarmProfile {
  id: string;
  userId: string;
  farmName: string;
  locationName: string;
  district: string;
  state: string;
  latitude?: number;
  longitude?: number;
  areaAcres: number;
  soilType: string;
  waterAvailability: string;
  irrigationType: IrrigationMethod;
  farmingMethod: FarmingMethod;
  preferredCrops: string[];
  availableResources: string;
  previousCrop: string;
  layoutZones: FarmLayoutZone[];
  createdAt: string;
  updatedAt: string;
}

export interface FarmCrop {
  id: string;
  userId: string;
  farmProfileId: string;
  cropName: string;
  scientificName?: string;
  variety?: string;
  category: string;
  areaAcres: number;
  sowingDate: string; // YYYY-MM-DD
  durationDays: number;
  season: string;
  status: 'planned' | 'active' | 'harvested';
  createdAt: string;
  updatedAt: string;
}

export interface CropCalendarEntry {
  id: string;
  userId: string;
  farmCropId: string;
  stageKey:
    | 'land_preparation'
    | 'seed_selection'
    | 'sowing'
    | 'germination'
    | 'vegetative'
    | 'flowering'
    | 'fruiting'
    | 'irrigation'
    | 'monitoring'
    | 'harvesting'
    | 'post_harvest'
    | 'custom';
  title: string;
  description: string;
  dueDate: string;
  dayOffset: number;
  completed: boolean;
  completedAt?: string;
  isCustom: boolean;
  reminderEnabled: boolean;
  createdAt: string;
}

export interface SoilReport {
  id: string;
  userId: string;
  farmProfileId: string;
  sampleDate: string;
  labName: string;
  ph?: number;
  ec?: number;
  organicCarbon?: number;
  nitrogen?: number;
  phosphorus?: number;
  potassium?: number;
  soilTexture: string;
  moisturePercent?: number;
  notes: string;
  createdAt: string;
}

export interface IrrigationRecord {
  id: string;
  userId: string;
  farmCropId: string;
  date: string;
  method: 'drip' | 'sprinkler' | 'surface' | 'manual';
  durationMinutes: number;
  estimatedLiters: number;
  soilMoistureReading?: number;
  notes: string;
  createdAt: string;
}

export type ResourceCategory =
  | 'seeds'
  | 'fertilizers'
  | 'organic_manure'
  | 'water'
  | 'equipment'
  | 'labour'
  | 'transport'
  | 'other';

export interface FarmResource {
  id: string;
  userId: string;
  name: string;
  category: ResourceCategory;
  quantity: number;
  unit: string;
  lowStockThreshold: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | 'seeds'
  | 'fertilizer'
  | 'irrigation'
  | 'labour'
  | 'equipment'
  | 'transportation'
  | 'other';

export interface FarmExpense {
  id: string;
  userId: string;
  farmCropId: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amountInr: number;
  createdAt: string;
}

export interface CropObservation {
  id: string;
  userId: string;
  farmCropId: string;
  date: string;
  cropName: string;
  growthStage: string;
  symptoms: string;
  affectedArea: string;
  severity: 'low' | 'moderate' | 'high';
  status: 'possible_symptom' | 'monitoring' | 'escalated_expert' | 'resolved';
  photoDataUrl?: string; // local preview only; never sent to Firestore 1MB doc
  aiPreliminaryNote?: string;
  createdAt: string;
}

export interface YieldEstimateRecord {
  id: string;
  userId: string;
  farmCropId: string;
  cropName: string;
  areaAcres: number;
  minQuintals: number;
  likelyQuintals: number;
  maxQuintals: number;
  confidence: 'low' | 'moderate' | 'high';
  expectedHarvestWindow: string;
  createdAt: string;
}

export type FarmAlertType =
  | 'irrigation'
  | 'activity'
  | 'harvest'
  | 'weather'
  | 'satellite'
  | 'soil_test'
  | 'inspection'
  | 'low_stock';

export interface FarmAlertItem {
  id: string;
  alertType: FarmAlertType;
  title: string;
  message: string;
  severity: 'info' | 'advisory' | 'attention';
  sourceLabel: string;
  dismissed?: boolean;
  actionTab?: SmartFarmTab;
}

export interface AlertPreferences {
  irrigation: boolean;
  activity: boolean;
  harvest: boolean;
  weather: boolean;
  satellite: boolean;
  soil_test: boolean;
  inspection: boolean;
  low_stock: boolean;
}

export interface FarmActivityLog {
  id: string;
  userId: string;
  farmCropId: string;
  date: string;
  category: string;
  title: string;
  notes: string;
  createdAt: string;
}

export interface SmartFarmPlanReport {
  generatedAt: string;
  sourceType: string;
  language: string;
  report: {
    summary: string;
    suitableCropOptions: Array<{
      cropName: string;
      scientificName?: string;
      season: string;
      suitabilityNote: string;
      durationDays: number;
    }>;
    suggestedSeason: string;
    soilPreparation: string[];
    waterRequirements: string;
    cropCalendarOutline: Array<{ phase: string; timing: string; action: string }>;
    expectedActivities: string[];
    resourceRequirements: string[];
    potentialRisks: string[];
    estimatedExpenses: {
      lowInr: number;
      highInr: number;
      breakdownNote: string;
    };
    harvestPlanning: string;
    disclaimer: string;
  };
}

export interface CropRecommendationItem {
  cropName: string;
  scientificName?: string;
  category: string;
  suitabilityLevel: string;
  whySuitable: string;
  growingConditions: string;
  durationDays: number;
  waterConsiderations: string;
  soilRequirements: string;
  importantRisks: string;
  marketConsiderations: string;
  marketReference?: {
    pricePerQuintal: number;
    trend?: string;
    source?: string;
  } | null;
}

export type SmartFarmTab =
  | 'overview'
  | 'planner'
  | 'crops'
  | 'irrigation'
  | 'soil'
  | 'calendar'
  | 'health'
  | 'satellite_weather'
  | 'resources'
  | 'yield'
  | 'profit'
  | 'alerts'
  | 'farm3d'
  | 'ai';
