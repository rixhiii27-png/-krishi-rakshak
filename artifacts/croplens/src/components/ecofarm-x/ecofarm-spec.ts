// KRISHI ECOFARM X — Unified Engineering Specification, Spatial Coordinates,
// 10-Scene Choreography, Camera Presets, Technical Report Sections, and Preliminary BOM.
// NOTE: All numerical ratings, dimensions, and BOM items represent conceptual preliminary
// engineering estimates and must undergo site-specific structural, electrical, and agronomic
// validation prior to construction.

export type CameraPresetId =
  | 'isometric'
  | 'top_plan'
  | 'front_elevation'
  | 'ecorail_closeup'
  | 'solar_water_station'
  | 'exploded_focus';

export type ExplodeMode = 'assembled' | 'ecorail' | 'solar_water';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface ComponentSpec {
  id: string;
  groupName: string;
  name: string;
  subsystem:
    | 'EcoRail AquaMotion'
    | 'Solar & Power'
    | 'Water Conservation'
    | 'Crop & Drip Network'
    | 'Sensor Network'
    | 'Smart Controller'
    | 'Eco Infrastructure';
  material: string;
  preliminaryDims: string;
  role: string;
  safetyNote?: string;
}

export interface SceneScriptItem {
  sceneNumber: number;
  title: string;
  shortLabel: string;
  durationSec: number;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  gantryX: number;
  activeBeds: number[]; // indices 0..3
  flows: {
    solarEnergy: boolean;
    pumpPower: boolean;
    rainwater: boolean;
    filtration: boolean;
    dripIrrigation: boolean;
    ecoRailSpray: boolean;
    sensorTelemetry: boolean;
    controllerDecision: boolean;
  };
  caption: string;
  engineeringMetric: string;
}

export interface BomItem {
  code: string;
  category:
    | 'EcoRail AquaMotion Gantry'
    | 'Solar & Renewable Power'
    | 'Water Harvesting & Filtration'
    | 'Primary Drip Irrigation'
    | '9-Sensor & Telemetry Network'
    | 'Smart Automation & Safety'
    | 'Eco-Farm Civil & Agro-Infrastructure';
  item: string;
  specification: string;
  qty: string;
  material: string;
  status: 'Preliminary Est.';
}

export interface TechReportSection {
  number: string;
  title: string;
  summary: string;
  details: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

// Single source of truth for spatial geometry (in meters, origin at farm center, Y=0 ground)
export const FARM_LAYOUT = {
  footprint: {
    widthX: 24.0, // X: -12.0 to +12.0 (West to East)
    depthZ: 16.0, // Z: -8.0 to +8.0 (North to South)
    areaSqm: 384,
  },
  beds: [
    {
      id: 'Z1',
      name: 'Bed Z1 · Leafy Greens (Spinach / Kale)',
      cropType: 'leafy' as const,
      centerX: -0.5,
      centerZ: -2.1,
      lengthX: 14.0,
      widthZ: 1.45,
      heightY: 0.32,
      moistureTargetPct: '55–70%',
    },
    {
      id: 'Z2',
      name: 'Bed Z2 · Fruiting Crops (Dwarf Tomato / Pepper)',
      cropType: 'fruiting' as const,
      centerX: -0.5,
      centerZ: -0.05,
      lengthX: 14.0,
      widthZ: 1.45,
      heightY: 0.32,
      moistureTargetPct: '50–65%',
    },
    {
      id: 'Z3',
      name: 'Bed Z3 · Nitrogen-Fixing Legumes (Bush Bean)',
      cropType: 'legume' as const,
      centerX: -0.5,
      centerZ: 2.0,
      lengthX: 14.0,
      widthZ: 1.45,
      heightY: 0.32,
      moistureTargetPct: '45–60%',
    },
    {
      id: 'Z4',
      name: 'Bed Z4 · Root & Cover Intercrop (Carrot / Marigold)',
      cropType: 'root' as const,
      centerX: -0.5,
      centerZ: 4.05,
      lengthX: 14.0,
      widthZ: 1.45,
      heightY: 0.32,
      moistureTargetPct: '50–65%',
    },
  ],
  ecoRail: {
    railMinX: -9.2,
    railMaxX: 9.2,
    railSpanX: 18.4,
    northRailZ: -3.8,
    southRailZ: 5.8,
    bridgeSpanZ: 9.6,
    railElevationY: 2.25,
    crossbeamElevationY: 2.48,
    clearanceY: 2.15,
    columnXs: [-9.0, 0.0, 9.0],
    homeDockX: -8.3,
    workMinX: -7.1,
    workMaxX: 6.1,
  },
  solarWater: {
    canopyCenterX: -5.0,
    canopyCenterZ: -5.9,
    canopyWidthX: 7.2,
    canopyDepthZ: 2.7,
    cisternPos: [-6.8, 0, -5.8] as [number, number, number],
    firstFlushPos: [-5.3, 0, -5.0] as [number, number, number],
    filterSkidPos: [-3.6, 0, -5.8] as [number, number, number],
    batteryCabinetPos: [-1.9, 0, -6.2] as [number, number, number],
    gravityTankPos: [-0.1, 0, -6.0] as [number, number, number],
    drainageSumpPos: [2.3, 0, -6.2] as [number, number, number],
  },
  controllerPos: [9.8, 0, -0.2] as [number, number, number],
  weatherMastPos: [10.2, 0, 3.2] as [number, number, number],
  compostPos: [6.2, 0, -6.1] as [number, number, number],
  nurseryPos: [10.1, 0, -5.8] as [number, number, number],
  pollinatorStrip: { centerX: -0.5, centerZ: 6.85, lengthX: 18.0, widthZ: 0.9 },
};

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'isometric',
    label: '1 · Isometric Overview',
    shortLabel: 'Isometric',
    description: 'Three-quarter architectural view of the full 24 m × 16 m modular farm.',
    position: [19.5, 13.5, 19.5],
    target: [0, 1.0, -0.4],
  },
  {
    id: 'top_plan',
    label: '2 · Top-Down Master Plan',
    shortLabel: 'Top Plan',
    description: 'Overhead orthographic-like site view showing zone separation and rail corridor.',
    position: [0.01, 29.5, 0.01],
    target: [0, 0, -0.3],
  },
  {
    id: 'front_elevation',
    label: '3 · South Front Elevation',
    shortLabel: 'Front Elev.',
    description: 'Low frontal elevation highlighting EcoRail clearance, raised beds, and north solar canopy.',
    position: [0.0, 3.6, 22.5],
    target: [0, 1.8, -1.0],
  },
  {
    id: 'ecorail_closeup',
    label: '4 · EcoRail AquaMotion Close-Up',
    shortLabel: 'EcoRail',
    description: 'Mechanical inspection of dual-rail carriage, Warren truss crossbeam, drag chain, and nozzles.',
    position: [4.2, 4.3, 7.6],
    target: [-1.2, 2.2, 0.8],
  },
  {
    id: 'solar_water_station',
    label: '5 · Solar & Water Station',
    shortLabel: 'Solar & Water',
    description: 'North utility strip showing PV catchment canopy, cistern, dual filters, pump, and gravity tank.',
    position: [-2.8, 5.4, 2.2],
    target: [-3.8, 1.7, -5.8],
  },
  {
    id: 'exploded_focus',
    label: '6 · Exploded Assembly Focus',
    shortLabel: 'Exploded',
    description: 'Elevated technical perspective optimized for inspecting separated mechanical sub-assemblies.',
    position: [12.5, 9.2, 13.0],
    target: [-1.5, 2.8, -1.2],
  },
];

export const COMPONENT_REGISTRY: Record<string, ComponentSpec> = {
  ER01_SupportColumns: {
    id: 'ER-01',
    groupName: 'ER01_SupportColumns',
    name: 'Reinforced Outer Support Columns (×6)',
    subsystem: 'EcoRail AquaMotion',
    material: 'Hot-dip galvanized structural steel SHS 100×100×4 mm on precast concrete piers',
    preliminaryDims: 'H 2.25 m · Spaced 9.0 m longitudinally × 9.6 m transversely (outside crop beds)',
    role: 'Transfers full bridge dead load, water-filled manifold weight, and lateral wind load outside root zones without soil compaction.',
    safetyNote: 'Requires site wind-load and footing bearing verification before fabrication.',
  },
  ER02_SideRails: {
    id: 'ER-02',
    groupName: 'ER02_SideRails',
    name: 'Parallel Overhead Guide Rails (×2)',
    subsystem: 'EcoRail AquaMotion',
    material: 'Galvanized steel C-channel 120×60 mm with machined stainless top wear strip',
    preliminaryDims: '18.4 m length · 2.25 m rail datum · Mechanical end-bumpers at both limits',
    role: 'Provides low-friction precision linear track for autonomous East–West gantry travel above all four crop beds.',
  },
  ER03_MovingCarriage: {
    id: 'ER-03',
    groupName: 'ER03_MovingCarriage',
    name: 'Motorized End-Truck Carriages (×2)',
    subsystem: 'EcoRail AquaMotion',
    material: 'Powder-coated 6061-T6 aluminum bogie frames with polyurethane-flanged sealed bearings',
    preliminaryDims: '1.15 m wheelbase · Anti-derailment under-rail retention rollers',
    role: 'Maintains square bridge alignment across the 9.6 m span and prevents racking during travel.',
  },
  ER04_CrossbeamTruss: {
    id: 'ER-04',
    groupName: 'ER04_CrossbeamTruss',
    name: 'Lightweight Warren-Truss Crossbeam',
    subsystem: 'EcoRail AquaMotion',
    material: 'Anodized 6063-T6 extruded aluminum space-truss',
    preliminaryDims: '9.6 m clear span · 0.34 m truss depth · 2.15 m clear height above ground',
    role: 'Rigid, low-mass overhead bridge supporting the water manifold, solenoid pods, and sensors with minimal deflection.',
  },
  ER05_MotorAssembly: {
    id: 'ER-05',
    groupName: 'ER05_MotorAssembly',
    name: '24 V DC Brushless Drive Motor & Gearbox',
    subsystem: 'EcoRail AquaMotion',
    material: 'IP65 sealed BLDC motor, planetary reducer, toothed belt/rack pinion, rotary encoder',
    preliminaryDims: 'Est. 180 W peak · 0.08–0.22 m/s controlled travel speed',
    role: 'Positions the overhead irrigation boom over target crop rows using closed-loop encoder feedback and limit switches.',
  },
  ER06_IrrigationManifold: {
    id: 'ER-06',
    groupName: 'ER06_IrrigationManifold',
    name: 'Modular Stainless Irrigation Manifold',
    subsystem: 'EcoRail AquaMotion',
    material: '304 stainless steel 25 mm header with quick-disconnect tri-clamp couplings',
    preliminaryDims: '8.8 m active boom length · Operating pressure 1.2–2.0 bar (preliminary)',
    role: 'Distributes filtered water from the flexible supply line to four independently valved zone outlets.',
    safetyNote: 'Water & micro-nutrient misting only — strictly never configured for pesticide or hazardous chemical spraying.',
  },
  ER07_WaterOutlets: {
    id: 'ER-07',
    groupName: 'ER07_WaterOutlets',
    name: 'Targeted Solenoid Micro-Sprinkler Outlets (×4)',
    subsystem: 'EcoRail AquaMotion',
    material: '24 V DC normally-closed brass/acetal solenoids + low-drift anti-drip micro-nozzles',
    preliminaryDims: 'Aligned directly over Beds Z1–Z4 · Fail-closed on power loss',
    role: 'Delivers supplementary targeted cooling/seedling irrigation strictly to the crop zone authorized by the Smart Controller.',
  },
  ER08_FlexibleHose: {
    id: 'ER-08',
    groupName: 'ER08_FlexibleHose',
    name: 'Flexible EPDM Supply Hose & Cable Drag-Chain',
    subsystem: 'EcoRail AquaMotion',
    material: 'UV-resistant braided EPDM 20 mm hose inside nylon energy-chain guide trough',
    preliminaryDims: 'Runs along North rail trough · Controlled minimum bend radius 180 mm',
    role: 'Supplies pressurized filtered water and 24 V DC control/sensor power to the moving gantry without kinking or sagging over crops.',
  },
  ER09_GantrySensors: {
    id: 'ER-09',
    groupName: 'ER09_GantrySensors',
    name: 'Onboard Gantry Flow, Pressure & Clearance Pod',
    subsystem: 'EcoRail AquaMotion',
    material: 'IP66 polycarbonate pod housing ultrasonic clearance sensor + inline pressure/flow taps',
    preliminaryDims: 'Mounted at center truss node',
    role: 'Verifies live water delivery pressure/flow and stops gantry motion if an obstacle enters the rail path.',
  },
  ER10_ElectricalEnclosure: {
    id: 'ER-10',
    groupName: 'ER10_ElectricalEnclosure',
    name: 'IP65 Carriage Control & Relay Enclosure',
    subsystem: 'EcoRail AquaMotion',
    material: 'UV-stabilized fiberglass-reinforced polyester (FRP) enclosure with cable glands',
    preliminaryDims: '360 × 280 × 150 mm · 24 V DC low-voltage isolated bus',
    role: 'Houses motor driver, 4-channel solenoid relay bank, limit-switch interface, and RS-485 transceiver.',
  },
  ER11_MountingHardware: {
    id: 'ER-11',
    groupName: 'ER11_MountingHardware',
    name: 'Gusset Plates, Anchors & Service Home Dock',
    subsystem: 'EcoRail AquaMotion',
    material: 'A4-316 stainless steel bolts, baseplates, and galvanized home-dock buffer frame',
    preliminaryDims: '6 column anchor plates + West home-park dock at X = -8.3 m',
    role: 'Secures structural joints against corrosion and parks the gantry clear of crops during maintenance or high winds.',
  },
  SW01_SolarPVArray: {
    id: 'SW-01',
    groupName: 'SW01_SolarPVArray',
    name: 'Tilted 6-Panel Monocrystalline Solar PV Canopy',
    subsystem: 'Solar & Power',
    material: '6× 400 Wp (preliminary est.) monocrystalline silicon modules on anodized aluminum rails',
    preliminaryDims: '7.2 m × 2.7 m · 15° South tilt · ~2.4 kWp nominal array on North strip (zero crop shading)',
    role: 'Generates off-grid renewable DC power while simultaneously acting as an impervious rainwater catchment roof.',
  },
  SW02_RainCatchmentGutter: {
    id: 'SW-02',
    groupName: 'SW02_RainCatchmentGutter',
    name: 'Catchment Roof Gutter & Leaf Screen',
    subsystem: 'Water Conservation',
    material: 'Powder-coated galvanized half-round gutter with 1 mm stainless mesh leaf guard',
    preliminaryDims: '7.4 m run along south eaves of solar canopy (~19.4 m² catchment area)',
    role: 'Captures clean roof runoff from the solar array and directs it into the first-flush diverter.',
  },
  SW03_FirstFlushDiverter: {
    id: 'SW-03',
    groupName: 'SW03_FirstFlushDiverter',
    name: 'First-Flush Rainwater Diverter Chamber',
    subsystem: 'Water Conservation',
    material: 'UV-stabilized schedule-40 PVC standpipe with floating ball seat and drain cock',
    preliminaryDims: 'Ø 200 mm × 1.65 m standpipe (~50 L initial flush diversion)',
    role: 'Discards initial dusty roof wash before clean rainwater enters the main storage cistern.',
  },
  SW04_RainwaterCistern: {
    id: 'SW-04',
    groupName: 'SW04_RainwaterCistern',
    name: 'Food-Grade Rainwater Storage Cistern',
    subsystem: 'Water Conservation',
    material: 'Opaque triple-layer UV-stabilized HDPE vertical tank with ultrasonic level sensor SN-06',
    preliminaryDims: 'Ø 2.1 m × H 2.0 m · ~6,900 L preliminary storage capacity',
    role: 'Stores harvested rainwater in dark, algae-free conditions to buffer dry spells.',
  },
  SW05_DualFiltrationSkid: {
    id: 'SW-05',
    groupName: 'SW05_DualFiltrationSkid',
    name: 'Dual-Stage Filtration Skid (Spin-Down + 120-Mesh Disc)',
    subsystem: 'Water Conservation',
    material: 'Glass-reinforced polyamide housings, 80-mesh stainless pre-screen + 120-mesh grooved disc pack',
    preliminaryDims: 'Flushable skid plinth 1.6 m × 0.9 m · Inline flow meter SN-07 & pressure sensor SN-08',
    role: 'Removes suspended silt and organic particulates to protect drip emitters and EcoRail micro-nozzles from clogging.',
  },
  SW06_SolarPumpUnit: {
    id: 'SW-06',
    groupName: 'SW06_SolarPumpUnit',
    name: '24 V / 48 V Brushless DC Solar Water Pump',
    subsystem: 'Water Conservation',
    material: 'Cast stainless steel wet-end + brushless DC permanent-magnet motor with dry-run cutoff',
    preliminaryDims: 'Est. 350 W DC · 25–40 L/min @ 1.8–2.5 bar head (preliminary)',
    role: 'Transfers filtered water from the cistern to the elevated gravity buffer tank and pressurizes the EcoRail header when required.',
  },
  SW07_ElevatedGravityTank: {
    id: 'SW-07',
    groupName: 'SW07_ElevatedGravityTank',
    name: 'Elevated Gravity Drip Buffer Tank (2,000 L)',
    subsystem: 'Water Conservation',
    material: 'HDPE tank mounted on galvanized braced steel tower (2.6 m platform elevation)',
    preliminaryDims: 'Ø 1.35 m × H 1.45 m on 2.6 m frame · Passive 0.26–0.40 bar gravity drip head',
    role: 'Enables zero-pump-energy gravity-fed root-zone drip irrigation day or night with low pressure loss.',
  },
  SW08_BatteryMPPTCabinet: {
    id: 'SW-08',
    groupName: 'SW08_BatteryMPPTCabinet',
    name: 'MPPT Charge Controller & LiFePO4 Battery Cabinet',
    subsystem: 'Solar & Power',
    material: 'Shaded ventilated IP65 steel cabinet · 24 V 200 Ah LiFePO4 (~5.1 kWh est.) + 60 A MPPT + DC SPD/breakers',
    preliminaryDims: '0.95 m × 0.55 m × 1.35 m · Thermal vent louvers + BMS cutoff',
    role: 'Regulates solar harvesting, stores multi-day autonomous energy reserve, and protects all DC loads with surge/breaker isolation.',
  },
  SW09_DrainageSump: {
    id: 'SW-09',
    groupName: 'SW09_DrainageSump',
    name: 'Lined Drainage Recovery Sump (Testing Required)',
    subsystem: 'Water Conservation',
    material: 'Covered HDPE inspection sump with removable silt trap & sampling port',
    preliminaryDims: '1.1 m × 1.1 m × 0.8 m covered basin',
    role: 'Collects excess storm/bed percolation runoff strictly for water-quality EC/pH/microbial testing and treatment before any reuse.',
    safetyNote: 'Untreated drainage water is NEVER routed directly into irrigation headers.',
  },
  CropBeds_And_Drip: {
    id: 'CB-01',
    groupName: 'CropBeds_And_Drip',
    name: 'Raised Crop Beds (Z1–Z4) & Primary Drip Network',
    subsystem: 'Crop & Drip Network',
    material: 'Untreated rot-resistant hardwood borders, loamy compost-amended soil, straw mulch, 16 mm UV-HDPE drip lines',
    preliminaryDims: '4 beds × (14.0 m × 1.45 m × 0.32 m) = 81.2 m² active bed area',
    role: 'Primary precision root-zone drip irrigation cuts evaporation losses while supporting 4-zone seasonal crop rotation.',
  },
  Smart_Controller: {
    id: 'CT-01',
    groupName: 'Smart_Controller',
    name: 'Central IP65 Smart Farm Controller & Safety Panel',
    subsystem: 'Smart Controller',
    material: 'IP65 stainless/polycarbonate enclosure, industrial PLC/MCU, HMI panel, Auto/Manual switch, red E-Stop',
    preliminaryDims: 'Pedestal height 1.55 m at East service apron (X = +9.8 m, Z = -0.2 m)',
    role: 'Ingests all 9 sensor streams, automates zone drip/EcoRail irrigation schedules, logs water/energy KPIs, and enforces fail-closed safety.',
    safetyNote: 'Physical Auto/Manual Override and E-Stop hard-wire directly to valve/motor safety relays.',
  },
  Sensor_Network: {
    id: 'SN-01..09',
    groupName: 'Sensor_Network',
    name: 'Integrated 9-Sensor Agricultural Monitoring Network',
    subsystem: 'Sensor Network',
    material: 'IP67 field probes, UV-conduit cabling, radiation-shielded weather mast',
    preliminaryDims: '4× Soil Moisture · 2× Soil Temp · Air Temp · RH · Rain · Tank Level · Flow · Pressure · PAR Light',
    role: 'Delivers continuous closed-loop environmental, agronomic, and hydraulic telemetry to the Smart Controller.',
  },
  Compost_And_Nursery: {
    id: 'EC-01/02',
    groupName: 'Compost_And_Nursery',
    name: '3-Bay Organic Composting Station & Seedling Polyhouse',
    subsystem: 'Eco Infrastructure',
    material: 'Slatted timber compost bays + galvanized arch UV-polycarbonate nursery (2.6 m × 2.8 m)',
    preliminaryDims: 'North-East eco-utility zone · Native pollinator border along South edge',
    role: 'Closes on-farm nutrient loops via aerobic composting and raises resilient seedlings with minimal plastic/concrete use.',
  },
};

export const SCENE_SCRIPT: SceneScriptItem[] = [
  {
    sceneNumber: 1,
    title: 'Aerial Farm Overview',
    shortLabel: '1 · Overview',
    durationSec: 6.5,
    cameraPosition: [21.0, 14.5, 20.5],
    cameraTarget: [0.0, 1.0, -0.4],
    gantryX: -8.3,
    activeBeds: [],
    flows: {
      solarEnergy: false,
      pumpPower: false,
      rainwater: false,
      filtration: false,
      dripIrrigation: false,
      ecoRailSpray: false,
      sensorTelemetry: false,
      controllerDecision: false,
    },
    caption:
      'KRISHI ECOFARM X — 24.0 m × 16.0 m modular autonomous smart farm with 4 raised crop beds, north solar-water strip, EcoRail AquaMotion gantry, composting bays, and pollinator border.',
    engineeringMetric: 'Footprint: 384 m² · Active Beds: 81.2 m² · Preliminary Concept',
  },
  {
    sceneNumber: 2,
    title: 'Solar Panels Generating Electricity',
    shortLabel: '2 · Solar Gen',
    durationSec: 6.0,
    cameraPosition: [-3.5, 6.2, 2.8],
    cameraTarget: [-4.6, 2.2, -5.8],
    gantryX: -8.3,
    activeBeds: [],
    flows: {
      solarEnergy: true,
      pumpPower: false,
      rainwater: false,
      filtration: false,
      dripIrrigation: false,
      ecoRailSpray: false,
      sensorTelemetry: false,
      controllerDecision: false,
    },
    caption:
      'Six 15°-tilted monocrystalline PV modules on the North strip harvest solar irradiance without shading crops, feeding the MPPT charge controller and LiFePO4 battery cabinet.',
    engineeringMetric: 'Array Est.: 2.4 kWp · Battery Reserve: ~5.1 kWh LiFePO4 (24 V)',
  },
  {
    sceneNumber: 3,
    title: 'Solar Powering the Water Pump',
    shortLabel: '3 · Solar Pump',
    durationSec: 5.5,
    cameraPosition: [-0.8, 4.6, 0.2],
    cameraTarget: [-2.8, 1.4, -5.9],
    gantryX: -8.3,
    activeBeds: [],
    flows: {
      solarEnergy: true,
      pumpPower: true,
      rainwater: false,
      filtration: false,
      dripIrrigation: false,
      ecoRailSpray: false,
      sensorTelemetry: false,
      controllerDecision: false,
    },
    caption:
      'Regulated DC power flows from the MPPT/battery bus through DC breakers to the brushless solar water pump, lifting water to the elevated gravity buffer tank.',
    engineeringMetric: 'DC Pump Est.: 350 W · Dry-Run Interlock Active',
  },
  {
    sceneNumber: 4,
    title: 'Rainwater Entering Storage Tank',
    shortLabel: '4 · Rainwater',
    durationSec: 6.0,
    cameraPosition: [-9.8, 5.2, -0.8],
    cameraTarget: [-5.8, 1.8, -5.6],
    gantryX: -8.3,
    activeBeds: [],
    flows: {
      solarEnergy: false,
      pumpPower: false,
      rainwater: true,
      filtration: false,
      dripIrrigation: false,
      ecoRailSpray: false,
      sensorTelemetry: false,
      controllerDecision: false,
    },
    caption:
      'The solar canopy doubles as a rainwater catchment roof: runoff passes through a leaf-screened gutter and first-flush diverter before filling the 6,900 L opaque HDPE cistern.',
    engineeringMetric: 'Catchment: ~19.4 m² · First-Flush: 50 L · Cistern: 6,900 L Est.',
  },
  {
    sceneNumber: 5,
    title: 'Water Passing Dual-Stage Filtration',
    shortLabel: '5 · Filtration',
    durationSec: 6.0,
    cameraPosition: [-2.2, 3.8, -0.5],
    cameraTarget: [-2.4, 1.4, -5.8],
    gantryX: -8.3,
    activeBeds: [],
    flows: {
      solarEnergy: true,
      pumpPower: true,
      rainwater: false,
      filtration: true,
      dripIrrigation: false,
      ecoRailSpray: false,
      sensorTelemetry: false,
      controllerDecision: false,
    },
    caption:
      'Cistern water passes through an 80-mesh spin-down sediment separator and a 120-mesh disc filter with inline flow and pressure sensing before entering the 2,000 L gravity buffer tank.',
    engineeringMetric: 'Filtration: 80-Mesh + 120-Mesh · Gravity Head: ~0.28 bar',
  },
  {
    sceneNumber: 6,
    title: 'Primary Drip Irrigation Supplying Crop Beds',
    shortLabel: '6 · Drip Beds',
    durationSec: 6.5,
    cameraPosition: [-9.2, 5.8, 7.6],
    cameraTarget: [-1.8, 0.4, 1.0],
    gantryX: -8.3,
    activeBeds: [0, 1, 2, 3],
    flows: {
      solarEnergy: true,
      pumpPower: false,
      rainwater: false,
      filtration: false,
      dripIrrigation: true,
      ecoRailSpray: false,
      sensorTelemetry: false,
      controllerDecision: false,
    },
    caption:
      'Primary water delivery runs via gravity-fed pressure-compensating drip lines beneath straw mulch across Beds Z1–Z4, maximizing root-zone efficiency and minimizing evaporation.',
    engineeringMetric: 'Primary Mode: Gravity Root-Zone Drip · Low Evaporation Loss',
  },
  {
    sceneNumber: 7,
    title: 'EcoRail AquaMotion Targeted Traversal',
    shortLabel: '7 · EcoRail Run',
    durationSec: 7.5,
    cameraPosition: [5.5, 4.6, 8.8],
    cameraTarget: [-0.8, 1.8, 0.5],
    gantryX: 3.4,
    activeBeds: [0, 1],
    flows: {
      solarEnergy: true,
      pumpPower: true,
      rainwater: false,
      filtration: true,
      dripIrrigation: false,
      ecoRailSpray: true,
      sensorTelemetry: false,
      controllerDecision: false,
    },
    caption:
      'EcoRail AquaMotion glides autonomously along dual outer guide rails; only Zone Z1 & Z2 solenoid nozzles open for targeted micro-misting while dry walkways and idle beds stay dry.',
    engineeringMetric: 'Gantry Speed: 0.14 m/s · Active Outlets: Z1 & Z2 Only · Water Only',
  },
  {
    sceneNumber: 8,
    title: '9-Sensor Network Transmitting Readings',
    shortLabel: '8 · 9 Sensors',
    durationSec: 6.5,
    cameraPosition: [11.8, 6.8, 10.2],
    cameraTarget: [2.2, 1.1, 0.8],
    gantryX: 3.4,
    activeBeds: [0, 1],
    flows: {
      solarEnergy: true,
      pumpPower: false,
      rainwater: false,
      filtration: false,
      dripIrrigation: false,
      ecoRailSpray: false,
      sensorTelemetry: true,
      controllerDecision: false,
    },
    caption:
      'Soil moisture (×4), soil temp (×2), weather mast (air temp, RH, rain, PAR), cistern level, flow, and pressure sensors transmit continuous telemetry to the central Smart Controller.',
    engineeringMetric: 'Telemetry Bus: RS-485 / Wired IP67 Conduits · 9 Sensor Types',
  },
  {
    sceneNumber: 9,
    title: 'Smart Controller Adjusting Zone Irrigation',
    shortLabel: '9 · Controller',
    durationSec: 6.5,
    cameraPosition: [14.5, 4.2, 4.8],
    cameraTarget: [5.0, 1.3, 0.6],
    gantryX: -2.2,
    activeBeds: [2],
    flows: {
      solarEnergy: true,
      pumpPower: true,
      rainwater: false,
      filtration: false,
      dripIrrigation: true,
      ecoRailSpray: true,
      sensorTelemetry: true,
      controllerDecision: true,
    },
    caption:
      'Detecting lower soil moisture in Bed Z3 (43% vs 50% threshold) and zero rain, the IP65 controller repositions EcoRail to Z3 and opens valve SV-3 while keeping Z1/Z2/Z4 closed.',
    engineeringMetric: 'Closed-Loop Action: Zone Z3 Active · E-Stop & Rain Interlock Ready',
  },
  {
    sceneNumber: 10,
    title: 'Sustainable Autonomous Farm in Operation',
    shortLabel: '10 · Full Loop',
    durationSec: 7.0,
    cameraPosition: [-18.5, 13.5, 18.0],
    cameraTarget: [0.0, 1.0, -0.5],
    gantryX: -1.5,
    activeBeds: [0, 2],
    flows: {
      solarEnergy: true,
      pumpPower: true,
      rainwater: true,
      filtration: true,
      dripIrrigation: true,
      ecoRailSpray: true,
      sensorTelemetry: true,
      controllerDecision: true,
    },
    caption:
      'Full closed-loop operation: solar energy, harvested rainwater, dual filtration, primary drip lines, selective EcoRail AquaMotion, organic composting, and pollinator biodiversity.',
    engineeringMetric: 'KRISHI ECOFARM X · Hybrid Renewable Precision Agriculture',
  },
];

export const PRELIMINARY_BOM: BomItem[] = [
  // EcoRail AquaMotion
  {
    code: 'ER-01',
    category: 'EcoRail AquaMotion Gantry',
    item: 'Outer Support Columns + Concrete Footings',
    specification: 'SHS 100×100×4 mm, H 2.25 m, precast piers 420×420 mm',
    qty: '6 units',
    material: 'Hot-dip galvanized steel / Concrete',
    status: 'Preliminary Est.',
  },
  {
    code: 'ER-02',
    category: 'EcoRail AquaMotion Gantry',
    item: 'Parallel Overhead Guide Rails + End Stops',
    specification: 'C-channel 120×60 mm, 18.4 m run × 2 rails, rubber bumpers',
    qty: '36.8 m total',
    material: 'Galvanized steel + 304 SS wear strip',
    status: 'Preliminary Est.',
  },
  {
    code: 'ER-03',
    category: 'EcoRail AquaMotion Gantry',
    item: 'End-Truck Motorized Carriages',
    specification: '4-wheel bogie each side, anti-derail retention rollers',
    qty: '2 assemblies',
    material: '6061-T6 Aluminum + PU bearings',
    status: 'Preliminary Est.',
  },
  {
    code: 'ER-04',
    category: 'EcoRail AquaMotion Gantry',
    item: 'Warren-Truss Overhead Crossbeam',
    specification: '9.6 m clear span × 0.34 m truss depth',
    qty: '1 assembly',
    material: 'Anodized 6063-T6 Aluminum',
    status: 'Preliminary Est.',
  },
  {
    code: 'ER-05',
    category: 'EcoRail AquaMotion Gantry',
    item: '24 V DC BLDC Drive Motor, Gearbox & Encoder',
    specification: '180 W nominal, IP65, rotary encoder + magnetic limit switches',
    qty: '1 drive set',
    material: 'Sealed aluminum / Stainless shaft',
    status: 'Preliminary Est.',
  },
  {
    code: 'ER-06/07',
    category: 'EcoRail AquaMotion Gantry',
    item: 'Modular Irrigation Manifold & 4 Solenoid Outlets',
    specification: '25 mm manifold, 4× 24 V NC solenoids, low-drift micro-nozzles',
    qty: '1 manifold / 4 valves',
    material: '304 Stainless steel / Brass / Acetal',
    status: 'Preliminary Est.',
  },
  {
    code: 'ER-08',
    category: 'EcoRail AquaMotion Gantry',
    item: 'Flexible Supply Hose & Cable Drag-Chain',
    specification: '20 mm braided EPDM hose + 18 m nylon energy-chain & trough',
    qty: '1 set (20 m)',
    material: 'UV-EPDM / Glass-filled Nylon',
    status: 'Preliminary Est.',
  },
  {
    code: 'ER-10/11',
    category: 'EcoRail AquaMotion Gantry',
    item: 'Carriage IP65 Enclosure, Hardware & Home Dock',
    specification: 'FRP enclosure 360×280 mm, A4-316 bolts, home-park dock frame',
    qty: '1 lot',
    material: 'FRP / 316 SS / Galv. steel',
    status: 'Preliminary Est.',
  },
  // Solar & Renewable Power
  {
    code: 'SW-01',
    category: 'Solar & Renewable Power',
    item: 'Monocrystalline Solar PV Modules (400 Wp est.)',
    specification: '6 panels × 400 Wp = 2.4 kWp, 15° south tilt canopy rack',
    qty: '6 panels + frame',
    material: 'Tempered glass / Monocrystalline Si / Al',
    status: 'Preliminary Est.',
  },
  {
    code: 'SW-08A',
    category: 'Solar & Renewable Power',
    item: 'MPPT Solar Charge Controller & DC Protection',
    specification: '24 V / 60 A MPPT, PV DC isolator, Type-2 SPD, MCB bank',
    qty: '1 panel',
    material: 'Anodized Al / Polycarbonate DIN',
    status: 'Preliminary Est.',
  },
  {
    code: 'SW-08B',
    category: 'Solar & Renewable Power',
    item: 'LiFePO4 Battery Bank in Ventilated IP65 Cabinet',
    specification: '24 V 200 Ah (~5.1 kWh nominal), integrated BMS, shaded enclosure',
    qty: '1 bank + cabinet',
    material: 'LiFePO4 prismatic / Powder-coated steel',
    status: 'Preliminary Est.',
  },
  // Water Harvesting & Filtration
  {
    code: 'SW-02/03',
    category: 'Water Harvesting & Filtration',
    item: 'Catchment Gutter, Leaf Screen & First-Flush Diverter',
    specification: '7.4 m half-round gutter, 1 mm SS screen, 50 L vertical diverter',
    qty: '1 set',
    material: 'Coated galv. steel / UV-PVC / 304 SS',
    status: 'Preliminary Est.',
  },
  {
    code: 'SW-04',
    category: 'Water Harvesting & Filtration',
    item: 'Opaque Rainwater Catchment Cistern',
    specification: '~6,900 L vertical cylindrical tank, overflow + mosquito screen',
    qty: '1 tank',
    material: 'Food-grade UV-stabilized HDPE',
    status: 'Preliminary Est.',
  },
  {
    code: 'SW-05',
    category: 'Water Harvesting & Filtration',
    item: 'Dual-Stage Filtration Skid (80-Mesh + 120-Mesh)',
    specification: 'Spin-down sediment pre-filter + 120-mesh disc filter + flush valve',
    qty: '1 skid',
    material: 'Glass-reinforced polyamide / 316 SS',
    status: 'Preliminary Est.',
  },
  {
    code: 'SW-06',
    category: 'Water Harvesting & Filtration',
    item: 'Brushless DC Solar Water Pump',
    specification: '24 V DC, ~350 W est., 25–40 L/min, integrated dry-run protection',
    qty: '1 pump',
    material: '304 Stainless steel / Sealed BLDC',
    status: 'Preliminary Est.',
  },
  {
    code: 'SW-07',
    category: 'Water Harvesting & Filtration',
    item: 'Elevated Gravity Buffer Tank + Braced Steel Stand',
    specification: '2,000 L HDPE tank at 2.6 m platform height (~0.28 bar gravity head)',
    qty: '1 tank + tower',
    material: 'UV-HDPE / Hot-dip galvanized steel',
    status: 'Preliminary Est.',
  },
  {
    code: 'SW-09',
    category: 'Water Harvesting & Filtration',
    item: 'Drainage Recovery Inspection Sump',
    specification: 'Covered 950 L basin with silt trap (requires quality testing before reuse)',
    qty: '1 sump',
    material: 'HDPE liner / Galvanized access grate',
    status: 'Preliminary Est.',
  },
  // Primary Drip Irrigation
  {
    code: 'DR-01/02',
    category: 'Primary Drip Irrigation',
    item: 'Zone Header, 4 Motorized Drip Valves & 16 mm Laterals',
    specification: '32 mm HDPE header, 4× 24 V NC zone valves, 112 m PC drip line (2 L/h @ 30 cm)',
    qty: '4 zones / 112 m',
    material: 'UV-HDPE / Brass / Silicone emitters',
    status: 'Preliminary Est.',
  },
  // 9-Sensor Network
  {
    code: 'SN-01/02',
    category: '9-Sensor & Telemetry Network',
    item: 'Soil Moisture (×4) & Soil Temperature (×2) Probes',
    specification: 'Capacitive VWC probes (1 per bed) + PT100/DS18B20 soil temp (Z1, Z3)',
    qty: '6 probes',
    material: 'Epoxy-potted PCB / 316 SS prongs',
    status: 'Preliminary Est.',
  },
  {
    code: 'SN-03..05/09',
    category: '9-Sensor & Telemetry Network',
    item: 'Farm Weather Mast (Air Temp, RH, Rain, Ambient PAR)',
    specification: '3.2 m mast, radiation shield, tipping-bucket rain gauge, PAR photodiode',
    qty: '1 mast / 4 sensors',
    material: 'Galvanized tube / UV-ASA / Optical glass',
    status: 'Preliminary Est.',
  },
  {
    code: 'SN-06..08',
    category: '9-Sensor & Telemetry Network',
    item: 'Hydraulic Sensors (Ultrasonic Level, Inline Flow, Pressure)',
    specification: 'Cistern ultrasonic level, Hall-effect flow meter, 0–4 bar transducer',
    qty: '3 sensors',
    material: 'IP67 ABS / Brass / 316 SS diaphragm',
    status: 'Preliminary Est.',
  },
  // Smart Controller
  {
    code: 'CT-01',
    category: 'Smart Automation & Safety',
    item: 'Central IP65 Smart Controller, HMI, Auto/Manual & E-Stop',
    specification: '24 V industrial controller, 7" sunlight HMI, hardware E-Stop & key switch',
    qty: '1 cabinet',
    material: 'IP65 powder-coated steel / Polycarbonate',
    status: 'Preliminary Est.',
  },
  // Eco Infrastructure
  {
    code: 'EC-01/02',
    category: 'Eco-Farm Civil & Agro-Infrastructure',
    item: 'Raised Beds (×4), 3-Bay Compost Station, Polyhouse & Gravel Paths',
    specification: 'Hardwood bed frames, 3×1.2 m compost bays, 2.6×2.8 m UV nursery, gravel walkways',
    qty: '1 complete lot',
    material: 'Local hardwood / Crushed gravel / UV polycarbonate',
    status: 'Preliminary Est.',
  },
];

export const TECHNICAL_REPORT_SECTIONS: TechReportSection[] = [
  {
    number: '01',
    title: 'Project Concept & Engineering Positioning',
    summary:
      'KRISHI ECOFARM X is an original, modular 24.0 m × 16.0 m (384 m²) autonomous renewable-energy smart farm unit designed for Indian smallholder cooperatives, agri-research campuses, and climate-resilient peri-urban farming.',
    details: [
      'Engineering Scope Disclaimer: This model and specification represent a conceptual architectural & electromechanical design with preliminary engineering assumptions. Final deployment requires site-specific geotechnical, wind-load, electrical safety, and local agronomic validation.',
      'Hybrid Irrigation Philosophy: Primary crop hydration is delivered by low-energy, root-zone gravity drip irrigation beneath organic mulch. The overhead EcoRail AquaMotion gantry serves as a precision supplementary delivery and canopy-monitoring platform—strictly for water and benign biological foliar misting, never for automated pesticide spraying.',
      'Modular Scalability: The 24 m × 16 m unit can be tiled linearly along the East–West axis or mirrored North–South without redesigning the central solar-water utility strip.',
    ],
  },
  {
    number: '02',
    title: 'Farm Layout & Spatial Zoning (24.0 m × 16.0 m)',
    summary:
      'Strict functional zoning separates heavy utilities, solar shading structures, organic composting, and active crop beds so crops receive unobstructed southern sunlight and zero wheel compaction.',
    details: [
      'North Utility & Renewable Strip (Z = -7.6 m to -4.4 m): Houses the 15° south-tilted Solar PV rainwater canopy, 6,900 L cistern, filtration skid, DC pump, 2,000 L gravity buffer tank, LiFePO4 battery cabinet, 3-bay compost station, and seedling polyhouse. Placing vertical structures on the North edge eliminates shadow cast onto crop beds in the Northern Hemisphere.',
      'Central Production Corridor (Z = -3.8 m to +5.8 m): Four 14.0 m × 1.45 m raised beds (Z1–Z4) separated by 0.60 m permeable crushed-gravel paths, spanned completely by the EcoRail AquaMotion outer-column gantry.',
      'East Automation Apron (X = +8.8 m to +11.4 m): Houses the shaded IP65 Smart Controller pedestal and 3.2 m Weather Mast with unobstructed airflow.',
      'South Pollinator Biodiversity Strip (Z = +6.4 m to +7.4 m): 18.0 m × 0.9 m native flowering corridor attracting bees and beneficial predatory insects.',
    ],
    table: {
      headers: ['Zone ID', 'Functional Role', 'Dimensions (Preliminary)', 'Key Systems'],
      rows: [
        ['North Strip', 'Solar PV, Water Storage, Compost, Nursery', '24.0 m × 3.2 m', 'SW-01..09, EC-01, EC-02'],
        ['Beds Z1–Z4', '4-Zone Rotational Crop Production', '4 × (14.0 m × 1.45 m)', 'Primary Drip, SN-01/02'],
        ['EcoRail Bay', 'Overhead Autonomous Gantry Corridor', '18.4 m × 9.6 m × 2.15 m H', 'ER-01..11'],
        ['East Apron', 'Control, Telemetry & Weather Sensing', '2.6 m × 9.0 m', 'CT-01, SN-03..05, SN-09'],
        ['South Strip', 'Native Pollinator & Beneficial Border', '18.0 m × 0.9 m', 'Marigold / Basil / Wildflowers'],
      ],
    },
  },
  {
    number: '03',
    title: 'EcoRail AquaMotion Mechanical Architecture',
    summary:
      'An original dual-rail overhead truss gantry engineered with outer-perimeter support columns, eliminating in-bed foundations and maintaining 2.15 m vertical worker clearance.',
    details: [
      'Outer Structural Frame (ER-01 & ER-02): Six hot-dip galvanized steel SHS columns on precast piers carry parallel 18.4 m C-channel rails along Z = -3.8 m and Z = +5.8 m. No column touches a crop bed.',
      'Lightweight Warren-Truss Crossbeam (ER-04): Extruded 6063-T6 aluminum truss spans 9.6 m with high stiffness-to-weight ratio, minimizing motor power draw during slow precision passes (0.08–0.22 m/s).',
      'Anti-Racking Carriages & Drive (ER-03 & ER-05): Dual bogie end-trucks with anti-derailment rollers driven by a sealed 24 V BLDC motor, planetary gearbox, rotary encoder, and magnetic home/end limit switches.',
      'Modular Selective Irrigation Head (ER-06 & ER-07): A 304 stainless steel manifold suspended below the truss feeds four 24 V normally-closed solenoid micro-nozzles aligned precisely over Beds Z1–Z4. Only zones requiring supplementary watering open; walkways stay completely dry.',
      'Clean Cable & Hose Management (ER-08): Braided UV-EPDM supply hose and shielded 24 V control cables run inside a guided nylon drag-chain along the North rail trough, preventing snagging or crop contact.',
    ],
  },
  {
    number: '04',
    title: 'Solar Renewable Energy Architecture (Preliminary Assumptions)',
    summary:
      'Off-grid 24 V DC microgrid sized conservatively for intermittent solar pumping, gantry traversal, solenoid actuation, and 24/7 controller/sensor telemetry.',
    details: [
      'Energy Flow Path: SOLAR PV ARRAY (2.4 kWp est.) → DC ISOLATOR & SPD → MPPT CHARGE CONTROLLER (60 A) → LiFePO4 BATTERY BANK (24 V 200 Ah / ~5.1 kWh est.) → DC BREAKER BUS → SMART CONTROLLER → SOLAR PUMP / ECORAIL MOTOR / SOLENOIDS / SENSORS.',
      'Preliminary Daily Load Budget (Illustrative Estimate): Smart Controller & 9 Sensors (~18 W × 24 h = 432 Wh/day); Solar Water Pump (~350 W × 1.5 h = 525 Wh/day); EcoRail Gantry Drive & Solenoids (~200 W × 0.8 h = 160 Wh/day); Total ≈ 1.12 kWh/day vs. ~8.5–10.5 kWh/day average Indian solar yield — yielding ~3+ days of cloudy-weather autonomy.',
      'Electrical Safety: Low-voltage 24 V DC field distribution eliminates wet-environment AC electrocution hazards; DC surge protection, earth grounding rod, and BMS thermal/over-current disconnect protect all equipment.',
    ],
  },
  {
    number: '05',
    title: 'Water Conservation & Dual-Stage Filtration System',
    summary:
      'Multi-barrier rainwater capture, sediment/disc filtration, gravity buffering, and tested drainage collection designed to stretch every liter of water.',
    details: [
      'Rainwater Catchment Chain: 19.4 m² solar roof canopy → leaf-screened half-round gutter → 50 L first-flush diverter (rejects initial roof dust) → 6,900 L opaque food-grade HDPE cistern (blocks sunlight to inhibit algae).',
      'Dual-Stage Filtration Skid: Stage 1 uses an 80-mesh flushable spin-down sediment separator; Stage 2 uses a 120-mesh grooved disc filter preventing emitter clogging in both drip lines and EcoRail nozzles.',
      'Gravity Buffer Tank: Solar pump refills the elevated 2,000 L tank (2.6 m platform height), allowing primary drip irrigation to run silently via passive gravity head (~0.26–0.40 bar) even after sunset.',
      'Drainage Recovery Safeguard (SW-09): Excess stormwater/bed leachate drains to a lined, covered inspection sump equipped with a sampling port. Water from this sump is NEVER fed directly to crops without EC, pH, and biological water-quality testing and appropriate treatment.',
    ],
  },
  {
    number: '06',
    title: '9-Sensor Agricultural Monitoring Network',
    summary:
      'Nine distinct physical sensor types deployed across soil, canopy microclimate, weather mast, and hydraulic manifolds wired via shielded RS-485/analog conduits to the central controller.',
    details: [
      'Root-Zone Sensing: 4× capacitive Soil Moisture probes (SN-01A–D, one per raised bed at 15 cm root depth) and 2× Soil Temperature probes (SN-02A–B in Beds Z1 & Z3).',
      'Microclimate Weather Mast: Radiation-shielded Air Temperature (SN-03), Relative Humidity (SN-04), Tipping-Bucket Rain Sensor (SN-05) for automatic irrigation lockout, and Ambient Light / PAR sensor (SN-09) for evapotranspiration estimation.',
      'Hydraulic & Asset Monitoring: Cistern Ultrasonic Water Level sensor (SN-06) to prevent dry-run pumping, Inline Hall-Effect Flow Meter (SN-07) to quantify per-zone liters applied, and Pressure Transducer (SN-08) to flag clogged filters or line leaks.',
    ],
  },
  {
    number: '07',
    title: 'Smart Farm Automation, Override & Fail-Safe Logic',
    summary:
      'Deterministic edge control inside an IP65 cabinet with mandatory human override, physical Emergency Stop, and safe fail-closed behavior.',
    details: [
      'Closed-Loop Zone Irrigation: Each bed Z1–Z4 compares its live soil moisture against crop-specific lower/upper setpoints, modulated by PAR solar radiation and locked out automatically whenever Rain Sensor SN-05 detects precipitation.',
      'Hardware Safety Interlocks: A physical 3-position Auto / Off / Manual Override key switch and a latching red Mushroom Emergency Stop (E-Stop) cut 24 V coil power directly to the pump, gantry drive, and solenoids independent of firmware.',
      'Fail-Closed Architecture: All drip and EcoRail solenoid valves are 24 V Normally-Closed (NC). If battery voltage drops, a sensor disconnects, or a communication timeout occurs, all valves close automatically and EcoRail halts safely without flooding crops.',
    ],
  },
  {
    number: '08',
    title: 'Hybrid Irrigation Strategy (Drip Primary + EcoRail Secondary)',
    summary:
      'Combines the unmatched water-use efficiency of mulched root-zone drip irrigation with the adaptive spatial precision of overhead EcoRail AquaMotion.',
    details: [
      'Primary Delivery (Drip Lines): Handles 80–90% of crop water demand directly beneath straw mulch at 2 L/h per emitter, keeping foliage dry to discourage fungal diseases.',
      'Secondary Delivery (EcoRail AquaMotion): Activated selectively for newly seeded beds, delicate transplant establishment, midday micro-climate heat-stress misting, or targeted zone top-ups.',
      'Strict Chemical Exclusion: EcoRail AquaMotion is strictly excluded from automated chemical pesticide spraying to protect workers, pollinators, soil microbiota, and adjacent beds from drift.',
    ],
  },
  {
    number: '09',
    title: 'Eco-Friendly Materials, Soil Health & Biodiversity',
    summary:
      'Minimizes embodied carbon, concrete, and disposable agricultural plastics while regenerating soil organic matter.',
    details: [
      '3-Bay Aerobic Compost Station (EC-01): Slatted local hardwood bays rotate farm residues through Fresh → Active Thermophilic → Cured Humus stages to continuously replenish bed fertility.',
      'Organic Mulching & 4-Zone Rotation: Straw mulch suppresses weeds and lowers soil evaporation; beds rotate Leafy → Fruiting → Nitrogen-Fixing Legume → Root/Cover Intercrop each season.',
      'Native Pollinator Strip & Low-Impact Civil Works: Permeable crushed-gravel paths preserve natural groundwater recharge, while precast pier footings avoid pouring continuous concrete slabs.',
    ],
  },
  {
    number: '10',
    title: '2D CAD Engineering Drawings Package (Drawings A–G)',
    summary:
      'Seven coordinated orthographic and schematic vector engineering drawings generated from the same spatial coordinates as the 3D CAD model.',
    details: [
      'Drawing A (Top View Master Plan), Drawing B (South Front Elevation), Drawing C (West Side Elevation), Drawing D (Crop Bed Cross-Section), Drawing E (Water Flow & Filtration P&ID), Drawing F (Solar & DC Electrical Single-Line Diagram), and Drawing G (9-Sensor Layout & Telemetry Topology).',
      'All seven sheets include ISO-style title blocks, preliminary dimension callouts, component IDs, and direct `.svg` vector export plus browser print-to-PDF sheet generation.',
    ],
  },
  {
    number: '11',
    title: '3D CAD Assembly Hierarchy & Exploded Inspection',
    summary:
      'Modular Three.js PBR assembly graph featuring realistic galvanized steel, anodized aluminum, UV-HDPE, monocrystalline PV cells, timber, and botanical crops.',
    details: [
      'Two Interactive Exploded Assemblies: (1) EcoRail AquaMotion separates cleanly into all 11 mechanical sub-assemblies (columns, rails, carriages, truss, motor, manifold, outlets, hose/drag-chain, sensors, IP65 box, mounting hardware); (2) Solar-Water Station separates PV canopy, gutter, first-flush, cistern, dual filters, solar pump, elevated tank, and battery cabinet.',
      'Interactive Raycast Inspector: Clicking any subsystem highlights its component ID, material specification, preliminary dimensions, functional role, and safety notes.',
    ],
  },
  {
    number: '12',
    title: '10-Scene Operational Animation Choreography',
    summary:
      'A continuous 10-scene narrative sequence visually demonstrating renewable energy harvesting, rainwater capture, filtration, drip delivery, selective EcoRail traversal, sensing, and closed-loop control.',
    details: [
      'Users can play/pause the full automated tour, step forward/backward scene by scene, or scrub directly to any of the 10 scenes while retaining full manual orbit inspection.',
    ],
  },
  {
    number: '13',
    title: 'Preliminary Bill of Materials & Export Capabilities',
    summary:
      'Categorized preliminary BOM paired with real browser-generated 3D mesh, vector 2D, raster render, and documentation exports.',
    details: [
      'Real Export Formats Available Directly in Browser: `.glb` (binary glTF), `.gltf` (JSON glTF), `.obj` (Wavefront mesh), `.stl` (3D printable/CAD mesh), High-Resolution `.png` render, 7× `.svg` 2D CAD drawings, Print/PDF Drawing Sheets, and `.md` Technical Specification.',
      'CAD Kernel Honesty Note: Exact parametric NURBS/B-Rep formats (`.step` / `.stp` and native AutoCAD `.dxf`) require a dedicated solid-modeling CAD kernel such as FreeCAD, OpenCASCADE, or SolidWorks and are intentionally not falsely claimed as direct browser exports. The exported `.glb`, `.obj`, `.stl`, and `.svg` files can be imported directly into FreeCAD or Blender for downstream B-Rep detailing.',
    ],
  },
  {
    number: '14',
    title: 'Maintenance, Commissioning & Site Adaptation Checklist',
    summary:
      'Practical field checklist for safe commissioning and multi-season reliability in Indian rural conditions.',
    details: [
      'Weekly: Flush spin-down sediment filter (5 seconds), inspect first-flush drain cap, wipe PV glass during dry dust seasons, visually verify drip lateral uniformity.',
      'Monthly: Inspect 120-mesh disc filter cartridges, verify EcoRail guide rail wear strip and belt tension, test E-Stop and rain-sensor lockout manually, sample soil moisture probe calibration.',
      'Seasonal: Rotate crops across Beds Z1–Z4, apply cured compost from Bay 3, test drainage sump water quality before any non-potable reuse, and inspect earthing/SPD indicators prior to monsoon.',
    ],
  },
];

export function generateTechReportMarkdown(): string {
  const lines: string[] = [
    '# KRISHI ECOFARM X — Autonomous Renewable-Energy Smart Farm',
    '## Complete 2D & 3D Engineering Concept Specification & Preliminary BOM',
    '',
    '> **Engineering Notice**: All dimensions, electrical ratings, water storage capacities, and BOM quantities in this document are **preliminary conceptual engineering estimates**. They are intended for architectural visualization, feasibility study, and engineering review—not as stamped construction blueprints. Perform site-specific geotechnical, wind-load, electrical, and agronomic verification before fabrication.',
    '',
    '---',
    '',
  ];

  for (const sec of TECHNICAL_REPORT_SECTIONS) {
    lines.push(`## ${sec.number}. ${sec.title}`);
    lines.push('');
    lines.push(sec.summary);
    lines.push('');
    for (const d of sec.details) {
      lines.push(`- ${d}`);
    }
    lines.push('');
    if (sec.table) {
      lines.push(`| ${sec.table.headers.join(' | ')} |`);
      lines.push(`| ${sec.table.headers.map(() => '---').join(' | ')} |`);
      for (const row of sec.table.rows) {
        lines.push(`| ${row.join(' | ')} |`);
      }
      lines.push('');
    }
  }

  lines.push('---');
  lines.push('## Preliminary Bill of Materials (BOM)');
  lines.push('');
  lines.push('| Code | Category | Item | Preliminary Specification | Qty | Material | Status |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const b of PRELIMINARY_BOM) {
    lines.push(
      `| ${b.code} | ${b.category} | ${b.item} | ${b.specification} | ${b.qty} | ${b.material} | ${b.status} |`
    );
  }
  lines.push('');
  lines.push(
    '*Generated by KRISHI ECOFARM X Engineering CAD Studio inside KRISHI RAKSHAK 2.0.*'
  );

  return lines.join('\n');
}
