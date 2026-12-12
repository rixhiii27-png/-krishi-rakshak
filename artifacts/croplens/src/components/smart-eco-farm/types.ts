export type CropGrowthStage = 'seedling' | 'vegetative' | 'flowering' | 'mature';

export type TimeOfDayPreset = 'morning' | 'noon' | 'golden';

export type MainSectionId = 'overview' | 'solar' | 'water' | 'smart_farming';

export interface SimulatorControlsState {
  solarPowerOn: boolean;
  solarTiltDeg: number;
  waterPumpOn: boolean;
  irrigationOn: boolean;
  sprinklersOn: boolean;
  greenhouseVentOn: boolean;
  waterRecyclingOn: boolean;
  cropGrowthStage: CropGrowthStage;
  timeOfDay: TimeOfDayPreset;
  showSensorLinks: boolean;
}

export interface SectionPresetConfig {
  id: MainSectionId;
  label: string;
  title: string;
  description: string;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  highlightZoneId: string | null;
}

export interface FarmDemoStep {
  stepNumber: number;
  totalSteps: number;
  heading: string;
  description: string;
  durationSec: number;
  sectionId: MainSectionId;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  highlightZoneId: string | null;
  solarOn: boolean;
  waterOn: boolean;
  sprinklersOn: boolean;
  cropStage: CropGrowthStage;
}

export interface SimplifiedStatusCards {
  solarLabel: string;
  solarDetail: string;
  solarActive: boolean;
  waterLabel: 'ON' | 'OFF';
  waterDetail: string;
  waterActive: boolean;
  irrigationLabel: 'ACTIVE' | 'INACTIVE';
  irrigationDetail: string;
  irrigationActive: boolean;
  farmStatusLabel: string;
  farmStatusDetail: string;
  batteryPct: number;
  solarWatts: number;
  waterFlowLpm: number;
}
