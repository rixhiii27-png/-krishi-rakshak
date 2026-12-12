import {
  CropGrowthStage,
  FarmDemoStep,
  MainSectionId,
  SectionPresetConfig,
  SimplifiedStatusCards,
  SimulatorControlsState,
} from './types';

// Preserved for scene-builder.ts crop growth scaling compatibility
export const CROP_STAGE_META: Record<
  CropGrowthStage,
  {
    index: number;
    label: string;
    scaleFactor: number;
  }
> = {
  seedling: { index: 1, label: 'Seedling', scaleFactor: 0.42 },
  vegetative: { index: 2, label: 'Vegetative', scaleFactor: 0.78 },
  flowering: { index: 3, label: 'Flowering', scaleFactor: 0.96 },
  mature: { index: 4, label: 'Mature Crop', scaleFactor: 1.08 },
};

// Default balanced isometric framing of the entire 3D smart eco-farm
export const DEFAULT_OVERVIEW_CAMERA: {
  position: [number, number, number];
  target: [number, number, number];
} = {
  position: [44, 31, 46],
  target: [0, 1.2, 0.5],
};

// Auto-fits the entire farm cleanly on phones, tablets, laptops, and projectors
export function getResponsiveOverviewCamera(aspect: number): {
  position: [number, number, number];
  target: [number, number, number];
} {
  const safeAspect = Math.max(0.55, Math.min(2.2, aspect || 1.6));
  const scale = safeAspect < 1.0 ? 1.32 : safeAspect < 1.35 ? 1.12 : 1.0;
  return {
    position: [
      DEFAULT_OVERVIEW_CAMERA.position[0] * scale,
      DEFAULT_OVERVIEW_CAMERA.position[1] * scale,
      DEFAULT_OVERVIEW_CAMERA.position[2] * scale,
    ],
    target: [...DEFAULT_OVERVIEW_CAMERA.target],
  };
}

// Reusable 4 spatial sections (paired with Demo Mode as the 5th main button)
export const MAIN_SECTIONS: Record<MainSectionId, SectionPresetConfig> = {
  overview: {
    id: 'overview',
    label: 'Overview',
    title: 'Complete Smart Eco-Farm',
    description:
      'An integrated renewable-energy farm uniting solar power, automated water circulation, diverse crops, a greenhouse, and fish ponds.',
    cameraPosition: DEFAULT_OVERVIEW_CAMERA.position,
    cameraTarget: DEFAULT_OVERVIEW_CAMERA.target,
    highlightZoneId: null,
  },
  solar: {
    id: 'solar',
    label: 'Solar Power',
    title: 'Solar Power & Battery Storage',
    description:
      'Tilted solar panels generate clean electricity, charge the battery bank, and supply power to the water pump and monitoring hub.',
    cameraPosition: [-31, 13.5, -2.5],
    cameraTarget: [-17.5, 1.4, -15.8],
    highlightZoneId: 'solar_station',
  },
  water: {
    id: 'water',
    label: 'Water System',
    title: 'Water Reservoir & Irrigation Network',
    description:
      'Stored water is pumped from elevated and ground reservoirs through visible pipelines into drip lines, field sprinklers, and a recycling biofilter.',
    cameraPosition: [35, 13.5, 29],
    cameraTarget: [18.5, 1.6, 12.5],
    highlightZoneId: 'pump_station',
  },
  smart_farming: {
    id: 'smart_farming',
    label: 'Smart Farming',
    title: 'Crops, Greenhouse, Sensors & Pond',
    description:
      'Multi-crop fields, a ventilated greenhouse, wireless soil sensors, and fish ponds work together to grow food sustainably with less waste.',
    cameraPosition: [18, 17, 17],
    cameraTarget: [6.5, 1.2, -5.5],
    highlightZoneId: 'greenhouse',
  },
};

export const MAIN_SECTION_ORDER: MainSectionId[] = [
  'overview',
  'solar',
  'water',
  'smart_farming',
];

// Map any clicked 3D scene zone smoothly into one of the 4 simple presentation sections
export function mapSceneZoneToSection(zoneId: string): MainSectionId {
  if (zoneId === 'solar_station') return 'solar';
  if (
    zoneId === 'water_reservoir' ||
    zoneId === 'pump_station' ||
    zoneId === 'water_recycling' ||
    zoneId === 'water_level_sensor'
  ) {
    return 'water';
  }
  if (
    zoneId === 'rice_field' ||
    zoneId === 'maize_field' ||
    zoneId === 'wheat_field' ||
    zoneId === 'vegetable_garden' ||
    zoneId === 'fruit_orchard' ||
    zoneId === 'greenhouse' ||
    zoneId === 'fish_pond' ||
    zoneId === 'weather_station' ||
    zoneId === 'soil_sensor_node'
  ) {
    return 'smart_farming';
  }
  return 'overview';
}

// 7-Step Automatic Exhibition Demonstration (~105 seconds total = 1 min 45 sec)
export const SEVEN_STEP_DEMO_SEQUENCE: FarmDemoStep[] = [
  {
    stepNumber: 1,
    totalSteps: 7,
    heading: 'Farm Overview',
    description:
      'Welcome to the KRISHI RAKSHAK Smart Eco-Farm — a self-sustaining model combining clean solar energy, smart water circulation, crops, and aquaculture.',
    durationSec: 14,
    sectionId: 'overview',
    cameraPosition: [44, 31, 46],
    cameraTarget: [0, 1.2, 0.5],
    highlightZoneId: 'farmhouse_hub',
    solarOn: true,
    waterOn: true,
    sprinklersOn: true,
    cropStage: 'vegetative',
  },
  {
    stepNumber: 2,
    totalSteps: 7,
    heading: 'Solar Energy',
    description:
      'Solar panels capture sunlight to generate clean electricity, charging the battery bank to power the farm pump and control station.',
    durationSec: 15,
    sectionId: 'solar',
    cameraPosition: [-31, 13, -3.5],
    cameraTarget: [-17.5, 1.5, -15.8],
    highlightZoneId: 'solar_station',
    solarOn: true,
    waterOn: false,
    sprinklersOn: false,
    cropStage: 'vegetative',
  },
  {
    stepNumber: 3,
    totalSteps: 7,
    heading: 'Water Management',
    description:
      'The solar-powered pump draws stored water from the elevated and ground reservoirs and pushes it cleanly through the main distribution pipes.',
    durationSec: 15,
    sectionId: 'water',
    cameraPosition: [33, 11.5, 27.5],
    cameraTarget: [19.5, 1.6, 15.2],
    highlightZoneId: 'pump_station',
    solarOn: true,
    waterOn: true,
    sprinklersOn: false,
    cropStage: 'vegetative',
  },
  {
    stepNumber: 4,
    totalSteps: 7,
    heading: 'Smart Irrigation',
    description:
      'Precision drip pipes nourish vegetable roots while overhead sprinklers water maize and wheat rows evenly, minimizing evaporation loss.',
    durationSec: 16,
    sectionId: 'water',
    cameraPosition: [-12, 13.5, -2.5],
    cameraTarget: [1.5, 1.0, -14.5],
    highlightZoneId: 'maize_field',
    solarOn: true,
    waterOn: true,
    sprinklersOn: true,
    cropStage: 'flowering',
  },
  {
    stepNumber: 5,
    totalSteps: 7,
    heading: 'Smart Agriculture & Greenhouse',
    description:
      'Crops grow from seedlings to harvest alongside a ventilated greenhouse and smart field sensors that help monitor soil and climate conditions.',
    durationSec: 15,
    sectionId: 'smart_farming',
    cameraPosition: [22, 10.5, -4.5],
    cameraTarget: [12.5, 1.6, -15.5],
    highlightZoneId: 'greenhouse',
    solarOn: true,
    waterOn: true,
    sprinklersOn: true,
    cropStage: 'mature',
  },
  {
    stepNumber: 6,
    totalSteps: 7,
    heading: 'Integrated Fish Pond & Recycling',
    description:
      'Aquaculture fish ponds, ducks, and elevated coops form a circular ecosystem where biofiltered water is safely reused for farm irrigation.',
    durationSec: 16,
    sectionId: 'smart_farming',
    cameraPosition: [35, 13, 7.5],
    cameraTarget: [20.5, 1.2, 1.5],
    highlightZoneId: 'fish_pond',
    solarOn: true,
    waterOn: true,
    sprinklersOn: true,
    cropStage: 'mature',
  },
  {
    stepNumber: 7,
    totalSteps: 7,
    heading: 'Complete Sustainable Ecosystem',
    description:
      'Together, solar power, smart water management, diverse crops, and integrated aquaculture create a resilient, low-waste farm for the future.',
    durationSec: 14,
    sectionId: 'overview',
    cameraPosition: [44, 31, 46],
    cameraTarget: [0, 1.2, 0.5],
    highlightZoneId: null,
    solarOn: true,
    waterOn: true,
    sprinklersOn: true,
    cropStage: 'mature',
  },
];

// Reusable helper: translate simple Solar ON/OFF + Water ON/OFF into full 3D scene animation state
export function buildSceneControlsState(params: {
  solarOn: boolean;
  waterOn: boolean;
  sprinklersOn?: boolean;
  cropStage?: CropGrowthStage;
}): SimulatorControlsState {
  const { solarOn, waterOn, sprinklersOn = waterOn, cropStage = 'vegetative' } = params;
  return {
    solarPowerOn: solarOn,
    solarTiltDeg: 24,
    waterPumpOn: waterOn,
    irrigationOn: waterOn,
    sprinklersOn: waterOn && sprinklersOn,
    greenhouseVentOn: solarOn,
    waterRecyclingOn: waterOn,
    cropGrowthStage: cropStage,
    timeOfDay: 'noon',
    showSensorLinks: true,
  };
}

// Reusable helper: compute honest, clearly-labeled simulated status for the 4 dashboard cards
export function computeSimplifiedStatus(params: {
  solarOn: boolean;
  waterOn: boolean;
  sprinklersOn: boolean;
  batteryPct: number;
  demoRunning: boolean;
  demoPaused: boolean;
  demoStepNumber: number;
}): SimplifiedStatusCards {
  const { solarOn, waterOn, sprinklersOn, batteryPct, demoRunning, demoPaused, demoStepNumber } =
    params;

  const hasPower = solarOn || batteryPct > 10;
  const solarWatts = solarOn ? 2850 : 0;
  const waterActive = waterOn && hasPower;
  const irrigationActive = waterActive;
  const waterFlowLpm = !waterActive ? 0 : sprinklersOn ? 64 : 38;

  const solarLabel = solarOn ? `ON · ${solarWatts} W` : 'OFF · 0 W';
  const solarDetail = solarOn
    ? waterActive
      ? `Sim. battery ${Math.round(batteryPct)}% · Powering pump`
      : `Sim. battery ${Math.round(batteryPct)}% · Charging`
    : `Sim. battery ${Math.round(batteryPct)}% · Reserve only`;

  const waterLabel: 'ON' | 'OFF' = waterActive ? 'ON' : 'OFF';
  const waterDetail = waterActive
    ? `Pump active · ${waterFlowLpm} L/min (Sim.)`
    : waterOn && !hasPower
      ? 'Waiting for solar power (Sim.)'
      : 'Pump & pipes stopped (Sim.)';

  const irrigationLabel: 'ACTIVE' | 'INACTIVE' = irrigationActive ? 'ACTIVE' : 'INACTIVE';
  const irrigationDetail = irrigationActive
    ? sprinklersOn
      ? 'Drip lines & sprinklers running'
      : 'Drip & main channels flowing'
    : 'Water flow paused';

  const farmStatusLabel = demoRunning
    ? demoPaused
      ? `Demo Paused (${demoStepNumber}/7)`
      : `Auto Demo (${demoStepNumber}/7)`
    : 'Operational';
  const farmStatusDetail = demoRunning
    ? 'Guided exhibition tour active'
    : 'Interactive demonstration ready';

  return {
    solarLabel,
    solarDetail,
    solarActive: solarOn,
    waterLabel,
    waterDetail,
    waterActive,
    irrigationLabel,
    irrigationDetail,
    irrigationActive,
    farmStatusLabel,
    farmStatusDetail,
    batteryPct: Math.round(batteryPct),
    solarWatts,
    waterFlowLpm,
  };
}
