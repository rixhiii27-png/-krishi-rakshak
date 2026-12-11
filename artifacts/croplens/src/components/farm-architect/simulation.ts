import { CATALOG_BY_TYPE } from './catalog';
import type { FarmDesign, FarmObjectInstance, FlowLink, SimulationMetrics } from './types';

const CROP_TYPES = new Set([
  'rice_paddy',
  'wheat_field',
  'vegetable_farm',
  'coconut_grove',
  'banana_plantation',
  'mango_orchard',
  'sugarcane_plot',
  'orchard',
  'greenhouse',
  'vertical_farm',
  'hydroponics',
  'agroforestry',
  'grazing_area',
]);

const WATER_SOURCE_TYPES = new Set(['water_reservoir', 'rainwater_harvesting', 'fish_pond', 'solar_pump']);
const ENERGY_GEN_TYPES = new Set(['solar_panels', 'wind_turbine', 'biogas_system', 'solar_pump']);
const ENERGY_LOAD_TYPES = new Set([
  'solar_pump',
  'automated_irrigation',
  'aerator',
  'cold_storage',
  'greenhouse',
  'vertical_farm',
  'hydroponics',
  'filtration_system',
  'farmhouse',
  'dairy_shed',
  'poultry_house',
  'breeding_tanks',
]);
const LIVESTOCK_TYPES = new Set(['duck_shelter', 'poultry_house', 'dairy_shed', 'goat_shelter']);

/**
 * Computes transparent engineering estimates based on placed 3D objects.
 * All numbers are clearly marked as planning estimates derived from standard agronomic assumptions.
 */
export function computeSimulationMetrics(design: FarmDesign): SimulationMetrics {
  const plotAreaSqm = Math.max(100, design.plotWidthM * design.plotDepthM);

  let occupiedAreaSqm = 0;
  let dailyWaterDemandLiters = 0;
  let waterStorageCapacityLiters = 0;
  let dailyEnergyDemandKwh = 0;
  let dailyRenewableGenKwh = 0;
  let irrigationCapacityLph = 0;
  let cropAreaSqm = 0;

  let hasDripOrAuto = false;
  let hasChannelOrPump = false;

  for (const obj of design.objects) {
    const def = CATALOG_BY_TYPE[obj.type];
    if (!def) continue;
    const area = Math.max(1, obj.dimensions.width * obj.dimensions.depth);
    occupiedAreaSqm += area;
    dailyWaterDemandLiters += area * def.waterLitersPerSqmDay;
    waterStorageCapacityLiters += area * def.waterStorageLitersPerSqm;
    dailyEnergyDemandKwh += area * def.energyDemandKwhPerSqmDay;
    dailyRenewableGenKwh += area * def.energyGenKwhPerSqmDay;
    irrigationCapacityLph += def.irrigationCapacityLph;

    if (CROP_TYPES.has(obj.type)) {
      cropAreaSqm += area;
    }
    if (obj.type === 'automated_irrigation') hasDripOrAuto = true;
    if (obj.type === 'solar_pump' || obj.type === 'irrigation_channel') hasChannelOrPump = true;
  }

  // Drip automation improves effective water efficiency by ~22% in planning estimate
  if (hasDripOrAuto) {
    dailyWaterDemandLiters = dailyWaterDemandLiters * 0.78;
  }

  const landUtilizationPct = Math.min(100, Math.round((occupiedAreaSqm / plotAreaSqm) * 100));
  const storageDaysBuffer =
    dailyWaterDemandLiters > 0 ? Math.round((waterStorageCapacityLiters / dailyWaterDemandLiters) * 10) / 10 : 0;

  const energySelfSufficiencyPct =
    dailyEnergyDemandKwh > 0
      ? Math.min(200, Math.round((dailyRenewableGenKwh / dailyEnergyDemandKwh) * 100))
      : dailyRenewableGenKwh > 0
        ? 100
        : 0;

  // Assume 5 hrs/day irrigation window; 5 L/sqm average application
  const dailyIrrigationVolumeL = irrigationCapacityLph * 5;
  const irrigableAreaSqm = Math.round(dailyIrrigationVolumeL / 5);
  const irrigationCoveragePct =
    cropAreaSqm > 0
      ? Math.min(100, Math.round(((hasDripOrAuto || hasChannelOrPump ? irrigableAreaSqm : 0) / cropAreaSqm) * 100))
      : 0;

  const flowLinks = computeFlowLinks(design.objects);
  const nutrientCycleLinks = flowLinks.filter((l) => l.layer === 'resourceCycle').length;

  return {
    plotAreaSqm: Math.round(plotAreaSqm),
    occupiedAreaSqm: Math.round(occupiedAreaSqm),
    landUtilizationPct,
    dailyWaterDemandLiters: Math.round(dailyWaterDemandLiters),
    waterStorageCapacityLiters: Math.round(waterStorageCapacityLiters),
    storageDaysBuffer,
    dailyEnergyDemandKwh: Math.round(dailyEnergyDemandKwh * 10) / 10,
    dailyRenewableGenKwh: Math.round(dailyRenewableGenKwh * 10) / 10,
    energySelfSufficiencyPct,
    irrigationCapacityLph: Math.round(irrigationCapacityLph),
    irrigableAreaSqm,
    cropAreaSqm: Math.round(cropAreaSqm),
    irrigationCoveragePct,
    nutrientCycleLinks,
    assumptions: [
      'Planning estimates only — actual field demand varies by local climate, soil texture, and season.',
      'Solar generation assumes ~4.5 peak sun hours/day and ~88% inverter/wiring efficiency.',
      'Water demand reflects tropical/sub-tropical evapotranspiration averages (~22% savings modeled when automated drip is present).',
      'Pond/reservoir storage assumes 1.4m–2.4m effective holding depth.',
    ],
  };
}

function centerOf(obj: FarmObjectInstance, y = 1.2) {
  return { x: obj.position.x, y, z: obj.position.z };
}

function distSq(a: FarmObjectInstance, b: FarmObjectInstance) {
  const dx = a.position.x - b.position.x;
  const dz = a.position.z - b.position.z;
  return dx * dx + dz * dz;
}

function nearest(source: FarmObjectInstance, candidates: FarmObjectInstance[]): FarmObjectInstance | null {
  let best: FarmObjectInstance | null = null;
  let bestD = Infinity;
  for (const c of candidates) {
    if (c.id === source.id) continue;
    const d = distSq(source, c);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

/**
 * Generates animated 3D flow links connecting placed farm components for all 4 simulation layers.
 */
export function computeFlowLinks(objects: FarmObjectInstance[]): FlowLink[] {
  const links: FlowLink[] = [];
  let seq = 0;

  const waterSources = objects.filter((o) => WATER_SOURCE_TYPES.has(o.type));
  const pumps = objects.filter((o) => o.type === 'solar_pump' || o.type === 'filtration_system');
  const channels = objects.filter((o) => o.type === 'irrigation_channel');
  const autoIrr = objects.filter((o) => o.type === 'automated_irrigation');
  const ponds = objects.filter((o) => o.type === 'fish_pond' || o.type === 'breeding_tanks');
  const crops = objects.filter((o) => CROP_TYPES.has(o.type));

  const energyGens = objects.filter((o) => ENERGY_GEN_TYPES.has(o.type));
  const batteries = objects.filter((o) => o.type === 'battery_storage');
  const energyLoads = objects.filter((o) => ENERGY_LOAD_TYPES.has(o.type));

  const livestock = objects.filter((o) => LIVESTOCK_TYPES.has(o.type));
  const composts = objects.filter((o) => o.type === 'composting');
  const biogas = objects.filter((o) => o.type === 'biogas_system');
  const aquaticVeg = objects.filter((o) => o.type === 'aquatic_vegetation');
  const mulberry = objects.filter((o) => o.type === 'agroforestry');
  const silkwormOrBarn = objects.filter((o) => o.type === 'storage');

  // 1. WATER FLOW: Rainwater/Reservoir -> Pumps/Channels/Ponds -> Crops
  for (const src of waterSources) {
    if (src.type === 'rainwater_harvesting' || src.type === 'water_reservoir') {
      const target = nearest(src, [...pumps, ...channels, ...ponds]);
      if (target) {
        links.push({
          id: `w_${seq++}`,
          layer: 'water',
          from: centerOf(src, 1.4),
          to: centerOf(target, 1.0),
          label: `${src.label} → ${target.label}`,
        });
      }
    }
  }
  for (const pond of ponds) {
    const filterOrChan = nearest(pond, [...pumps, ...channels, ...autoIrr]);
    if (filterOrChan) {
      links.push({
        id: `w_${seq++}`,
        layer: 'water',
        from: centerOf(pond, 0.7),
        to: centerOf(filterOrChan, 1.1),
        label: `${pond.label} → ${filterOrChan.label}`,
      });
    } else if (crops.length > 0) {
      const nearCrop = nearest(pond, crops);
      if (nearCrop) {
        links.push({
          id: `w_${seq++}`,
          layer: 'water',
          from: centerOf(pond, 0.7),
          to: centerOf(nearCrop, 0.9),
          label: `${pond.label} → ${nearCrop.label}`,
        });
      }
    }
  }
  for (const chan of channels) {
    const nearTargets = [...crops, ...ponds]
      .filter((t) => t.id !== chan.id)
      .sort((a, b) => distSq(chan, a) - distSq(chan, b))
      .slice(0, 3);
    for (const t of nearTargets) {
      links.push({
        id: `w_${seq++}`,
        layer: 'water',
        from: centerOf(chan, 0.8),
        to: centerOf(t, 0.8),
        label: `${chan.label} → ${t.label}`,
      });
    }
  }

  // 2. IRRIGATION LAYER: Drip controllers / Solar pumps / Water sources -> Every crop zone
  const irrHubs = autoIrr.length > 0 ? autoIrr : pumps.length > 0 ? pumps : waterSources;
  for (const crop of crops) {
    const hub = nearest(crop, irrHubs);
    if (hub) {
      links.push({
        id: `i_${seq++}`,
        layer: 'irrigation',
        from: centerOf(hub, 1.3),
        to: centerOf(crop, 0.65),
        label: `Irrigation: ${hub.label} → ${crop.label}`,
      });
    }
  }

  // 3. ENERGY FLOW: Solar/Wind/Biogas -> Battery -> Energy Loads
  for (const gen of energyGens) {
    if (batteries.length > 0) {
      const bat = nearest(gen, batteries);
      if (bat) {
        links.push({
          id: `e_${seq++}`,
          layer: 'energy',
          from: centerOf(gen, 2.4),
          to: centerOf(bat, 2.0),
          label: `${gen.label} → ${bat.label}`,
        });
      }
    } else {
      const nearLoads = energyLoads
        .filter((l) => l.id !== gen.id)
        .sort((a, b) => distSq(gen, a) - distSq(gen, b))
        .slice(0, 3);
      for (const load of nearLoads) {
        links.push({
          id: `e_${seq++}`,
          layer: 'energy',
          from: centerOf(gen, 2.4),
          to: centerOf(load, 1.8),
          label: `${gen.label} → ${load.label}`,
        });
      }
    }
  }
  for (const bat of batteries) {
    const nearLoads = energyLoads
      .filter((l) => l.id !== bat.id)
      .sort((a, b) => distSq(bat, a) - distSq(bat, b))
      .slice(0, 5);
    for (const load of nearLoads) {
      links.push({
        id: `e_${seq++}`,
        layer: 'energy',
        from: centerOf(bat, 2.0),
        to: centerOf(load, 1.8),
        label: `${bat.label} → ${load.label}`,
      });
    }
  }

  // 4. RESOURCE CYCLE: Livestock/Mulberry/Pond Sediment/Compost/Biogas closed loops
  for (const ani of livestock) {
    const dest = nearest(ani, [...composts, ...biogas, ...ponds]);
    if (dest) {
      links.push({
        id: `r_${seq++}`,
        layer: 'resourceCycle',
        from: centerOf(ani, 1.6),
        to: centerOf(dest, 1.2),
        label: `Organic Nutrients: ${ani.label} → ${dest.label}`,
      });
    }
    if (ani.type === 'duck_shelter') {
      const paddyOrPond = nearest(ani, objects.filter((o) => o.type === 'rice_paddy' || o.type === 'fish_pond'));
      if (paddyOrPond && paddyOrPond.id !== dest?.id) {
        links.push({
          id: `r_${seq++}`,
          layer: 'resourceCycle',
          from: centerOf(ani, 1.4),
          to: centerOf(paddyOrPond, 1.0),
          label: `Pest Control & Manure: ${ani.label} → ${paddyOrPond.label}`,
        });
      }
    }
  }

  for (const c of [...composts, ...biogas]) {
    const targetCrops = crops
      .sort((a, b) => distSq(c, a) - distSq(c, b))
      .slice(0, 2);
    for (const tc of targetCrops) {
      links.push({
        id: `r_${seq++}`,
        layer: 'resourceCycle',
        from: centerOf(c, 1.3),
        to: centerOf(tc, 1.1),
        label: `Bio-Fertilizer: ${c.label} → ${tc.label}`,
      });
    }
  }

  // Mulberry-Dyke -> Silkworm Barn -> Pond -> Sediment Compost -> Mulberry circular loop
  for (const m of mulberry) {
    const barn = nearest(m, silkwormOrBarn);
    if (barn) {
      links.push({
        id: `r_${seq++}`,
        layer: 'resourceCycle',
        from: centerOf(m, 2.4),
        to: centerOf(barn, 2.2),
        label: `Mulberry Leaves → ${barn.label}`,
      });
    }
  }
  for (const barn of silkwormOrBarn) {
    if (mulberry.length > 0 && ponds.length > 0) {
      const pond = nearest(barn, ponds);
      if (pond) {
        links.push({
          id: `r_${seq++}`,
          layer: 'resourceCycle',
          from: centerOf(barn, 2.0),
          to: centerOf(pond, 1.1),
          label: `Silkworm Frass Feed → ${pond.label}`,
        });
      }
    }
  }
  for (const pond of ponds) {
    const comp = nearest(pond, composts);
    if (comp) {
      links.push({
        id: `r_${seq++}`,
        layer: 'resourceCycle',
        from: centerOf(pond, 0.9),
        to: centerOf(comp, 1.4),
        label: `Pond Sediment Recovery → ${comp.label}`,
      });
    }
  }
  for (const aq of aquaticVeg) {
    const feeder = nearest(aq, [...ponds, ...livestock]);
    if (feeder) {
      links.push({
        id: `r_${seq++}`,
        layer: 'resourceCycle',
        from: centerOf(aq, 0.9),
        to: centerOf(feeder, 1.3),
        label: `Azolla Bio-Feed → ${feeder.label}`,
      });
    }
  }

  return links;
}
