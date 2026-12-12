import {
  CameraPresetConfig,
  CropGrowthStage,
  ExhibitionDemoStep,
  InspectableZone,
  SimulatedTelemetry,
  SimulatorControlsState,
} from './types';

export const DEFAULT_SIMULATOR_CONTROLS: SimulatorControlsState = {
  solarPowerOn: true,
  solarTiltDeg: 24,
  waterPumpOn: true,
  irrigationOn: true,
  sprinklersOn: true,
  greenhouseVentOn: true,
  waterRecyclingOn: true,
  cropGrowthStage: 'vegetative',
  timeOfDay: 'noon',
  showSensorLinks: true,
};

export const CROP_STAGE_META: Record<
  CropGrowthStage,
  {
    index: number;
    label: string;
    daysLabel: string;
    scaleFactor: number;
    description: string;
  }
> = {
  seedling: {
    index: 1,
    label: 'Seedling',
    daysLabel: 'Day 12 · Emergence',
    scaleFactor: 0.36,
    description: 'Young shoots emerging across beds with gentle root-zone drip hydration.',
  },
  vegetative: {
    index: 2,
    label: 'Vegetative',
    daysLabel: 'Day 42 · Active Canopy',
    scaleFactor: 0.72,
    description: 'Rapid leaf and stalk development supported by steady solar-pumped irrigation.',
  },
  flowering: {
    index: 3,
    label: 'Flowering',
    daysLabel: 'Day 68 · Pollination & Tasseling',
    scaleFactor: 0.94,
    description: 'Peak water sensitivity stage with blossoms, maize tassels, and panicles forming.',
  },
  mature: {
    index: 4,
    label: 'Mature Crop',
    daysLabel: 'Day 105 · Ready for Harvest',
    scaleFactor: 1.08,
    description: 'Golden wheat ears, ripe orchard fruit, and full vegetable heads ready for harvest.',
  },
};

export const CAMERA_MODES: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '1. Complete Farm Overview',
    shortLabel: 'Overview',
    description: 'Master isometric view of the integrated smart eco-farm estate.',
    position: [42, 30, 44],
    target: [0, 1.5, 0],
  },
  {
    id: 'solar',
    label: '2. Solar Power Station',
    shortLabel: 'Solar Power',
    description: '24-panel photovoltaic array, inverter shed, battery storage bank, and DC power lines.',
    position: [-29, 12.5, -3.5],
    target: [-17.5, 1.6, -15.5],
  },
  {
    id: 'irrigation',
    label: '3. Irrigation Network',
    shortLabel: 'Irrigation',
    description: 'Elevated blue tanks, black HDPE reservoir, pump house, PVC manifolds, drip lines, and sprinklers.',
    position: [35, 12.5, 29],
    target: [19, 1.8, 12],
  },
  {
    id: 'crops',
    label: '4. Crop Cultivation',
    shortLabel: 'Crops',
    description: 'Multi-plot rice, maize, wheat, vegetable beds, and orchard rows across 4 growth stages.',
    position: [-14, 15, -2.5],
    target: [1, 1.0, -15],
  },
  {
    id: 'pond',
    label: '5. Fish Pond & Aquaculture',
    shortLabel: 'Fish Pond',
    description: 'Stepped fish ponds with swimming carp, ducks, elevated poultry coops, reed biofilters, and aerators.',
    position: [36, 13.5, 8],
    target: [19, 1.2, 1.5],
  },
  {
    id: 'greenhouse',
    label: '6. Smart Greenhouse',
    shortLabel: 'Greenhouse',
    description: 'Ventilated polyhouse greenhouse and shaded seedling nursery with climate control fans.',
    position: [22, 10, -4.5],
    target: [13, 1.8, -14.5],
  },
  {
    id: 'monitoring',
    label: '7. Smart Monitoring Station',
    shortLabel: 'Monitoring',
    description: 'Central timber farmhouse hub, radial terraced garden, weather mast, and smart irrigation controller.',
    position: [13.5, 11.5, 14.5],
    target: [-1.5, 2.2, 0],
  },
];

export const INSPECTABLE_ZONES: Record<string, InspectableZone> = {
  farmhouse_hub: {
    id: 'farmhouse_hub',
    name: 'Central Eco-Farmhouse & Radial Garden',
    category: 'infrastructure',
    subtitle: 'Farm Command Center & Permaculture Ring',
    cameraPosition: [12, 10.5, 13.5],
    cameraTarget: [-1.5, 2.2, 0],
    summary:
      'Two-story stone-and-timber farmhouse surrounded by a concentric radial kitchen garden and permeable stone pathways connecting all farm sectors.',
    sustainabilityNote:
      'Central placement minimizes daily travel distance across crop fields, ponds, livestock pens, and utility stations.',
    highlights: [
      'Concentric radial vegetable & culinary herb terraces',
      'Direct telemetry uplink from all field sensors',
      'Shaded rainwater-draining stone courtyard',
    ],
  },
  solar_station: {
    id: 'solar_station',
    name: 'Solar Photovoltaic Power Station',
    category: 'energy',
    subtitle: '24-Panel Tilted Array · Inverter & LiFePO4 Bank',
    cameraPosition: [-28, 11.5, -5],
    cameraTarget: [-17.5, 1.5, -15.5],
    summary:
      'Ground-mounted monocrystalline photovoltaic arrays feed an inverter shed and three weatherproof battery storage units that power the farm microgrid.',
    sustainabilityNote:
      'Offsetting diesel water pumping with clean DC solar power eliminates field fuel emissions and lowers irrigation costs.',
    highlights: [
      'Adjustable south-facing tilt angle (10°–45°)',
      'Dedicated power lines feeding pump house & controller',
      'Battery bank buffers cloudy intervals and dusk irrigation',
    ],
  },
  water_reservoir: {
    id: 'water_reservoir',
    name: 'Elevated Water Tanks & HDPE Reservoir',
    category: 'water',
    subtitle: 'Triple Elevated Tanks + Black Ground Storage Tank',
    cameraPosition: [33, 10.5, 27],
    cameraTarget: [22.5, 2.4, 17],
    summary:
      'Three elevated blue storage tanks provide gravity pressure head while the ribbed black HDPE ground cistern stores filtered pond-biofilter and harvested rainwater.',
    sustainabilityNote:
      'Dual-tier storage allows low-pressure drip lines to operate passively even when the main pump is on standby.',
    highlights: [
      'Visible live water-level sight gauges on tank fronts',
      'Connected directly to timber pump station manifold',
      'Receives filtered return water from recycling biofilter',
    ],
  },
  pump_station: {
    id: 'pump_station',
    name: 'Solar Water Pumping Station',
    category: 'water',
    subtitle: 'Timber Pump Shelter & PVC Distribution Manifold',
    cameraPosition: [29, 8.5, 24],
    cameraTarget: [18.5, 1.4, 15.5],
    summary:
      'Solar-powered electric water pump mounted on a concrete plinth under a timber canopy, distributing pressurized water through visible PVC and HDPE pipelines.',
    sustainabilityNote:
      'Dry-run protection and automated pressure valves ensure water flows only when zones request irrigation.',
    highlights: [
      'Animated rotating pump flywheel during active delivery',
      'Multi-branch manifold splits flow to drip, sprinklers, and ponds',
      'Powered directly by the NW solar-battery electrical bus',
    ],
  },
  water_recycling: {
    id: 'water_recycling',
    name: 'Drainage Collection & Reed Biofilter',
    category: 'water',
    subtitle: 'Closed-Loop Water Recovery Sump',
    cameraPosition: [26, 9, 17],
    cameraTarget: [14.5, 0.8, 12],
    summary:
      'Lined perimeter drainage channels capture excess field runoff and fish-pond overflow, routing water through aquatic reed gravel beds back to storage.',
    sustainabilityNote:
      'Reduces freshwater draw by clarifying and recirculating nutrient-rich runoff through natural root-zone biofiltration.',
    highlights: [
      'Captures excess drainage along crop field boundaries',
      'Aquatic reed root bed settles silt and absorbs excess ammonia',
      'Toggleable recycling return loop directly visible in 3D',
    ],
  },
  rice_field: {
    id: 'rice_field',
    name: 'Irrigated Rice Paddy Terrace',
    category: 'crop',
    subtitle: 'Lowland Paddy Cultivation Zone',
    cameraPosition: [-35, 11, -3],
    cameraTarget: [-28.5, 0.6, -11],
    summary:
      'Bunded rice cultivation plots with shallow standing water management and alternating wet-dry moisture monitoring.',
    sustainabilityNote:
      'Controlled water depth prevents excessive runoff while maintaining ideal anaerobic root conditions for paddy rice.',
    cropMeta: {
      variety: 'Paddy Rice (Oryza sativa)',
      waterNeed: 'High · Controlled Bund Flooding',
      idealMoistureRange: '72% – 88%',
      baseSoilMoisture: 78,
      baseTempOffsetC: -1.4,
      irrigationMethod: 'Gravity bund channel + moisture gate',
    },
    highlights: [
      'Reflective shallow paddy water between earthen bunds',
      'Visual growth transition from green shoots to golden grain',
      'Integrated moisture probe alerts low water depth',
    ],
  },
  maize_field: {
    id: 'maize_field',
    name: 'Precision Maize Field',
    category: 'crop',
    subtitle: 'Row-Cropped Sweet & Grain Maize',
    cameraPosition: [-12, 11.5, -5],
    cameraTarget: [-4.5, 1.2, -16],
    summary:
      'Uniform north-south maize rows served by rotating overhead sprinklers and inter-row drip headers for strong pollination and cob fill.',
    sustainabilityNote:
      'Scheduled morning sprinkler pulses reduce evaporative drift while keeping root zones evenly hydrated.',
    cropMeta: {
      variety: 'Hybrid Maize (Zea mays)',
      waterNeed: 'Moderate–High · Sprinkler + Drip',
      idealMoistureRange: '55% – 70%',
      baseSoilMoisture: 61,
      baseTempOffsetC: 0.4,
      irrigationMethod: 'Rotary impact sprinklers + lateral drip',
    },
    highlights: [
      'Overhead rotary sprinklers visibly mist rows when active',
      'Stalks grow taller and develop golden tassels across stages',
      'Monitored by in-row capacitive soil moisture probe',
    ],
  },
  wheat_field: {
    id: 'wheat_field',
    name: 'Irrigated Wheat Plot',
    category: 'crop',
    subtitle: 'High-Density Cereal Cultivation',
    cameraPosition: [5, 11.5, -5],
    cameraTarget: [4.2, 1.0, -16],
    summary:
      'Dense cereal beds demonstrating automated crown-root and flowering stage irrigation cycles with overhead micro-sprinklers.',
    sustainabilityNote:
      'Soil-moisture-triggered cycles avoid over-irrigation lodging during grain filling.',
    cropMeta: {
      variety: 'Bread Wheat (Triticum aestivum)',
      waterNeed: 'Moderate · Critical Stage Sprinklers',
      idealMoistureRange: '50% – 65%',
      baseSoilMoisture: 56,
      baseTempOffsetC: 0.2,
      irrigationMethod: 'Micro-sprinkler grid',
    },
    highlights: [
      'Color shifts organically from lush emerald to golden harvest wheat',
      'Synchronized with live Sprinkler ON/OFF control',
      'Drains excess rainfall cleanly into north-east swale',
    ],
  },
  vegetable_garden: {
    id: 'vegetable_garden',
    name: 'Drip-Irrigated Vegetable Beds',
    category: 'crop',
    subtitle: 'Cabbage, Staked Tomato & Leafy Greens',
    cameraPosition: [17, 9.5, 14.5],
    cameraTarget: [10.5, 0.9, 6.5],
    summary:
      'Raised dark-loam market-garden beds plumbed with black HDPE drip laterals delivering fish-pond-enriched water directly to plant roots.',
    sustainabilityNote:
      'Root-zone drip irrigation cuts water evaporation by up to 50% compared to flood irrigation while keeping foliage dry.',
    cropMeta: {
      variety: 'Cabbage, Heirloom Tomato & Spinach',
      waterNeed: 'Steady · Precision Root-Zone Drip',
      idealMoistureRange: '60% – 74%',
      baseSoilMoisture: 66,
      baseTempOffsetC: -0.3,
      irrigationMethod: '16 mm black HDPE drip laterals',
    },
    highlights: [
      'Visible black drip pipes fed directly from the HDPE reservoir',
      'Mixed rows of cabbages, staked fruiting tomatoes, and greens',
      'Receives biofiltered nutrient water from adjacent fish ponds',
    ],
  },
  fruit_orchard: {
    id: 'fruit_orchard',
    name: 'Integrated Fruit Orchard',
    category: 'crop',
    subtitle: 'Drip-Ringed Citrus & Mango Grove',
    cameraPosition: [-28, 12, 19],
    cameraTarget: [-18, 1.8, 10.5],
    summary:
      'Grid-planted fruit trees with basin drip rings and living grass understory that cools the western farm microclimate.',
    sustainabilityNote:
      'Deep-rooted orchard trees stabilize soil, buffer western winds, and provide perennial shade and fruit income.',
    cropMeta: {
      variety: 'Citrus & Dwarf Mango Orchard',
      waterNeed: 'Low–Moderate · Root Basin Drip',
      idealMoistureRange: '48% – 62%',
      baseSoilMoisture: 54,
      baseTempOffsetC: -1.1,
      irrigationMethod: 'Sub-canopy basin drip loops',
    },
    highlights: [
      'Multi-tiered foliage canopies with visible ripening fruit',
      'Natural windbreak sheltering poultry barns and farm roads',
      'Deep root-zone soil temperature monitoring',
    ],
  },
  greenhouse: {
    id: 'greenhouse',
    name: 'Smart Greenhouse & Seedling Nursery',
    category: 'crop',
    subtitle: 'Climate-Controlled Polyhouse & Propagation Benches',
    cameraPosition: [21, 9.5, -5.5],
    cameraTarget: [13, 1.8, -14.5],
    summary:
      'Arched galvanized-steel greenhouse with translucent panels, interior seedling trays, automated exhaust fans, and an adjacent outdoor nursery table.',
    sustainabilityNote:
      'Protects tender seedlings from harsh heat and rain while raising transplant survival rates across all farm plots.',
    cropMeta: {
      variety: 'Protected High-Value Seedlings & Herbs',
      waterNeed: 'Precision Mist · Micro-Climate Controlled',
      idealMoistureRange: '65% – 78%',
      baseSoilMoisture: 71,
      baseTempOffsetC: 3.2,
      irrigationMethod: 'Overhead fine misting + bench drip',
    },
    highlights: [
      'Exhaust fans visibly spin and cool interior when Ventilation is ON',
      'Visible interior nursery benches with tiered seedlings',
      'Connected to temperature & humidity telemetry node',
    ],
  },
  fish_pond: {
    id: 'fish_pond',
    name: 'Integrated Fish Pond & Duck-Poultry Ecosystem',
    category: 'aquaculture',
    subtitle: 'Stepped Aquaculture Ponds · Elevated Coops · Biofilters',
    cameraPosition: [35, 13, 7],
    cameraTarget: [19.5, 1.2, 1.0],
    summary:
      'Four interconnected aquaculture ponds populated with swimming carp and tilapia, surface-foraging ducks, elevated timber poultry coops with ramps, reed biofilters, and active splash aerators.',
    sustainabilityNote:
      'A classic circular eco-system: duck & poultry organic nutrients enrich pond plankton for fish, while filtered nutrient-rich pond water irrigates adjacent vegetable beds.',
    highlights: [
      'Visible swimming carp & tilapia gliding beneath reflective water',
      'Splash aerator jets oxygenate water when pump & power are ON',
      'Elevated timber poultry coops & wooden duck ramps beside concrete basins',
    ],
  },
  poultry_barns: {
    id: 'poultry_barns',
    name: 'Modern Poultry & Utility Barns',
    category: 'livestock',
    subtitle: 'Ventilated Free-Range Poultry Houses',
    cameraPosition: [-31, 11.5, 5],
    cameraTarget: [-20, 1.8, -1],
    summary:
      'Twin ridge-ventilated poultry barns opening onto a free-range foraging yard beside the orchard, providing natural pest control and rich compostable manure.',
    sustainabilityNote:
      'Free-range birds forage insects along orchard margins while litter is composted into organic fertilizer for crop plots.',
    highlights: [
      'Two ridge-vented white agricultural barns with open bay doors',
      'Animated free-range chickens pecking in the yard',
      'Service driveway with farm utility pickup truck',
    ],
  },
  livestock_paddock: {
    id: 'livestock_paddock',
    name: 'Rotational Livestock Paddocks',
    category: 'livestock',
    subtitle: 'Fenced Sheep & Goat Grazing Pens',
    cameraPosition: [-4, 13, 32],
    cameraTarget: [0, 1.2, 17.5],
    summary:
      'Four timber post-and-rail rotational grazing paddocks with grazing sheep, shaded shelter barn, and water troughs.',
    sustainabilityNote:
      'Rotational grazing prevents pasture degradation and returns natural organic nutrients evenly to the soil.',
    highlights: [
      'Four subdivided wooden fenced paddocks',
      'Animated grazing sheep herd + shade barn & feed trough',
      'Bordered by main farm entrance archway and gravel road',
    ],
  },
  silos_barn: {
    id: 'silos_barn',
    name: 'Grain Silos & Equipment Barn',
    category: 'infrastructure',
    subtitle: 'Post-Harvest Storage & Machinery Bay',
    cameraPosition: [33, 13, -7],
    cameraTarget: [23, 2.5, -16.5],
    summary:
      'Twin corrugated galvanized steel grain silos with overhead conveyor catwalk next to an open-bay machinery shed and farm tractor.',
    sustainabilityNote:
      'Dry, aerated on-farm grain storage cuts post-harvest spoilage and lets farmers time market sales favorably.',
    highlights: [
      'Twin elevated steel silos with conical roofs & ladders',
      'Equipment bay housing stacked hay bales & red farm tractor',
      'Connected directly to crop-plot harvest access road',
    ],
  },
  weather_station: {
    id: 'weather_station',
    name: 'Smart Weather & Monitoring Station',
    category: 'sensor',
    subtitle: 'Microclimate Mast & Smart Irrigation Controller',
    cameraPosition: [11, 7.5, -0.5],
    cameraTarget: [5.5, 2.0, -4.5],
    summary:
      'Central IoT telemetry mast measuring air temperature, relative humidity, wind speed, rainfall, and solar irradiance, paired with the smart irrigation control cabinet.',
    sustainabilityNote:
      'Real-time microclimate sensing allows evapotranspiration-aware watering schedules rather than fixed timers.',
    sensorMeta: {
      sensorCode: 'WX-HUB-01',
      parameter: 'Ambient Temp · Humidity · Wind',
      unit: '°C / %RH / km/h',
      protocol: 'Simulated LoRa / RS-485 Telemetry',
    },
    highlights: [
      'Spinning 3-cup anemometer & wind direction vane',
      'Visual sensor signal links radiating to field probes',
      'Automated irrigation lockouts during rain events',
    ],
  },
  soil_sensor_node: {
    id: 'soil_sensor_node',
    name: 'Field Soil Moisture & Temperature Probe',
    category: 'sensor',
    subtitle: 'Root-Zone Wireless IoT Sensor Stake',
    cameraPosition: [7, 6.5, -5.5],
    cameraTarget: [0.5, 1.0, -11.5],
    summary:
      'Solar-topped capacitive soil moisture and root-zone temperature probe embedded at crop root depth to signal irrigation triggers.',
    sustainabilityNote:
      'Prevents both drought stress and deep percolation leaching by tracking root-zone volumetric water content.',
    sensorMeta: {
      sensorCode: 'SM-FIELD-02',
      parameter: 'Volumetric Soil Moisture & Root Temp',
      unit: '% VWC / °C',
      protocol: 'Simulated Wireless Sensor Mesh',
    },
    highlights: [
      'Mini photovoltaic cap powers continuous field readings',
      'Directly reflects active Irrigation & Sprinkler states',
      'Linked visually to the central Smart Monitoring Station',
    ],
  },
  water_level_sensor: {
    id: 'water_level_sensor',
    name: 'Ultrasonic Reservoir Level Sensor',
    category: 'sensor',
    subtitle: 'Tank Volume & Pump Interlock Probe',
    cameraPosition: [28, 8.5, 23],
    cameraTarget: [21.5, 3.2, 16.5],
    summary:
      'Top-mounted ultrasonic water level sensor on the storage reservoir monitoring tank fill percentage and guarding the solar pump against dry-run.',
    sustainabilityNote:
      'Balances pond recirculation and crop demand automatically when reservoir reserves dip.',
    sensorMeta: {
      sensorCode: 'WL-TANK-03',
      parameter: 'Reservoir Water Level & Inflow',
      unit: '% Full / L/min',
      protocol: 'Simulated RS-485 Hydraulic Bus',
    },
    highlights: [
      'Tracks live simulated storage volume in real time',
      'Coordinates pump activation and water recycling return',
      'Status visibly synced to tank sight-glass gauges',
    ],
  },
};

export const EXHIBITION_DEMO_STEPS: ExhibitionDemoStep[] = [
  {
    stepNumber: 1,
    title: 'Complete Agricultural Ecosystem',
    shortLabel: '1. Ecosystem',
    durationSec: 7.0,
    cameraMode: 'overview',
    cameraPosition: [44, 31, 45],
    cameraTarget: [0, 1.5, 0],
    focusZoneId: 'farmhouse_hub',
    narration:
      'Welcome to the KRISHI RAKSHAK 3D Smart Eco-Farm — a unified renewable-energy agricultural ecosystem integrating solar power, precision irrigation, 6 crop zones, aquaculture fish ponds, poultry, livestock, and smart IoT monitoring.',
    keyMetricLabel: 'Master Layout · 6 Crops · 4 Fish Ponds · 24 PV Panels',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: true,
      irrigationOn: true,
      sprinklersOn: true,
      greenhouseVentOn: true,
      waterRecyclingOn: true,
    },
  },
  {
    stepNumber: 2,
    title: 'Solar Panels & Energy Generation',
    shortLabel: '2. Solar Power',
    durationSec: 6.5,
    cameraMode: 'solar',
    cameraPosition: [-30, 12, -4],
    cameraTarget: [-17.5, 1.5, -15.5],
    focusZoneId: 'solar_station',
    narration:
      'Sunlight illuminates 24 tilted monocrystalline photovoltaic panels in the northwest array, converting solar irradiance into clean DC electricity for farm operations.',
    keyMetricLabel: 'Simulated Solar Output · Adjustable Tilt Tracking',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: false,
      irrigationOn: false,
      sprinklersOn: false,
    },
  },
  {
    stepNumber: 3,
    title: 'Battery Charging & Power Bus',
    shortLabel: '3. Battery',
    durationSec: 6.0,
    cameraMode: 'solar',
    cameraPosition: [-22, 8.5, -4.5],
    cameraTarget: [-25.5, 1.5, -12.5],
    focusZoneId: 'solar_station',
    narration:
      'Harvested solar energy flows through the inverter shed into three LiFePO4 battery cabinets, storing clean electricity to run pumps, sensors, and ventilation continuously.',
    keyMetricLabel: 'Battery Bank Charging · Luminous DC Bus Active',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: false,
      irrigationOn: false,
      sprinklersOn: false,
    },
  },
  {
    stepNumber: 4,
    title: 'Solar Water Pump Activation',
    shortLabel: '4. Water Pump',
    durationSec: 6.5,
    cameraMode: 'irrigation',
    cameraPosition: [30, 8.5, 25],
    cameraTarget: [20, 1.6, 15.5],
    focusZoneId: 'pump_station',
    narration:
      'With ample solar power available, the electric pump inside the timber shelter activates, drawing stored water from the HDPE reservoir and elevated blue tanks into the pressurized manifold.',
    keyMetricLabel: 'Pump ACTIVE · Manifold Pressure Building',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: true,
      irrigationOn: true,
      sprinklersOn: false,
    },
  },
  {
    stepNumber: 5,
    title: 'Water Flowing Through Irrigation Network',
    shortLabel: '5. Pipe Flow',
    durationSec: 6.5,
    cameraMode: 'irrigation',
    cameraPosition: [25, 13.5, 22],
    cameraTarget: [11, 1.0, 5],
    focusZoneId: 'vegetable_garden',
    narration:
      'Pressurized water visibly travels along the main distribution pipes and open channels, splitting cleanly into black HDPE drip lines across the vegetable rows and cereal fields.',
    keyMetricLabel: 'Active Pipe Flow · Root-Zone Drip Supply',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: true,
      irrigationOn: true,
      sprinklersOn: false,
    },
  },
  {
    stepNumber: 6,
    title: 'Precision Crop Irrigation & Sprinklers',
    shortLabel: '6. Sprinklers',
    durationSec: 7.0,
    cameraMode: 'crops',
    cameraPosition: [-13, 13, -3.5],
    cameraTarget: [0, 1.2, -15.5],
    focusZoneId: 'maize_field',
    narration:
      'Rotary sprinklers spin to life above the maize and wheat plots while greenhouse ventilation fans regulate seedling microclimate, supporting crops from seedling to mature harvest.',
    keyMetricLabel: 'Sprinklers & Greenhouse Ventilation ACTIVE',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: true,
      irrigationOn: true,
      sprinklersOn: true,
      greenhouseVentOn: true,
    },
  },
  {
    stepNumber: 7,
    title: 'Integrated Pond, Fish & Duck Ecosystem',
    shortLabel: '7. Fish Pond',
    durationSec: 7.0,
    cameraMode: 'pond',
    cameraPosition: [35, 12.5, 7],
    cameraTarget: [19, 1.2, 1.5],
    focusZoneId: 'fish_pond',
    narration:
      'In the eastern aquaculture terraces, carp swim beneath aerated water while ducks and elevated timber poultry coops feed natural nutrients into the ponds — which in turn enrich vegetable irrigation.',
    keyMetricLabel: 'Aquaculture + Poultry + Vegetable Synergy',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: true,
      irrigationOn: true,
      sprinklersOn: true,
      waterRecyclingOn: true,
    },
  },
  {
    stepNumber: 8,
    title: 'Smart Sensors & Monitoring Hub',
    shortLabel: '8. IoT Sensors',
    durationSec: 6.5,
    cameraMode: 'monitoring',
    cameraPosition: [13, 10, 10],
    cameraTarget: [2.5, 1.8, -3.5],
    focusZoneId: 'weather_station',
    narration:
      'Weather mast instruments, soil moisture probes, and tank level sensors continuously relay simulated telemetry back to the central farmhouse monitoring controller.',
    keyMetricLabel: 'Weather Mast · Soil Probes · Tank Level Active',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: true,
      irrigationOn: true,
      sprinklersOn: true,
      showSensorLinks: true,
    },
  },
  {
    stepNumber: 9,
    title: 'Water Collection & Sustainable Reuse',
    shortLabel: '9. Recycling',
    durationSec: 7.0,
    cameraMode: 'irrigation',
    cameraPosition: [28, 12, 19],
    cameraTarget: [15.5, 1.0, 11.5],
    focusZoneId: 'water_recycling',
    narration:
      'Excess runoff travels along lined drainage channels into the aquatic reed biofilter basin, returning clarified water back to the storage reservoir to complete a sustainable closed loop.',
    keyMetricLabel: 'Closed-Loop Water Recycling · Zero-Waste Design',
    controlsOverride: {
      solarPowerOn: true,
      waterPumpOn: true,
      irrigationOn: true,
      sprinklersOn: true,
      waterRecyclingOn: true,
      greenhouseVentOn: true,
    },
  },
];

export function computeSimulatedTelemetry(
  controls: SimulatorControlsState,
  batteryChargePct: number,
  reservoirLevelPct: number,
  elapsedSec: number
): SimulatedTelemetry {
  // Time-of-day irradiance multiplier
  const sunMultiplier =
    controls.timeOfDay === 'noon' ? 1.0 : controls.timeOfDay === 'morning' ? 0.72 : 0.56;

  // Optimal tilt around 24° for peak efficiency
  const tiltEfficiency = Math.max(0.68, 1 - Math.abs(controls.solarTiltDeg - 24) * 0.009);
  const cloudDrift = 0.96 + Math.sin(elapsedSec * 0.35) * 0.04;

  const solarGenerationW = controls.solarPowerOn
    ? Math.round(3200 * sunMultiplier * tiltEfficiency * cloudDrift)
    : 0;

  const hasOperatingPower = controls.solarPowerOn || batteryChargePct > 8;

  // Determine effective loads
  const baseMonitoringW = 85; // Weather mast, controller, soil probes
  const greenhouseVentW = controls.greenhouseVentOn && hasOperatingPower ? 240 : 0;
  const pumpActive = controls.waterPumpOn && hasOperatingPower && reservoirLevelPct > 6;
  const irrigationActive = controls.irrigationOn && pumpActive;
  const sprinklersActive = controls.sprinklersOn && irrigationActive;
  const recyclingActive = controls.waterRecyclingOn && pumpActive;

  const pumpPowerW = pumpActive ? (sprinklersActive ? 780 : irrigationActive ? 540 : 280) : 0;
  const recyclingPumpW = recyclingActive ? 160 : 0;
  const energyToIrrigationW = pumpPowerW + recyclingPumpW;
  const energyConsumptionW = baseMonitoringW + greenhouseVentW + energyToIrrigationW;

  const netPowerW = solarGenerationW - energyConsumptionW;
  const batteryFlowState: SimulatedTelemetry['batteryFlowState'] =
    netPowerW > 40 ? 'charging' : netPowerW < -40 ? 'discharging' : 'standby';

  const pumpStatus: SimulatedTelemetry['pumpStatus'] = !controls.waterPumpOn
    ? 'STANDBY'
    : !hasOperatingPower
      ? 'INSUFFICIENT_POWER'
      : 'RUNNING';

  const waterFlowLpm = !pumpActive
    ? 0
    : Math.round(
        (irrigationActive ? 42 : 12) +
          (sprinklersActive ? 26 : 0) +
          Math.sin(elapsedSec * 1.4) * 1.5
      );

  const recycledFlowLpm = recyclingActive
    ? Math.round(18 + Math.sin(elapsedSec * 0.9) * 1.2)
    : 0;

  const baseTemp =
    controls.timeOfDay === 'noon' ? 30.4 : controls.timeOfDay === 'morning' ? 23.8 : 26.5;
  const ambientTempC = Number((baseTemp + Math.sin(elapsedSec * 0.2) * 0.2).toFixed(1));
  const humidityPct = Math.round(
    (controls.timeOfDay === 'morning' ? 68 : controls.timeOfDay === 'noon' ? 51 : 59) +
      (sprinklersActive ? 4 : 0)
  );
  const windSpeedKmh = Number((9.4 + Math.sin(elapsedSec * 0.5) * 2.1).toFixed(1));

  const stageMoistureBonus =
    controls.cropGrowthStage === 'seedling'
      ? 4
      : controls.cropGrowthStage === 'flowering'
        ? 2
        : 0;
  const soilMoistureAvgPct = Math.min(
    86,
    Math.max(
      34,
      Math.round(
        48 + (irrigationActive ? 14 : 0) + (sprinklersActive ? 6 : 0) + stageMoistureBonus
      )
    )
  );

  const greenhouseTempC = Number(
    (ambientTempC + (controls.greenhouseVentOn && hasOperatingPower ? 1.8 : 5.6)).toFixed(1)
  );

  const pondDissolvedO2MgL = Number(
    (pumpActive ? 7.6 + Math.sin(elapsedSec * 0.4) * 0.2 : 5.4).toFixed(1)
  );

  return {
    solarGenerationW,
    energyConsumptionW,
    energyToIrrigationW,
    batteryChargePct: Math.round(batteryChargePct),
    batteryFlowState,
    pumpStatus,
    irrigationStatus: irrigationActive ? 'ACTIVE' : 'IDLE',
    waterFlowLpm,
    reservoirLevelPct: Math.round(reservoirLevelPct),
    recycledFlowLpm,
    ambientTempC,
    humidityPct,
    windSpeedKmh,
    soilMoistureAvgPct,
    greenhouseTempC,
    pondDissolvedO2MgL,
  };
}
