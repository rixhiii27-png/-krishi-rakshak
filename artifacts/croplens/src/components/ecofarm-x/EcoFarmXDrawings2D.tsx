import React, { useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';

export type DrawingKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export interface DrawingMeta {
  key: DrawingKey;
  code: string;
  title: string;
  shortTitle: string;
  scale: string;
  subtitle: string;
}

export const DRAWINGS_LIST: DrawingMeta[] = [
  {
    key: 'A',
    code: 'DWG-A',
    title: 'Drawing A · Top View / Master Farm Plan',
    shortTitle: 'A · Master Plan',
    scale: '1 : 100 (Prelim.)',
    subtitle: '24.0 m × 16.0 m modular layout, 4 raised beds, EcoRail corridor, north solar-water strip & eco zones',
  },
  {
    key: 'B',
    code: 'DWG-B',
    title: 'Drawing B · South Front Elevation',
    shortTitle: 'B · Front Elev.',
    scale: '1 : 80 (Prelim.)',
    subtitle: 'EcoRail AquaMotion 18.4 m gantry clearance (2.15 m), outer columns, Warren truss & north utilities',
  },
  {
    key: 'C',
    code: 'DWG-C',
    title: 'Drawing C · West Side Elevation',
    shortTitle: 'C · Side Elev.',
    scale: '1 : 75 (Prelim.)',
    subtitle: '16.0 m North–South profile showing 15° PV rainwater roof, cistern, 9.6 m bridge span & drag-chain',
  },
  {
    key: 'D',
    code: 'DWG-D',
    title: 'Drawing D · Crop Bed & Outer Footing Cross-Section',
    shortTitle: 'D · Bed Section',
    scale: '1 : 20 (Prelim.)',
    subtitle: 'Raised hardwood bed soil profile, straw mulch, dual drip lines, SN-01 moisture probe & pier footing',
  },
  {
    key: 'E',
    code: 'DWG-E',
    title: 'Drawing E · Water Conservation & Hybrid Irrigation P&ID',
    shortTitle: 'E · Water Flow',
    scale: 'NTS · Schematic',
    subtitle: 'Rainwater roof catchment, first-flush, cistern, 80/120-mesh filtration, gravity drip & EcoRail loop',
  },
  {
    key: 'F',
    code: 'DWG-F',
    title: 'Drawing F · Solar Renewable Energy & 24 V DC Electrical SLD',
    shortTitle: 'F · Solar / Elec.',
    scale: 'NTS · Schematic',
    subtitle: '2.4 kWp PV array, SPD/isolator, 60 A MPPT, 5.1 kWh LiFePO4 battery, E-Stop safety relay & DC loads',
  },
  {
    key: 'G',
    code: 'DWG-G',
    title: 'Drawing G · 9-Sensor Network & Automation Topology',
    shortTitle: 'G · 9-Sensor Map',
    scale: 'NTS · Topology',
    subtitle: 'All 9 sensor types wired via IP67/RS-485 bus to IP65 Smart Controller CT-01 with fail-closed logic',
  },
];

// Helper SVG title block + architectural border shared across all 7 drawings
function SheetFrame({
  meta,
  children,
}: {
  meta: DrawingMeta;
  children: React.ReactNode;
}) {
  return (
    <g>
      {/* Clean white CAD drafting sheet */}
      <rect x="0" y="0" width="1120" height="740" fill="#ffffff" />
      {/* Outer & inner technical drawing borders */}
      <rect x="14" y="14" width="1092" height="712" fill="none" stroke="#0f172a" strokeWidth="2.2" />
      <rect x="22" y="22" width="1076" height="696" fill="none" stroke="#334155" strokeWidth="0.9" />

      {/* Drawing Body */}
      {children}

      {/* ISO/ANSI Bottom-Right Title Block */}
      <g transform="translate(718, 616)">
        <rect x="0" y="0" width="380" height="102" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.6" />
        <line x1="0" y1="32" x2="380" y2="32" stroke="#0f172a" strokeWidth="1" />
        <line x1="0" y1="68" x2="380" y2="68" stroke="#0f172a" strokeWidth="1" />
        <line x1="250" y1="32" x2="250" y2="102" stroke="#0f172a" strokeWidth="1" />
        <line x1="125" y1="68" x2="125" y2="102" stroke="#0f172a" strokeWidth="1" />

        <text x="10" y="21" fontFamily="monospace" fontSize="13" fontWeight="bold" fill="#0f172a">
          KRISHI ECOFARM X · SMART FARM CAD
        </text>
        <text x="10" y="54" fontFamily="sans-serif" fontSize="11.5" fontWeight="bold" fill="#0f766e">
          {meta.title}
        </text>
        <text x="260" y="48" fontFamily="monospace" fontSize="9.5" fill="#475569">
          DWG NO.
        </text>
        <text x="260" y="62" fontFamily="monospace" fontSize="13" fontWeight="bold" fill="#0f172a">
          {meta.code}
        </text>

        <text x="10" y="82" fontFamily="monospace" fontSize="8.5" fill="#475569">
          SCALE / UNITS
        </text>
        <text x="10" y="95" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#0f172a">
          {meta.scale}
        </text>

        <text x="133" y="82" fontFamily="monospace" fontSize="8.5" fill="#475569">
          STATUS
        </text>
        <text x="133" y="95" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#b45309">
          PRELIMINARY EST.
        </text>

        <text x="260" y="82" fontFamily="monospace" fontSize="8.5" fill="#475569">
          VALIDATION
        </text>
        <text x="260" y="95" fontFamily="monospace" fontSize="9" fill="#334155">
          SITE VERIFY REQ.
        </text>
      </g>

      {/* Bottom-Left Engineering Notice */}
      <text x="34" y="706" fontFamily="monospace" fontSize="9.5" fill="#475569">
        ALL DIMENSIONS IN METERS (PRELIMINARY CONCEPTUAL ESTIMATES) · DO NOT SCALE DIRECTLY FOR CONSTRUCTION WITHOUT SITE STAMP.
      </text>
    </g>
  );
}

// Reusable CAD Dimension Line
function DimLine({
  x1,
  y1,
  x2,
  y2,
  label,
  offset = 0,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  offset?: number;
}) {
  const isHoriz = Math.abs(y2 - y1) < 2;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return (
    <g stroke="#334155" strokeWidth="1" fill="#0f172a">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {isHoriz ? (
        <>
          <line x1={x1} y1={y1 - 5} x2={x1} y2={y1 + 5} />
          <line x1={x2} y1={y2 - 5} x2={x2} y2={y2 + 5} />
          <rect x={mx - 42} y={my - 9 + offset} width="84" height="16" fill="#ffffff" stroke="none" />
          <text
            x={mx}
            y={my + 3 + offset}
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="10.5"
            fontWeight="bold"
            stroke="none"
          >
            {label}
          </text>
        </>
      ) : (
        <>
          <line x1={x1 - 5} y1={y1} x2={x1 + 5} y2={y1} />
          <line x1={x2 - 5} y1={y2} x2={x2 + 5} y2={y2} />
          <rect x={mx - 36 + offset} y={my - 8} width="72" height="16" fill="#ffffff" stroke="none" />
          <text
            x={mx + offset}
            y={my + 4}
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="10.5"
            fontWeight="bold"
            stroke="none"
          >
            {label}
          </text>
        </>
      )}
    </g>
  );
}

// =========================================================================
// DRAWING A — TOP VIEW / MASTER FARM PLAN (24.0 m × 16.0 m)
// =========================================================================
function DrawingA() {
  // Mapping meters: X ∈ [-12, +12] → px [110, 950] (scale 35 px/m)
  //                 Z ∈ [-8, +8]  → px [80, 640]  (scale 35 px/m)
  const sx = (mX: number) => 530 + mX * 35;
  const sz = (mZ: number) => 340 + mZ * 35;

  return (
    <g>
      {/* Subtle 2m grid */}
      {Array.from({ length: 13 }).map((_, i) => {
        const x = sx(-12 + i * 2);
        return <line key={`gx-${i}`} x1={x} y1={sz(-8)} x2={x} y2={sz(8)} stroke="#e2e8f0" strokeWidth="0.7" />;
      })}
      {Array.from({ length: 9 }).map((_, i) => {
        const y = sz(-8 + i * 2);
        return <line key={`gz-${i}`} x1={sx(-12)} y1={y} x2={sx(12)} y2={y} stroke="#e2e8f0" strokeWidth="0.7" />;
      })}

      {/* Outer Farm Footprint 24.0 m × 16.0 m */}
      <rect
        x={sx(-12)}
        y={sz(-8)}
        width={24 * 35}
        height={16 * 35}
        fill="#f8fafc"
        fillOpacity="0.45"
        stroke="#0f172a"
        strokeWidth="2"
      />

      {/* North Utility & Renewable Strip */}
      <rect
        x={sx(-11.6)}
        y={sz(-7.6)}
        width={23.2 * 35}
        height={3.2 * 35}
        fill="#f1f5f9"
        stroke="#94a3b8"
        strokeDasharray="5 3"
      />
      <text x={sx(-11.4)} y={sz(-7.2)} fontFamily="monospace" fontSize="10" fill="#475569" fontWeight="bold">
        NORTH UTILITY & RENEWABLE STRIP (ZERO CROP SHADING ZONE)
      </text>

      {/* SW-01 Solar PV Canopy */}
      <rect
        x={sx(-8.6)}
        y={sz(-7.25)}
        width={7.2 * 35}
        height={2.7 * 35}
        fill="#dbeafe"
        stroke="#1d4ed8"
        strokeWidth="1.6"
      />
      {[1, 2, 3, 4, 5].map((i) => (
        <line
          key={`pv-${i}`}
          x1={sx(-8.6 + i * 1.2)}
          y1={sz(-7.25)}
          x2={sx(-8.6 + i * 1.2)}
          y2={sz(-4.55)}
          stroke="#1d4ed8"
          strokeWidth="0.8"
        />
      ))}
      <text x={sx(-5.0)} y={sz(-6.1)} textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="bold" fill="#1e3a8a">
        SW-01 · 6-PANEL SOLAR PV (2.4 kWp)
      </text>
      <text x={sx(-5.0)} y={sz(-5.55)} textAnchor="middle" fontFamily="monospace" fontSize="9" fill="#1e40af">
        15° SOUTH TILT + RAIN CATCHMENT ROOF
      </text>

      {/* SW-04 Cistern (dashed beneath canopy) */}
      <circle cx={sx(-6.8)} cy={sz(-5.8)} r={1.05 * 35} fill="none" stroke="#0369a1" strokeWidth="1.6" strokeDasharray="4 2" />
      <text x={sx(-6.8)} y={sz(-5.0)} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fill="#0369a1" fontWeight="bold">
        SW-04 CISTERN
      </text>

      {/* SW-05/06 Filters + Pump */}
      <rect x={sx(-4.4)} y={sz(-6.25)} width={1.65 * 35} height={0.95 * 35} fill="#ccfbf1" stroke="#0f766e" strokeWidth="1.2" />
      <text x={sx(-3.6)} y={sz(-5.7)} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fill="#115e59" fontWeight="bold">
        SW-05/06
      </text>

      {/* SW-08 Battery & MPPT Cabinet */}
      <rect x={sx(-2.4)} y={sz(-6.5)} width={1.0 * 35} height={0.6 * 35} fill="#fef3c7" stroke="#b45309" strokeWidth="1.2" />
      <text x={sx(-1.9)} y={sz(-6.12)} textAnchor="middle" fontFamily="monospace" fontSize="8" fill="#92400e" fontWeight="bold">
        SW-08
      </text>

      {/* SW-07 Elevated Gravity Buffer Tank */}
      <rect x={sx(-0.9)} y={sz(-6.8)} width={1.6 * 35} height={1.6 * 35} fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.4" />
      <circle cx={sx(-0.1)} cy={sz(-6.0)} r={0.68 * 35} fill="#bae6fd" stroke="#0369a1" strokeWidth="1.4" />
      <text x={sx(-0.1)} y={sz(-5.95)} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="bold" fill="#0c4a6e">
        SW-07
      </text>
      <text x={sx(-0.1)} y={sz(-5.6)} textAnchor="middle" fontFamily="monospace" fontSize="7.5" fill="#0c4a6e">
        2000L GRAV
      </text>

      {/* SW-09 Drainage Sump */}
      <rect x={sx(1.7)} y={sz(-6.8)} width={1.2 * 35} height={1.2 * 35} fill="#fef9c3" stroke="#ca8a04" strokeWidth="1.3" />
      <text x={sx(2.3)} y={sz(-6.25)} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fontWeight="bold" fill="#854d0e">
        SW-09
      </text>
      <text x={sx(2.3)} y={sz(-5.9)} textAnchor="middle" fontFamily="monospace" fontSize="7.5" fill="#854d0e">
        TEST SUMP
      </text>

      {/* EC-01 3-Bay Compost Station */}
      <rect x={sx(4.3)} y={sz(-6.8)} width={3.75 * 35} height={1.35 * 35} fill="#ecfccb" stroke="#4d7c0f" strokeWidth="1.4" />
      <line x1={sx(5.55)} y1={sz(-6.8)} x2={sx(5.55)} y2={sz(-5.45)} stroke="#4d7c0f" strokeWidth="1" />
      <line x1={sx(6.8)} y1={sz(-6.8)} x2={sx(6.8)} y2={sz(-5.45)} stroke="#4d7c0f" strokeWidth="1" />
      <text x={sx(6.18)} y={sz(-6.05)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#365314">
        EC-01 · 3-BAY COMPOST
      </text>

      {/* EC-02 Nursery / Polyhouse */}
      <rect x={sx(8.9)} y={sz(-7.15)} width={2.4 * 35} height={2.7 * 35} fill="#dcfce7" stroke="#15803d" strokeWidth="1.5" />
      <text x={sx(10.1)} y={sz(-5.9)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#14532d">
        EC-02
      </text>
      <text x={sx(10.1)} y={sz(-5.5)} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fill="#166534">
        POLYHOUSE
      </text>

      {/* 4 Modular Raised Crop Beds Z1–Z4 + Drip Laterals */}
      {[
        { id: 'Z1', z: -2.1, label: 'BED Z1 · LEAFY GREENS (14.0m × 1.45m) + DUAL DRIP' },
        { id: 'Z2', z: -0.05, label: 'BED Z2 · FRUITING CROPS (14.0m × 1.45m) + DUAL DRIP' },
        { id: 'Z3', z: 2.0, label: 'BED Z3 · NITROGEN LEGUMES (14.0m × 1.45m) + DUAL DRIP' },
        { id: 'Z4', z: 4.05, label: 'BED Z4 · ROOT & MARIGOLD INTERCROP + DUAL DRIP' },
      ].map((b, i) => (
        <g key={b.id}>
          <rect
            x={sx(-7.5)}
            y={sz(b.z - 0.725)}
            width={14.0 * 35}
            height={1.45 * 35}
            fill="#d9f99d"
            fillOpacity="0.6"
            stroke="#3f6212"
            strokeWidth="1.5"
          />
          {/* Dual drip lines */}
          <line x1={sx(-7.4)} y1={sz(b.z - 0.34)} x2={sx(6.4)} y2={sz(b.z - 0.34)} stroke="#0284c7" strokeWidth="1" strokeDasharray="4 2" />
          <line x1={sx(-7.4)} y1={sz(b.z + 0.34)} x2={sx(6.4)} y2={sz(b.z + 0.34)} stroke="#0284c7" strokeWidth="1" strokeDasharray="4 2" />
          <text x={sx(-0.5)} y={sz(b.z + 0.08)} textAnchor="middle" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#1a2e05">
            {b.label}
          </text>
          {/* Soil Moisture Sensor SN-01 */}
          <circle cx={sx(2.4 - i * 0.6)} cy={sz(b.z)} r="5" fill="#0f766e" stroke="#ffffff" strokeWidth="1" />
        </g>
      ))}

      {/* Western Sub-Main Drip Header */}
      <line x1={sx(-7.85)} y1={sz(-5.6)} x2={sx(-7.85)} y2={sz(4.05)} stroke="#0284c7" strokeWidth="2.5" />
      <line x1={sx(-0.1)} y1={sz(-5.6)} x2={sx(-7.85)} y2={sz(-5.6)} stroke="#0284c7" strokeWidth="2.5" />

      {/* EcoRail AquaMotion Outer Guide Rails & 6 Columns (Outside Beds) */}
      <line x1={sx(-9.2)} y1={sz(-3.8)} x2={sx(9.2)} y2={sz(-3.8)} stroke="#0f766e" strokeWidth="3.5" />
      <line x1={sx(-9.2)} y1={sz(5.8)} x2={sx(9.2)} y2={sz(5.8)} stroke="#0f766e" strokeWidth="3.5" />
      {[-9.0, 0.0, 9.0].map((cx) =>
        [-3.8, 5.8].map((cz) => (
          <rect
            key={`col-${cx}-${cz}`}
            x={sx(cx) - 6}
            y={sz(cz) - 6}
            width="12"
            height="12"
            fill="#0f172a"
            stroke="#f59e0b"
            strokeWidth="1.5"
          />
        ))
      )}

      {/* Moving EcoRail Truss Bridge shown at X = -2.2 m */}
      <rect
        x={sx(-2.2) - 8}
        y={sz(-3.95)}
        width="16"
        height={9.9 * 35}
        fill="#0d9488"
        fillOpacity="0.35"
        stroke="#0f766e"
        strokeWidth="2"
      />
      <text
        x={sx(-2.2) + 14}
        y={sz(-3.2)}
        fontFamily="monospace"
        fontSize="9.5"
        fontWeight="bold"
        fill="#0f766e"
      >
        ER-04 ECORAIL BRIDGE (9.6 m SPAN)
      </text>

      {/* East Smart Controller CT-01 & Weather Mast */}
      <rect x={sx(9.45)} y={sz(-0.55)} width={0.75 * 35} height={0.75 * 35} fill="#fee2e2" stroke="#b91c1c" strokeWidth="1.6" />
      <text x={sx(9.85)} y={sz(-0.9)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#991b1b">
        CT-01 CONTROLLER
      </text>

      <circle cx={sx(10.2)} cy={sz(3.2)} r="12" fill="#fef3c7" stroke="#b45309" strokeWidth="1.6" />
      <text x={sx(10.2)} y={sz(3.85)} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="bold" fill="#92400e">
        WEATHER MAST
      </text>

      {/* South Native Pollinator Border */}
      <rect x={sx(-9.5)} y={sz(6.4)} width={18.0 * 35} height={0.9 * 35} fill="#fce7f3" stroke="#be185d" strokeWidth="1.3" />
      <text x={sx(-0.5)} y={sz(6.95)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#9d174d">
        SOUTH NATIVE POLLINATOR BIODIVERSITY BORDER (18.0 m × 0.9 m)
      </text>

      {/* Primary Overall Dimensions */}
      <DimLine x1={sx(-12)} y1={sz(-8) - 24} x2={sx(12)} y2={sz(-8) - 24} label="24.00 m" />
      <DimLine x1={sx(-12) - 34} y1={sz(-8)} x2={sx(-12) - 34} y2={sz(8)} label="16.00 m" />
      <DimLine x1={sx(-9.2)} y1={sz(8) + 22} x2={sx(9.2)} y2={sz(8) + 22} label="18.40 m RAIL" />

      {/* North Arrow (Top-Right inside border) */}
      <g transform="translate(1038, 84)">
        <circle cx="0" cy="0" r="24" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
        <polygon points="0,-19 7,6 0,0 -7,6" fill="#0f172a" />
        <text x="0" y="20" textAnchor="middle" fontFamily="monospace" fontSize="11" fontWeight="bold" fill="#0f172a">
          N
        </text>
      </g>

      {/* Scale Bar */}
      <g transform="translate(46, 658)">
        <text x="0" y="-6" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#0f172a">
          GRAPHIC SCALE (METERS)
        </text>
        <rect x="0" y="0" width="70" height="8" fill="#0f172a" />
        <rect x="70" y="0" width="70" height="8" fill="#ffffff" stroke="#0f172a" />
        <rect x="140" y="0" width="70" height="8" fill="#0f172a" />
        <text x="0" y="20" fontFamily="monospace" fontSize="9" fill="#0f172a">0</text>
        <text x="66" y="20" fontFamily="monospace" fontSize="9" fill="#0f172a">2m</text>
        <text x="136" y="20" fontFamily="monospace" fontSize="9" fill="#0f172a">4m</text>
        <text x="206" y="20" fontFamily="monospace" fontSize="9" fill="#0f172a">6m</text>
      </g>
    </g>
  );
}

// =========================================================================
// DRAWING B — SOUTH FRONT ELEVATION (East–West 24.0 m)
// =========================================================================
function DrawingB() {
  // X ∈ [-12, +12] → [100, 1012] (38 px/m); Y ∈ [0, 5.5] → [545, 160] (70 px/m)
  const sx = (mX: number) => 556 + mX * 38;
  const sy = (mY: number) => 545 - mY * 70;

  return (
    <g>
      {/* Ground Datum Line GL 0.00 */}
      <line x1="60" y1={sy(0)} x2="1060" y2={sy(0)} stroke="#0f172a" strokeWidth="2.4" />
      <text x="66" y={sy(0) + 16} fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#334155">
        DATUM EL. 0.00 m (PERMEABLE GRAVEL GRADE)
      </text>

      {/* Background North Strip Structures (Dashed / Lighter) */}
      {/* Solar PV Canopy */}
      <line x1={sx(-8.6)} y1={sy(3.15)} x2={sx(-1.4)} y2={sy(3.15)} stroke="#1d4ed8" strokeWidth="3" />
      <rect x={sx(-8.6)} y={sy(3.15)} width={7.2 * 38} height={0.6 * 70} fill="#dbeafe" fillOpacity="0.65" stroke="#1d4ed8" strokeWidth="1.2" />
      <line x1={sx(-8.2)} y1={sy(0)} x2={sx(-8.2)} y2={sy(2.55)} stroke="#64748b" strokeWidth="3" />
      <line x1={sx(-1.8)} y1={sy(0)} x2={sx(-1.8)} y2={sy(2.55)} stroke="#64748b" strokeWidth="3" />
      <text x={sx(-5.0)} y={sy(3.32)} textAnchor="middle" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#1e3a8a">
        SW-01 SOLAR PV CANOPY (NORTH STRIP · EL. 2.55–3.18 m)
      </text>

      {/* Elevated Gravity Buffer Tank SW-07 */}
      <rect x={sx(-0.8)} y={sy(2.55)} width={1.4 * 38} height={2.55 * 70} fill="none" stroke="#64748b" strokeWidth="1.8" />
      <line x1={sx(-0.8)} y1={sy(0)} x2={sx(0.6)} y2={sy(2.55)} stroke="#94a3b8" strokeWidth="1.2" />
      <line x1={sx(0.6)} y1={sy(0)} x2={sx(-0.8)} y2={sy(2.55)} stroke="#94a3b8" strokeWidth="1.2" />
      <rect x={sx(-0.78)} y={sy(4.02)} width={1.36 * 38} height={1.45 * 70} rx="4" fill="#bae6fd" stroke="#0369a1" strokeWidth="1.6" />
      <text x={sx(-0.1)} y={sy(4.22)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#0369a1">
        SW-07 · 2,000 L GRAVITY TANK (EL. 4.02 m)
      </text>

      {/* Nursery Polyhouse EC-02 on North-East */}
      <path
        d={`M ${sx(8.9)} ${sy(0)} L ${sx(8.9)} ${sy(1.6)} A ${1.2 * 38} ${1.2 * 70} 0 0 1 ${sx(11.3)} ${sy(1.6)} L ${sx(11.3)} ${sy(0)} Z`}
        fill="#dcfce7"
        fillOpacity="0.6"
        stroke="#15803d"
        strokeWidth="1.4"
      />
      <text x={sx(10.1)} y={sy(2.95)} textAnchor="middle" fontFamily="monospace" fontSize="9" fill="#166534" fontWeight="bold">
        EC-02 NURSERY
      </text>

      {/* Foreground Raised Crop Bed Profile */}
      <rect x={sx(-7.5)} y={sy(0.32)} width={14.0 * 38} height={0.32 * 70} fill="#d6b38c" stroke="#78350f" strokeWidth="1.5" />
      {/* Crop Canopy Silhouette */}
      <path
        d={`M ${sx(-7.3)} ${sy(0.32)} Q ${sx(-5.5)} ${sy(0.9)} ${sx(-3.5)} ${sy(0.65)} T ${sx(0.5)} ${sy(0.85)} T ${sx(4.5)} ${sy(0.75)} L ${sx(6.3)} ${sy(0.32)} Z`}
        fill="#86efac"
        fillOpacity="0.65"
        stroke="#166534"
        strokeWidth="1.1"
      />

      {/* EcoRail AquaMotion Support Columns ER-01 (X = -9, 0, +9) */}
      {[-9.0, 0.0, 9.0].map((cx) => (
        <g key={`elev-col-${cx}`}>
          <rect x={sx(cx) - 9} y={sy(0.24)} width="18" height={0.24 * 70} fill="#cbd5e1" stroke="#334155" strokeWidth="1.3" />
          <rect x={sx(cx) - 4} y={sy(2.25)} width="8" height={(2.25 - 0.24) * 70} fill="#94a3b8" stroke="#0f172a" strokeWidth="1.4" />
        </g>
      ))}

      {/* Overhead Guide Rail ER-02 */}
      <rect x={sx(-9.2)} y={sy(2.32)} width={18.4 * 38} height={0.14 * 70} fill="#0f766e" stroke="#0f172a" strokeWidth="1.4" />

      {/* Moving End-Truck Carriage & Warren Truss Profile at X = -2.2 */}
      <rect x={sx(-2.8)} y={sy(2.58)} width={1.2 * 38} height={0.26 * 70} fill="#0d9488" stroke="#0f172a" strokeWidth="1.5" />
      <rect x={sx(-2.45)} y={sy(2.94)} width={0.5 * 38} height={0.36 * 70} fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.4" />
      {/* Suspended Solenoid Nozzle */}
      <line x1={sx(-2.2)} y1={sy(2.25)} x2={sx(-2.2)} y2={sy(1.88)} stroke="#0f172a" strokeWidth="2.2" />
      <polygon points={`${sx(-2.2)},${sy(1.86)} ${sx(-2.65)},${sy(0.65)} ${sx(-1.75)},${sy(0.65)}`} fill="#38bdf8" fillOpacity="0.3" stroke="#0284c7" strokeDasharray="3 2" />
      <text x={sx(-2.2)} y={sy(3.06)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#0f766e">
        ER-03/04 CARRIAGE & TRUSS
      </text>

      {/* East Smart Controller CT-01 & Weather Mast */}
      <rect x={sx(9.55)} y={sy(1.62)} width={0.55 * 38} height={1.62 * 70} fill="#f1f5f9" stroke="#0f172a" strokeWidth="1.5" />
      <circle cx={sx(9.82)} cy={sy(1.08)} r="4" fill="#dc2626" />
      <text x={sx(9.82)} y={sy(1.78)} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="bold" fill="#991b1b">
        CT-01
      </text>
      <line x1={sx(10.6)} y1={sy(0)} x2={sx(10.6)} y2={sy(3.2)} stroke="#0f172a" strokeWidth="2.2" />
      <line x1={sx(10.2)} y1={sy(2.75)} x2={sx(11.0)} y2={sy(2.75)} stroke="#0f172a" strokeWidth="1.8" />
      <text x={sx(10.6)} y={sy(3.38)} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="bold" fill="#92400e">
        MAST 3.2m
      </text>

      {/* Elevation Dimensions */}
      <DimLine x1={sx(-9.2)} y1={sy(0) + 40} x2={sx(9.2)} y2={sy(0) + 40} label="18.40 m RAIL SPAN" />
      <DimLine x1={sx(-9.0)} y1={sy(0) + 64} x2={sx(0.0)} y2={sy(0) + 64} label="9.00 m BAY" />
      <DimLine x1={sx(0.0)} y1={sy(0) + 64} x2={sx(9.0)} y2={sy(0) + 64} label="9.00 m BAY" />
      <DimLine x1={sx(-10.6)} y1={sy(0)} x2={sx(-10.6)} y2={sy(2.15)} label="2.15 m CLR" />
      <DimLine x1={sx(-11.4)} y1={sy(0)} x2={sx(-11.4)} y2={sy(3.18)} label="3.18 m PV" />
    </g>
  );
}

// =========================================================================
// DRAWING C — WEST SIDE ELEVATION (North–South 16.0 m)
// =========================================================================
function DrawingC() {
  // Z ∈ [-8, +8] → [130, 994] (54 px/m); Y ∈ [0, 5.0] → [545, 195] (70 px/m)
  const sz = (mZ: number) => 562 + mZ * 54;
  const sy = (mY: number) => 545 - mY * 70;

  return (
    <g>
      <line x1="70" y1={sy(0)} x2="1050" y2={sy(0)} stroke="#0f172a" strokeWidth="2.4" />
      <text x="80" y={sy(0) + 18} fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#334155">
        NORTH (LEFT) ←─────────── 16.00 m SITE SECTION ───────────→ SOUTH (RIGHT)
      </text>

      {/* Solar PV 15° Tilted Canopy + Gutter + Cistern */}
      <line x1={sz(-7.25)} y1={sy(3.18)} x2={sz(-4.55)} y2={sy(2.55)} stroke="#1d4ed8" strokeWidth="5" />
      <line x1={sz(-7.05)} y1={sy(0)} x2={sz(-7.05)} y2={sy(3.1)} stroke="#475569" strokeWidth="3.2" />
      <line x1={sz(-4.75)} y1={sy(0)} x2={sz(-4.75)} y2={sy(2.55)} stroke="#475569" strokeWidth="3.2" />
      {/* Gutter & First-Flush */}
      <circle cx={sz(-4.5)} cy={sy(2.52)} r="5" fill="#0284c7" />
      <rect x={sz(-5.15)} y={sy(1.68)} width="14" height={1.68 * 70} fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.2" />
      {/* 6,900 L Cistern */}
      <rect x={sz(-6.85)} y={sy(2.04)} width={2.1 * 54} height={1.92 * 70} rx="4" fill="#1e3a4c" fillOpacity="0.22" stroke="#0369a1" strokeWidth="1.8" />
      <text x={sz(-5.8)} y={sy(3.45)} textAnchor="middle" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#1e3a8a">
        SW-01 PV 15° SOUTH TILT
      </text>
      <text x={sz(-5.8)} y={sy(1.1)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#0c4a6e">
        SW-04 CISTERN (6,900 L)
      </text>

      {/* EcoRail North & South Outer Support Columns (Z = -3.8 & Z = +5.8) */}
      {[-3.8, 5.8].map((cz) => (
        <g key={`side-col-${cz}`}>
          <rect x={sz(cz) - 11} y={sy(0.24)} width="22" height={0.24 * 70} fill="#cbd5e1" stroke="#334155" strokeWidth="1.4" />
          <rect x={sz(cz) - 5} y={sy(2.25)} width="10" height={(2.25 - 0.24) * 70} fill="#94a3b8" stroke="#0f172a" strokeWidth="1.5" />
          {/* Guide rail section */}
          <rect x={sz(cz) - 8} y={sy(2.34)} width="16" height="12" fill="#0f766e" stroke="#0f172a" strokeWidth="1.3" />
        </g>
      ))}

      {/* Drag-chain trough on North side */}
      <rect x={sz(-4.08)} y={sy(2.34)} width="14" height="10" fill="#334155" />
      <text x={sz(-4.1)} y={sy(2.58)} textAnchor="end" fontFamily="monospace" fontSize="8.5" fontWeight="bold" fill="#334155">
        ER-08 DRAG-CHAIN
      </text>

      {/* Warren Truss Crossbeam Spanning 9.6 m */}
      <line x1={sz(-3.9)} y1={sy(2.49)} x2={sz(5.9)} y2={sy(2.49)} stroke="#0f172a" strokeWidth="2.4" />
      <line x1={sz(-3.9)} y1={sy(2.83)} x2={sz(5.9)} y2={sy(2.83)} stroke="#0f172a" strokeWidth="2.4" />
      {Array.from({ length: 10 }).map((_, i) => {
        const z0 = -3.8 + i * 0.96;
        const zMid = z0 + 0.48;
        const z1 = z0 + 0.96;
        return (
          <g key={`truss-${i}`} stroke="#475569" strokeWidth="1.3">
            <line x1={sz(z0)} y1={sy(2.49)} x2={sz(zMid)} y2={sy(2.83)} />
            <line x1={sz(zMid)} y1={sy(2.83)} x2={sz(z1)} y2={sy(2.49)} />
          </g>
        );
      })}
      <text x={sz(1.0)} y={sy(3.04)} textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="bold" fill="#0f766e">
        ER-04 ALUMINUM WARREN TRUSS CROSSBEAM (9.60 m CLEAR SPAN)
      </text>

      {/* Stainless Irrigation Manifold ER-06 + 4 Bed Outlets ER-07 */}
      <line x1={sz(-3.7)} y1={sy(2.29)} x2={sz(4.5)} y2={sy(2.29)} stroke="#0284c7" strokeWidth="2.8" />
      {[
        { id: 'Z1', z: -2.1 },
        { id: 'Z2', z: -0.05 },
        { id: 'Z3', z: 2.0 },
        { id: 'Z4', z: 4.05 },
      ].map((bed) => (
        <g key={`side-bed-${bed.id}`}>
          {/* Raised bed end-section */}
          <rect
            x={sz(bed.z - 0.725)}
            y={sy(0.32)}
            width={1.45 * 54}
            height={0.32 * 70}
            fill="#d6b38c"
            stroke="#78350f"
            strokeWidth="1.5"
          />
          <rect
            x={sz(bed.z - 0.65)}
            y={sy(0.62)}
            width={1.3 * 54}
            height={0.3 * 70}
            rx="6"
            fill="#86efac"
            stroke="#166534"
            strokeWidth="1"
          />
          <text x={sz(bed.z)} y={sy(0.11)} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#451a03">
            {bed.id}
          </text>
          {/* Solenoid & Drop Nozzle directly over bed */}
          <rect x={sz(bed.z) - 6} y={sy(2.25)} width="12" height="12" fill="#d97706" stroke="#0f172a" />
          <line x1={sz(bed.z)} y1={sy(2.1)} x2={sz(bed.z)} y2={sy(1.88)} stroke="#0f172a" strokeWidth="2" />
          <polygon
            points={`${sz(bed.z)},${sy(1.86)} ${sz(bed.z - 0.55)},${sy(0.62)} ${sz(bed.z + 0.55)},${sy(0.62)}`}
            fill="#38bdf8"
            fillOpacity="0.22"
            stroke="#0284c7"
            strokeDasharray="3 2"
          />
        </g>
      ))}

      {/* South Pollinator Strip */}
      <rect x={sz(6.4)} y={sy(0.18)} width={0.9 * 54} height={0.18 * 70} fill="#fbcfe8" stroke="#be185d" strokeWidth="1.3" />
      <text x={sz(6.85)} y={sy(0.42)} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fontWeight="bold" fill="#9d174d">
        POLLINATOR
      </text>

      {/* Dimensions */}
      <DimLine x1={sz(-3.8)} y1={sy(0) + 46} x2={sz(5.8)} y2={sy(0) + 46} label="9.60 m BRIDGE SPAN" />
      <DimLine x1={sz(-7.6)} y1={sy(0) + 46} x2={sz(-3.8)} y2={sy(0) + 46} label="3.80 m NORTH STRIP" />
      <DimLine x1={sz(6.6)} y1={sy(0)} x2={sz(6.6)} y2={sy(2.25)} label="2.25 m RAIL" offset={32} />
    </g>
  );
}

// =========================================================================
// DRAWING D — CROP BED & OUTER FOOTING CROSS-SECTION DETAIL (1 : 20)
// =========================================================================
function DrawingD() {
  return (
    <g>
      {/* Title Banner */}
      <text x="50" y="62" fontFamily="monospace" fontSize="13" fontWeight="bold" fill="#0f172a">
        SECTION D-D · RAISED TIMBER CROP BED, DUAL DRIP PROFILE, MOISTURE PROBE & OUTER ECORAIL PIER
      </text>

      {/* Subgrade & Native Soil */}
      <rect x="60" y="470" width="990" height="110" fill="#e7e0d3" stroke="#78716c" strokeWidth="1.2" />
      <text x="80" y="545" fontFamily="monospace" fontSize="11" fill="#57534e" fontWeight="bold">
        UNDISTURBED COMPACTED SUBGRADE / NATURAL INFILTRATION LAYER
      </text>

      {/* Left Permeable Crushed Gravel Walkway (0.60 m) */}
      <rect x="70" y="438" width="180" height="32" fill="#d6d3d1" stroke="#57534e" strokeWidth="1.4" />
      <text x="160" y="458" textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#292524">
        PERMEABLE GRAVEL PATH
      </text>

      {/* Raised Hardwood Bed (1.45 m wide × 0.32 m tall) */}
      {/* Left & Right Timber Walls */}
      <rect x="250" y="290" width="28" height="180" fill="#a16207" fillOpacity="0.65" stroke="#451a03" strokeWidth="2" />
      <rect x="710" y="290" width="28" height="180" fill="#a16207" fillOpacity="0.65" stroke="#451a03" strokeWidth="2" />

      {/* Drainage Gravel Base inside bed */}
      <rect x="278" y="432" width="432" height="38" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
      <text x="494" y="455" textAnchor="middle" fontFamily="monospace" fontSize="9.5" fill="#334155">
        COARSE GRAVEL AERATION & DRAINAGE LAYER (60 mm)
      </text>

      {/* Compost-Amended Loamy Root-Zone Soil */}
      <rect x="278" y="318" width="432" height="114" fill="#7c5434" fillOpacity="0.48" stroke="#5c3a21" strokeWidth="1.2" />
      <text x="494" y="395" textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="bold" fill="#451a03">
        COMPOST-AMENDED LOAMY ROOT ZONE (240 mm)
      </text>

      {/* Organic Straw Mulch Top Layer */}
      <rect x="278" y="294" width="432" height="24" fill="#fde047" fillOpacity="0.55" stroke="#a16207" strokeWidth="1.2" />
      <text x="494" y="310" textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#713f12">
        ORGANIC STRAW MULCH LAYER (40 mm · EVAPORATION BARRIER)
      </text>

      {/* Dual 16 mm UV-HDPE Drip Laterals + Root-Zone Wetting Bulbs */}
      {[386, 602].map((dx, i) => (
        <g key={`drip-${i}`}>
          {/* Moisture wetting bulb */}
          <ellipse cx={dx} cy="364" rx="68" ry="48" fill="#0ea5e9" fillOpacity="0.22" stroke="#0284c7" strokeDasharray="4 3" />
          {/* 16 mm Drip Pipe */}
          <circle cx={dx} cy="290" r="10" fill="#1e293b" stroke="#0284c7" strokeWidth="2.2" />
          {/* Plant stem & foliage */}
          <line x1={dx} y1="294" x2={dx} y2="185" stroke="#15803d" strokeWidth="3.2" />
          <ellipse cx={dx - 22} cy="222" rx="26" ry="12" fill="#4ade80" stroke="#166534" />
          <ellipse cx={dx + 22} cy="208" rx="26" ry="12" fill="#4ade80" stroke="#166534" />
          <ellipse cx={dx} cy="176" rx="24" ry="18" fill="#22c55e" stroke="#166534" />
        </g>
      ))}

      {/* Soil Moisture Sensor Probe SN-01 at 15 cm Root Depth */}
      <rect x="484" y="236" width="24" height="32" rx="3" fill="#0f766e" stroke="#0f172a" strokeWidth="1.4" />
      <line x1="492" y1="268" x2="492" y2="378" stroke="#334155" strokeWidth="3" />
      <line x1="500" y1="268" x2="500" y2="378" stroke="#334155" strokeWidth="3" />
      <line x1="508" y1="248" x2="565" y2="165" stroke="#0f766e" strokeWidth="1.1" />
      <text x="570" y="160" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#0f766e">
        SN-01 CAPACITIVE SOIL MOISTURE PROBE
      </text>
      <text x="570" y="174" fontFamily="monospace" fontSize="9" fill="#334155">
        INSTALLED AT 150 mm ROOT DEPTH · IP67 CONDUIT
      </text>

      {/* Right Permeable Walkway & Outer EcoRail Precast Pier Footing */}
      <rect x="738" y="438" width="120" height="32" fill="#d6d3d1" stroke="#57534e" strokeWidth="1.4" />
      {/* Precast Pier Footing (Strictly Outside Crop Bed) */}
      <rect x="858" y="380" width="136" height="128" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
      <rect x="884" y="366" width="84" height="14" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.5" />
      <rect x="908" y="120" width="36" height="246" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.8" />
      <text x="926" y="106" textAnchor="middle" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#0f172a">
        ER-01 OUTER COLUMN
      </text>
      <text x="926" y="446" textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#1e293b">
        PRECAST PIER
      </text>
      <text x="926" y="460" textAnchor="middle" fontFamily="monospace" fontSize="8.5" fill="#334155">
        420 × 420 mm
      </text>

      {/* Dimensions */}
      <DimLine x1={250} y1={130} x2={738} y2={130} label="1.45 m BED WIDTH" />
      <DimLine x1={738} y1={130} x2={858} y2={130} label="0.60 m PATH" />
      <DimLine x1={212} y1={290} x2={212} y2={470} label="0.32 m" offset={-26} />
    </g>
  );
}

// =========================================================================
// DRAWING E — WATER CONSERVATION, FILTRATION & HYBRID IRRIGATION P&ID
// =========================================================================
function DrawingE() {
  const BoxNode = ({
    x,
    y,
    w,
    h,
    id,
    title,
    sub,
    fill,
    stroke,
  }: {
    x: number;
    y: number;
    w: number;
    h: number;
    id: string;
    title: string;
    sub: string;
    fill: string;
    stroke: string;
  }) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="6" fill={fill} stroke={stroke} strokeWidth="1.8" />
      <text x={x + 10} y={y + 18} fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill={stroke}>
        {id}
      </text>
      <text x={x + 10} y={y + 35} fontFamily="sans-serif" fontSize="11.5" fontWeight="bold" fill="#0f172a">
        {title}
      </text>
      <text x={x + 10} y={y + 51} fontFamily="monospace" fontSize="9" fill="#334155">
        {sub}
      </text>
    </g>
  );

  return (
    <g>
      <defs>
        <marker id="arrowBlue" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
          <path d="M0,0 L0,6 L9,3 z" fill="#0284c7" />
        </marker>
        <marker id="arrowWarn" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
          <path d="M0,0 L0,6 L9,3 z" fill="#b45309" />
        </marker>
      </defs>

      <text x="48" y="60" fontFamily="monospace" fontSize="13" fontWeight="bold" fill="#0f172a">
        PROCESS & INSTRUMENTATION DIAGRAM (P&ID) · RAINWATER HARVESTING, FILTRATION & HYBRID IRRIGATION
      </text>

      {/* Row 1: Rainwater Capture Chain */}
      <BoxNode x={50} y={96} w={200} h={68} id="SW-01" title="Solar PV Catchment Roof" sub="~19.4 m² · 15° South Tilt" fill="#eff6ff" stroke="#1d4ed8" />
      <BoxNode x={295} y={96} w={195} h={68} id="SW-02" title="Gutter + 1mm Leaf Screen" sub="Galvanized Half-Round" fill="#e0f2fe" stroke="#0369a1" />
      <BoxNode x={535} y={96} w={205} h={68} id="SW-03" title="First-Flush Diverter" sub="50 L Dust-Wash Reject" fill="#e0f2fe" stroke="#0369a1" />
      <BoxNode x={785} y={96} w={265} h={68} id="SW-04 + SN-06" title="Opaque Rainwater Cistern" sub="~6,900 L HDPE · Ultrasonic Level" fill="#bae6fd" stroke="#0c4a6e" />

      <line x1="250" y1="130" x2="293" y2="130" stroke="#0284c7" strokeWidth="2.4" markerEnd="url(#arrowBlue)" />
      <line x1="490" y1="130" x2="533" y2="130" stroke="#0284c7" strokeWidth="2.4" markerEnd="url(#arrowBlue)" />
      <line x1="740" y1="130" x2="783" y2="130" stroke="#0284c7" strokeWidth="2.4" markerEnd="url(#arrowBlue)" />

      {/* Row 2: Dual-Stage Filtration + Solar Pump + Elevated Gravity Tank */}
      <BoxNode x={785} y={226} w={265} h={68} id="SW-05A" title="Stage 1: Spin-Down Filter" sub="80-Mesh SS Sediment Flush" fill="#ccfbf1" stroke="#0f766e" />
      <BoxNode x={485} y={226} w={250} h={68} id="SW-05B + SN-07/08" title="Stage 2: 120-Mesh Disc Filter" sub="Inline Flow Meter + Pressure" fill="#ccfbf1" stroke="#0f766e" />
      <BoxNode x={240} y={226} w={200} h={68} id="SW-06" title="24 V Solar DC Pump" sub="~350 W · Dry-Run Cutoff" fill="#fef3c7" stroke="#b45309" />
      <BoxNode x={50} y={226} w={150} h={68} id="SW-07" title="Gravity Tank" sub="2,000 L @ 2.6 m H" fill="#bae6fd" stroke="#0369a1" />

      <line x1="917" y1="164" x2="917" y2="224" stroke="#0284c7" strokeWidth="2.4" markerEnd="url(#arrowBlue)" />
      <line x1="785" y1="260" x2="737" y2="260" stroke="#0284c7" strokeWidth="2.4" markerEnd="url(#arrowBlue)" />
      <line x1="485" y1="260" x2="442" y2="260" stroke="#0284c7" strokeWidth="2.4" markerEnd="url(#arrowBlue)" />
      <line x1="240" y1="260" x2="202" y2="260" stroke="#0284c7" strokeWidth="2.4" markerEnd="url(#arrowBlue)" />

      {/* Row 3: Hybrid Irrigation Split */}
      <BoxNode x={50} y={366} w={420} h={108} id="PRIMARY MODE (80–90% VOLUME)" title="Gravity-Fed Root-Zone Drip Network (Beds Z1–Z4)" sub="4× 24 V NC Solenoids (SV-1..4) · 16 mm PC Laterals under Mulch" fill="#dcfce7" stroke="#15803d" />
      <text x="60" y="454" fontFamily="monospace" fontSize="9.5" fill="#166534">
        ZERO PUMP POWER DURING GRAVITY DRIP · LOW EVAPORATION LOSS
      </text>

      <BoxNode x={520} y={366} w={530} h={108} id="SECONDARY MODE (TARGETED SUPPLEMENTARY)" title="EcoRail AquaMotion Overhead Selective Manifold (ER-06/07)" sub="Pressurized by SW-06 via Flexible EPDM Drag-Chain · 4× NC Zone Nozzles" fill="#ecfeff" stroke="#0e7490" />
      <text x="530" y="454" fontFamily="monospace" fontSize="9.5" fill="#991b1b" fontWeight="bold">
        STRICT RULE: WATER / MICRO-MISTING ONLY · NEVER CONFIGURED FOR PESTICIDES
      </text>

      <line x1="125" y1="294" x2="125" y2="364" stroke="#0284c7" strokeWidth="2.6" markerEnd="url(#arrowBlue)" />
      <path d="M 340 294 L 340 330 L 620 330 L 620 364" fill="none" stroke="#0e7490" strokeWidth="2.2" strokeDasharray="6 3" markerEnd="url(#arrowBlue)" />

      {/* Row 4: Isolated Drainage Recovery Sump (Explicit Safety Separation) */}
      <rect x="50" y="514" width="620" height="84" rx="6" fill="#fefce8" stroke="#ca8a04" strokeWidth="1.8" strokeDasharray="6 3" />
      <text x="64" y="536" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#854d0e">
        SW-09 · OPTIONAL BED DRAINAGE & STORMWATER RECOVERY SUMP (ISOLATED LOOP)
      </text>
      <text x="64" y="556" fontFamily="sans-serif" fontSize="11" fill="#713f12">
        Collects excess bed percolation solely into a covered sampling basin.
      </text>
      <text x="64" y="576" fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill="#b91c1c">
        SAFETY ISOLATION: REQUIRES EC, pH & MICROBIAL TESTING + TREATMENT BEFORE ANY REUSE.
      </text>
      <line x1="250" y1="474" x2="250" y2="512" stroke="#b45309" strokeWidth="1.8" strokeDasharray="4 3" markerEnd="url(#arrowWarn)" />
    </g>
  );
}

// =========================================================================
// DRAWING F — SOLAR RENEWABLE ENERGY & 24 V DC ELECTRICAL SLD
// =========================================================================
function DrawingF() {
  const EBox = ({
    x,
    y,
    w,
    h,
    tag,
    title,
    spec,
    fill,
    stroke,
  }: {
    x: number;
    y: number;
    w: number;
    h: number;
    tag: string;
    title: string;
    spec: string;
    fill: string;
    stroke: string;
  }) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="6" fill={fill} stroke={stroke} strokeWidth="1.8" />
      <text x={x + 10} y={y + 18} fontFamily="monospace" fontSize="9.5" fontWeight="bold" fill={stroke}>
        {tag}
      </text>
      <text x={x + 10} y={y + 36} fontFamily="sans-serif" fontSize="11.5" fontWeight="bold" fill="#0f172a">
        {title}
      </text>
      <text x={x + 10} y={y + 52} fontFamily="monospace" fontSize="9" fill="#334155">
        {spec}
      </text>
    </g>
  );

  return (
    <g>
      <defs>
        <marker id="arrowAmber" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
          <path d="M0,0 L0,6 L9,3 z" fill="#d97706" />
        </marker>
      </defs>

      <text x="48" y="60" fontFamily="monospace" fontSize="13" fontWeight="bold" fill="#0f172a">
        ELECTRICAL SINGLE-LINE DIAGRAM (24 V DC OFF-GRID MICROGRID · PRELIMINARY SIZING)
      </text>

      {/* Main Power Spine */}
      <EBox x={50} y={102} w={210} h={70} tag="SW-01 · GENERATION" title="6× 400 Wp Solar PV" spec="~2.4 kWp Est. · 2S3P String" fill="#eff6ff" stroke="#1d4ed8" />
      <EBox x={300} y={102} w={180} h={70} tag="DC PROTECTION" title="PV Isolator & SPD" spec="Type-2 Surge + Fuse" fill="#fef3c7" stroke="#b45309" />
      <EBox x={520} y={102} w={215} h={70} tag="SW-08A · POWER MGMT" title="60 A MPPT Controller" spec="24 V Bus · Auto Tracking" fill="#fef3c7" stroke="#d97706" />
      <EBox x={775} y={102} w={275} h={70} tag="SW-08B · STORAGE" title="LiFePO4 Battery Bank" spec="24 V 200 Ah (~5.1 kWh) + BMS" fill="#dcfce7" stroke="#15803d" />

      <line x1="260" y1="137" x2="298" y2="137" stroke="#d97706" strokeWidth="2.8" markerEnd="url(#arrowAmber)" />
      <line x1="480" y1="137" x2="518" y2="137" stroke="#d97706" strokeWidth="2.8" markerEnd="url(#arrowAmber)" />
      <line x1="735" y1="137" x2="773" y2="137" stroke="#d97706" strokeWidth="2.8" markerEnd="url(#arrowAmber)" />

      {/* Main 24 V DC Distribution Bus + Safety Interlock */}
      <rect x="50" y="236" width="1000" height="44" rx="4" fill="#1e293b" />
      <text x="550" y="263" textAnchor="middle" fontFamily="monospace" fontSize="12" fontWeight="bold" fill="#fbbf24">
        REGULATED 24 V DC PROTECTED BUS · MAIN DC MCBs + EARTH GROUNDING ROD
      </text>
      <line x1="912" y1="172" x2="912" y2="234" stroke="#d97706" strokeWidth="2.8" markerEnd="url(#arrowAmber)" />

      {/* Hardware Safety Interlock Box */}
      <rect x="330" y="314" width="440" height="58" rx="6" fill="#fee2e2" stroke="#dc2626" strokeWidth="2" />
      <text x="550" y="336" textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="bold" fill="#991b1b">
        HARDWARE SAFETY RELAY · RED MUSHROOM E-STOP + AUTO/MANUAL KEY SWITCH
      </text>
      <text x="550" y="356" textAnchor="middle" fontFamily="monospace" fontSize="9.5" fill="#7f1d1d">
        HARD-WIRED COIL CUTOFF (INDEPENDENT OF MCU/FIRMWARE) · ALL VALVES FAIL-CLOSED
      </text>
      <line x1="550" y1="280" x2="550" y2="312" stroke="#dc2626" strokeWidth="2.4" />

      {/* 4 Load Branches */}
      <EBox x={50} y={422} w={225} h={84} tag="LOAD 1 · ALWAYS-ON" title="Smart Controller & 9 Sensors" spec="~18 W avg (~432 Wh/day est.)" fill="#f1f5f9" stroke="#334155" />
      <EBox x={305} y={422} w={225} h={84} tag="LOAD 2 · PUMPING" title="Solar Water Pump SW-06" spec="~350 W peak (~525 Wh/day)" fill="#e0f2fe" stroke="#0369a1" />
      <EBox x={560} y={422} w={230} h={84} tag="LOAD 3 · ROBOTICS" title="EcoRail BLDC Drive ER-05" spec="~180 W peak (~160 Wh/day)" fill="#ccfbf1" stroke="#0f766e" />
      <EBox x={820} y={422} w={230} h={84} tag="LOAD 4 · ACTUATORS" title="8× 24 V NC Solenoid Valves" spec="4× Drip + 4× EcoRail (~10 W ea)" fill="#fef9c3" stroke="#a16207" />

      {/* Load 1 bypasses E-stop so HMI & Telemetry stay readable during E-stop */}
      <line x1="162" y1="280" x2="162" y2="420" stroke="#334155" strokeWidth="2.2" markerEnd="url(#arrowAmber)" />
      {/* Actuators routed through hardware safety relay */}
      <path d="M 417 372 L 417 420" stroke="#dc2626" strokeWidth="2.2" markerEnd="url(#arrowAmber)" />
      <path d="M 675 372 L 675 420" stroke="#dc2626" strokeWidth="2.2" markerEnd="url(#arrowAmber)" />
      <path d="M 770 344 L 935 344 L 935 420" fill="none" stroke="#dc2626" strokeWidth="2.2" markerEnd="url(#arrowAmber)" />

      {/* Preliminary Energy Budget Footnote */}
      <rect x="50" y="534" width="635" height="62" rx="6" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.2" />
      <text x="64" y="556" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#0f172a">
        PRELIMINARY DAILY ENERGY BALANCE (ILLUSTRATIVE ESTIMATE)
      </text>
      <text x="64" y="578" fontFamily="monospace" fontSize="9.5" fill="#334155">
        Total Load ≈ 1.12 kWh/day · PV Yield ≈ 8.5–10.5 kWh/day · Autonomy ≈ 3+ Cloudy Days
      </text>
    </g>
  );
}

// =========================================================================
// DRAWING G — 9-SENSOR NETWORK LAYOUT & COMMUNICATION TOPOLOGY
// =========================================================================
function DrawingG() {
  const SNode = ({
    x,
    y,
    code,
    name,
    loc,
    bus,
    color,
  }: {
    x: number;
    y: number;
    code: string;
    name: string;
    loc: string;
    bus: string;
    color: string;
  }) => (
    <g>
      <rect x={x} y={y} width="265" height="52" rx="5" fill="#ffffff" stroke={color} strokeWidth="1.6" />
      <rect x={x} y={y} width="58" height="52" rx="4" fill={color} />
      <text x={x + 29} y={y + 30} textAnchor="middle" fontFamily="monospace" fontSize="11" fontWeight="bold" fill="#ffffff">
        {code}
      </text>
      <text x={x + 68} y={y + 21} fontFamily="sans-serif" fontSize="11" fontWeight="bold" fill="#0f172a">
        {name}
      </text>
      <text x={x + 68} y={y + 37} fontFamily="monospace" fontSize="8.8" fill="#475569">
        {loc} · {bus}
      </text>
    </g>
  );

  return (
    <g>
      <text x="48" y="60" fontFamily="monospace" fontSize="13" fontWeight="bold" fill="#0f172a">
        9-SENSOR AGRICULTURAL MONITORING NETWORK & CLOSED-LOOP TELEMETRY TOPOLOGY
      </text>

      {/* Left Column: Root-Zone & Hydraulic Sensors (5 groups) */}
      <SNode x={50} y={92} code="SN-01" name="Soil Moisture Probes (×4)" loc="Beds Z1–Z4 (15cm)" bus="RS-485" color="#0f766e" />
      <SNode x={50} y={160} code="SN-02" name="Soil Temperature Probes (×2)" loc="Beds Z1 & Z3" bus="1-Wire/IP67" color="#0f766e" />
      <SNode x={50} y={228} code="SN-06" name="Tank Ultrasonic Level" loc="Cistern SW-04" bus="4–20 mA" color="#0369a1" />
      <SNode x={50} y={296} code="SN-07" name="Inline Water Flow Meter" loc="Filter Skid SW-05" bus="Pulse Hall" color="#0369a1" />
      <SNode x={50} y={364} code="SN-08" name="Water Pressure Transducer" loc="Header & EcoRail" bus="4–20 mA" color="#0369a1" />

      {/* Right Column: Weather Mast Sensors (4 groups) */}
      <SNode x={785} y={92} code="SN-03" name="Air Temperature Sensor" loc="Weather Mast (2.7m)" bus="Modbus" color="#b45309" />
      <SNode x={785} y={160} code="SN-04" name="Relative Humidity Sensor" loc="Radiation Shield" bus="Modbus" color="#b45309" />
      <SNode x={785} y={228} code="SN-05" name="Tipping-Bucket Rain Sensor" loc="Mast Cross-Arm" bus="Dry Contact" color="#b45309" />
      <SNode x={785} y={296} code="SN-09" name="Ambient Light / PAR Sensor" loc="Mast Apex (3.2m)" bus="0–5 V / RS485" color="#b45309" />

      {/* Central Smart Controller Hub CT-01 */}
      <rect x="385" y="138" width="330" height="236" rx="10" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.2" />
      <rect x="385" y="138" width="330" height="36" rx="8" fill="#0f172a" />
      <text x="550" y="161" textAnchor="middle" fontFamily="monospace" fontSize="11.5" fontWeight="bold" fill="#ffffff">
        CT-01 · CENTRAL IP65 SMART CONTROLLER
      </text>
      <text x="402" y="198" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#0f766e">
        1. INGESTION & VALIDATION
      </text>
      <text x="402" y="214" fontFamily="sans-serif" fontSize="10.5" fill="#334155">
        Samples all 9 sensor types · Flags out-of-range faults
      </text>
      <text x="402" y="242" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#0369a1">
        2. AGRONOMIC DECISION ENGINE
      </text>
      <text x="402" y="258" fontFamily="sans-serif" fontSize="10.5" fill="#334155">
        Zone threshold VWC + PAR ET + Rain Lockout (SN-05)
      </text>
      <text x="402" y="286" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#b45309">
        3. HYDRAULIC & DRY-RUN GUARD
      </text>
      <text x="402" y="302" fontFamily="sans-serif" fontSize="10.5" fill="#334155">
        Stops pump on low cistern (SN-06) or leak/clog (SN-07/08)
      </text>
      <text x="402" y="330" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#b91c1c">
        4. FAIL-CLOSED & MANUAL OVERRIDE
      </text>
      <text x="402" y="346" fontFamily="sans-serif" fontSize="10.5" fill="#334155">
        Physical Auto/Manual + Red E-Stop · Safe stop on comm loss
      </text>

      {/* Signal lines from sensors into CT-01 */}
      {[118, 186, 254, 322, 390].map((ly, idx) => (
        <path
          key={`lbus-${idx}`}
          d={`M 315 ${ly} L 350 ${ly} L 350 ${Math.min(340, Math.max(180, ly))} L 385 ${Math.min(340, Math.max(180, ly))}`}
          fill="none"
          stroke="#0f766e"
          strokeWidth="1.6"
        />
      ))}
      {[118, 186, 254, 322].map((ry, idx) => (
        <path
          key={`rbus-${idx}`}
          d={`M 785 ${ry} L 750 ${ry} L 750 ${Math.min(340, Math.max(180, ry))} L 715 ${Math.min(340, Math.max(180, ry))}`}
          fill="none"
          stroke="#b45309"
          strokeWidth="1.6"
        />
      ))}

      {/* Output Command Bus at Bottom */}
      <rect x="50" y="454" width="305" height="66" rx="6" fill="#dcfce7" stroke="#15803d" strokeWidth="1.6" />
      <text x="64" y="476" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#14532d">
        OUTPUT A · PRIMARY DRIP SOLENOIDS
      </text>
      <text x="64" y="496" fontFamily="sans-serif" fontSize="10.5" fill="#166534">
        Independent 24 V NC valves SV-1..SV-4 (Beds Z1–Z4)
      </text>

      <rect x="392" y="454" width="316" height="66" rx="6" fill="#ecfeff" stroke="#0e7490" strokeWidth="1.6" />
      <text x="406" y="476" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#155e75">
        OUTPUT B · ECORAIL AQUAMOTION GANTRY
      </text>
      <text x="406" y="496" fontFamily="sans-serif" fontSize="10.5" fill="#164e63">
        RS-485 position target + zone nozzle relays (ER-05/07)
      </text>

      <rect x="745" y="454" width="305" height="66" rx="6" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="1.6" />
      <text x="759" y="476" fontFamily="monospace" fontSize="10" fontWeight="bold" fill="#1e3a8a">
        OUTPUT C · LOCAL HMI & TELEMETRY
      </text>
      <text x="759" y="496" fontFamily="sans-serif" fontSize="10.5" fill="#1e40af">
        7" Sunlight HMI + Krishi Rakshak dashboard logs
      </text>

      <line x1="550" y1="374" x2="550" y2="454" stroke="#0f172a" strokeWidth="2" />
      <path d="M 550 416 L 202 416 L 202 454" fill="none" stroke="#15803d" strokeWidth="2" />
      <path d="M 550 416 L 897 416 L 897 454" fill="none" stroke="#1d4ed8" strokeWidth="2" />
    </g>
  );
}

export function EcoFarmXDrawings2D() {
  const [activeKey, setActiveKey] = useState<DrawingKey>('A');
  const svgRef = useRef<SVGSVGElement | null>(null);

  const activeMeta = DRAWINGS_LIST.find((d) => d.key === activeKey) || DRAWINGS_LIST[0];

  const downloadCurrentSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svg);
    if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
      source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + source], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `krishi-ecofarm-x-${activeMeta.code.toLowerCase()}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div className="space-y-4">
      {/* Drawing Selector & Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {DRAWINGS_LIST.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setActiveKey(d.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
                activeKey === d.key
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {d.shortTitle}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={downloadCurrentSvg}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download {activeMeta.code}.svg</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF Sheet</span>
          </button>
        </div>
      </div>

      {/* Active Sheet Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h3 className="text-base font-bold text-slate-900">{activeMeta.title}</h3>
          <p className="text-xs text-slate-600">{activeMeta.subtitle}</p>
        </div>
        <div className="text-xs font-mono text-slate-600 tabular-nums">
          {activeMeta.code} · {activeMeta.scale} · Vector SVG (1120 × 740)
        </div>
      </div>

      {/* Crisp Vector Engineering Sheet */}
      <div className="bg-white border border-slate-300 rounded-xl p-2 sm:p-4 shadow-sm overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox="0 0 1120 740"
          className="w-full h-auto min-w-[780px] block"
          role="img"
          aria-label={activeMeta.title}
        >
          <SheetFrame meta={activeMeta}>
            {activeKey === 'A' && <DrawingA />}
            {activeKey === 'B' && <DrawingB />}
            {activeKey === 'C' && <DrawingC />}
            {activeKey === 'D' && <DrawingD />}
            {activeKey === 'E' && <DrawingE />}
            {activeKey === 'F' && <DrawingF />}
            {activeKey === 'G' && <DrawingG />}
          </SheetFrame>
        </svg>
      </div>
    </div>
  );
}
