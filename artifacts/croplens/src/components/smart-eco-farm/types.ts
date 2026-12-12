export type CropGrowthStage = 'seedling' | 'vegetative' | 'flowering' | 'mature';

export type TimeOfDayPreset = 'morning' | 'noon' | 'golden';

export type CameraModeId =
  | 'overview'
  | 'solar'
  | 'irrigation'
  | 'crops'
  | 'pond'
  | 'greenhouse'
  | 'monitoring';

export type ZoneCategory =
  | 'crop'
  | 'water'
  | 'energy'
  | 'aquaculture'
  | 'livestock'
  | 'sensor'
  | 'infrastructure';

export interface SimulatorControlsState {
  solarPowerOn: boolean;
  solarTiltDeg: number; // 10..45 degrees
  waterPumpOn: boolean;
  irrigationOn: boolean;
  sprinklersOn: boolean;
  greenhouseVentOn: boolean;
  waterRecyclingOn: boolean;
  cropGrowthStage: CropGrowthStage;
  timeOfDay: TimeOfDayPreset;
  showSensorLinks: boolean;
}

export interface SimulatedTelemetry {
  solarGenerationW: number;
  energyConsumptionW: number;
  energyToIrrigationW: number;
  batteryChargePct: number;
  batteryFlowState: 'charging' | 'discharging' | 'standby';
  pumpStatus: 'RUNNING' | 'STANDBY' | 'INSUFFICIENT_POWER';
  irrigationStatus: 'ACTIVE' | 'IDLE';
  waterFlowLpm: number;
  reservoirLevelPct: number;
  recycledFlowLpm: number;
  ambientTempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  soilMoistureAvgPct: number;
  greenhouseTempC: number;
  pondDissolvedO2MgL: number;
}

export interface CameraPresetConfig {
  id: CameraModeId;
  label: string;
  shortLabel: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface InspectableZone {
  id: string;
  name: string;
  category: ZoneCategory;
  subtitle: string;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  summary: string;
  sustainabilityNote: string;
  cropMeta?: {
    variety: string;
    waterNeed: string;
    idealMoistureRange: string;
    baseSoilMoisture: number;
    baseTempOffsetC: number;
    irrigationMethod: string;
  };
  sensorMeta?: {
    sensorCode: string;
    parameter: string;
    unit: string;
    protocol: string;
  };
  highlights: string[];
}

export interface ExhibitionDemoStep {
  stepNumber: number;
  title: string;
  shortLabel: string;
  durationSec: number;
  cameraMode: CameraModeId;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  focusZoneId: string;
  narration: string;
  keyMetricLabel: string;
  controlsOverride: Partial<SimulatorControlsState>;
}
