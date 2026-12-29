(function (global) {
  'use strict';

  const Luthier = (global.Luthier = global.Luthier || {});

  Luthier.CONFIG = {
    // Logical reference coordinate space (16:9 widescreen interior)
    WORLD_WIDTH: 1440,
    WORLD_HEIGHT: 810,

    // Safe camera pan limits beyond visible crop (gentle diorama parallax)
    PAN_MAX_X: 90,
    PAN_MAX_Y: 36,

    // Periscope sight radius in screen CSS pixels
    PERISCOPE_RADIUS: 112,

    // Phase 2: Controllable G1419 Prism Stalk configuration
    PRISM: {
      // Positioned in mid-room between the two benches with clear optical sightlines
      pivotX: 816,
      pivotY: 368,
      baseY: 668,
      // Incoming afternoon sunbeam origin at the arched mullioned window
      sourceX: 332,
      sourceY: 222,
      // Default starting orientation index (0..7 => 0°..315° in 45° steps)
      initialStep: 1,
      stepDegrees: 45,
      // Optical targets the reflected beam can illuminate & lock onto
      targets: [
        { id: 'guitar', name: 'Guitar Soundhole', x: 478, y: 514, radius: 48 },
        { id: 'violin_mold', name: 'Violin-in-Mold', x: 1035, y: 514, radius: 52 },
        { id: 'blueprints', name: 'G1419 Blueprints', x: 745, y: 202, radius: 62 },
        { id: 'hanging_violins', name: 'Seasoning Rail', x: 1016, y: 215, radius: 70 },
        { id: 'periscope', name: 'Bench Periscope', x: 1188, y: 422, radius: 44 }
      ]
    },

    // Phase 3: Slowly patrolling workshop sentry
    SENTRY: {
      startX: 410,
      minX: 330,
      maxX: 1220,
      y: 458,
      speed: 58, // slow, readable patrol speed (world px/sec)
      radius: 26
    },

    // Phase 3: Bench obstacles that block optical beams
    OBSTACLES: [
      { id: 'lamp_housing', name: 'Pendant Lamp Shade', x: 458, y: 248, w: 80, h: 32 },
      { id: 'bench_stack', name: 'Seasoned Tonewood Stack', x: 690, y: 458, w: 58, h: 46 },
      { id: 'brush_crock', name: 'Ceramic Brush Crock', x: 1256, y: 454, w: 38, h: 58 }
    ],

    // Phase 4: Finalized single safe optical corridor across the primary workbench
    SAFE_CORRIDORS: [
      {
        id: 'corridor_west',
        name: 'Primary Bench Safe Corridor',
        x1: 816, y1: 368,
        x2: 478, y2: 514,
        targetId: 'guitar'
      }
    ],

    // Phase 5: Level 2 - Split-Lane Workshop configuration
    LEVELS: {
      1: {
        id: 1,
        name: 'Acoustic Workshop',
        subtitle: 'Level 1 — Acoustic Workshop',
        objectiveText: 'Objective: Steer beam through Safe Corridor to Guitar Soundhole (←/→)'
      },
      2: {
        id: 2,
        name: 'Split-Lane Workshop',
        subtitle: 'Level 2 — Split-Lane Workshop',
        objectiveText: 'Level 2: Navigate Dual-Lane Sentries & Obstacles through Safe Corridors (←/→)',
        sentries: [
          { startX: 420, minX: 340, maxX: 1080, y: 288, speed: 64, radius: 24, dir: 1 },
          { startX: 1060, minX: 380, maxX: 1180, y: 526, speed: 72, radius: 26, dir: -1 }
        ],
        obstacles: [
          { id: 'lane_divider_left', name: 'Central Timber Partition', x: 520, y: 342, w: 150, h: 28 },
          { id: 'lane_divider_right', name: 'Clamp Rack Divider', x: 960, y: 392, w: 165, h: 28 },
          { id: 'upper_crate', name: 'Spruce Billet Crate', x: 590, y: 245, w: 54, h: 48 },
          { id: 'lower_crate', name: 'Walnut Workbench Block', x: 725, y: 505, w: 58, h: 46 },
          { id: 'east_stack', name: 'Varnish & Tool Stack', x: 1210, y: 454, w: 48, h: 58 }
        ],
        corridors: [
          {
            id: 'corridor_upper_lane',
            name: 'Upper Lane Corridor',
            x1: 816, y1: 368,
            x2: 676, y2: 202,
            targetId: 'blueprints'
          },
          {
            id: 'corridor_lower_lane',
            name: 'Lower Lane Corridor',
            x1: 816, y1: 368,
            x2: 478, y2: 514,
            targetId: 'guitar'
          }
        ]
      },
      3: {
        id: 3,
        name: 'Thermal Distortion Chamber',
        subtitle: 'Level 3 — Thermal Distortion Chamber',
        objectiveText: 'Level 3: Switch Prism Positions (1/2/3) & navigate narrow thermal passages (←/→)',
        prismPositions: [
          { id: 'P1', label: 'West', x: 560, y: 368 },
          { id: 'P2', label: 'Center', x: 816, y: 368 },
          { id: 'P3', label: 'East', x: 1050, y: 368 }
        ],
        sentries: [
          { startX: 430, minX: 340, maxX: 620, y: 292, speed: 68, radius: 22, dir: 1 },
          { startX: 780, minX: 660, maxX: 910, y: 420, speed: 62, radius: 22, dir: -1 },
          { startX: 1120, minX: 950, maxX: 1220, y: 492, speed: 74, radius: 24, dir: -1 }
        ],
        obstacles: [
          { id: 'west_gate', name: 'Resin Baffle Gate', x: 460, y: 350, w: 36, h: 72, thermalSensitive: true, activePhase: 'expansion' },
          { id: 'center_narrow_top', name: 'Spruce Thermal Shutter', x: 740, y: 248, w: 42, h: 64, thermalSensitive: true },
          { id: 'moving_baffle', name: 'Moving Acoustic Baffle', x: 840, y: 290, w: 38, h: 46, moving: true, baseX: 840, ampX: 65, speed: 1.4 },
          { id: 'east_gate', name: 'Maple Chamber Divider', x: 960, y: 350, w: 36, h: 72, thermalSensitive: true, activePhase: 'contraction' }
        ],
        corridors: [
          { id: 'corridor_west_chamber', name: 'West Chamber Corridor', x1: 560, y1: 368, x2: 478, y2: 514, targetId: 'guitar' },
          { id: 'corridor_center_chamber', name: 'Central Chamber Corridor', x1: 816, y1: 368, x2: 745, y2: 202, targetId: 'blueprints' },
          { id: 'corridor_east_chamber', name: 'East Chamber Corridor', x1: 1050, y1: 368, x2: 1035, y2: 514, targetId: 'violin_mold' }
        ]
      },
      4: {
        id: 4,
        name: 'Dissonance & Sentry Network',
        subtitle: 'Level 4 — Dissonance & Sentry Network',
        objectiveText: 'Level 4: Navigate 4 Sections, 4 Sentries & Acoustic Strings (1-4 / ←/→)',
        prismPositions: [
          { id: 'P1', label: 'Sec I', x: 420, y: 368 },
          { id: 'P2', label: 'Sec II', x: 660, y: 368 },
          { id: 'P3', label: 'Sec III', x: 900, y: 368 },
          { id: 'P4', label: 'Sec IV', x: 1140, y: 368 }
        ],
        sentries: [
          { startX: 380, minX: 310, maxX: 500, y: 292, speed: 78, radius: 22, dir: 1, syncPeriod: 8, syncWindow: 2.2, syncOffset: 0 },
          { startX: 680, minX: 560, maxX: 770, y: 486, speed: 82, radius: 22, dir: -1, syncPeriod: 8, syncWindow: 2.2, syncOffset: 0 },
          { startX: 920, minX: 810, maxX: 1020, y: 292, speed: 84, radius: 22, dir: 1, syncPeriod: 8, syncWindow: 2.2, syncOffset: 0 },
          { startX: 1160, minX: 1060, maxX: 1260, y: 486, speed: 86, radius: 22, dir: -1, syncPeriod: 8, syncWindow: 2.2, syncOffset: 0 }
        ],
        obstacles: [
          { id: 'dissonance_gate_1', name: 'Dissonance Baffle I', x: 520, y: 340, w: 34, h: 76, thermalSensitive: true },
          { id: 'dissonance_gate_2', name: 'Moving Resonator', x: 780, y: 280, w: 36, h: 52, moving: true, baseX: 780, ampX: 55, speed: 1.6 },
          { id: 'dissonance_gate_3', name: 'Dissonance Baffle II', x: 1020, y: 340, w: 34, h: 76, thermalSensitive: true }
        ],
        corridors: [
          { id: 'corridor_s1', name: 'Section I Corridor', x1: 420, y1: 368, x2: 478, y2: 514, targetId: 'guitar' },
          { id: 'corridor_s2', name: 'Section II Corridor', x1: 660, y1: 368, x2: 745, y2: 202, targetId: 'blueprints' },
          { id: 'corridor_s3', name: 'Section III Corridor', x1: 900, y1: 368, x2: 1035, y2: 514, targetId: 'violin_mold' },
          { id: 'corridor_s4', name: 'Section IV Corridor', x1: 1140, y1: 368, x2: 1188, y2: 422, targetId: 'periscope' }
        ],
        acousticStrings: [
          { x1: 320, y1: 230, x2: 530, y2: 560, freq: 110 },
          { x1: 610, y1: 560, x2: 830, y2: 230, freq: 146.8 },
          { x1: 880, y1: 230, x2: 1120, y2: 560, freq: 196 }
        ]
      },
      5: {
        id: 5,
        name: 'Grand Luthier Challenge',
        subtitle: 'Level 5 — Grand Luthier Challenge',
        objectiveText: 'Level 5: Master 5 Sections, Master Sentry & 90s Countdown (1-5 / ←/→)',
        timeLimit: 90,
        prismPositions: [
          { id: 'P1', label: 'Sec I', x: 380, y: 368 },
          { id: 'P2', label: 'Sec II', x: 585, y: 368 },
          { id: 'P3', label: 'Sec III', x: 790, y: 368 },
          { id: 'P4', label: 'Sec IV', x: 995, y: 368 },
          { id: 'P5', label: 'Sec V', x: 1200, y: 368 }
        ],
        sentries: [
          { startX: 350, minX: 290, maxX: 460, y: 290, speed: 80, radius: 20, dir: 1, syncPeriod: 8, syncWindow: 2.0, syncOffset: 0 },
          { startX: 600, minX: 500, maxX: 680, y: 490, speed: 84, radius: 20, dir: -1, syncPeriod: 8, syncWindow: 2.0, syncOffset: 0 },
          { startX: 800, minX: 700, maxX: 890, y: 290, speed: 96, radius: 26, dir: 1, syncPeriod: 8, syncWindow: 2.0, syncOffset: 0, isMaster: true },
          { startX: 1010, minX: 910, maxX: 1100, y: 490, speed: 88, radius: 20, dir: -1, syncPeriod: 8, syncWindow: 2.0, syncOffset: 0 },
          { startX: 1210, minX: 1120, maxX: 1300, y: 290, speed: 90, radius: 20, dir: 1, syncPeriod: 8, syncWindow: 2.0, syncOffset: 0 }
        ],
        obstacles: [
          { id: 'grand_gate_1', name: 'Grand Spruce Gate I', x: 470, y: 335, w: 30, h: 74, thermalSensitive: true, activePhase: 'expansion' },
          { id: 'grand_moving_1', name: 'Oscillating Bridge', x: 690, y: 275, w: 32, h: 48, moving: true, baseX: 690, ampX: 48, speed: 1.7 },
          { id: 'grand_gate_2', name: 'Grand Maple Gate II', x: 895, y: 335, w: 30, h: 74, thermalSensitive: true, activePhase: 'contraction' },
          { id: 'grand_moving_2', name: 'Pendulum Baffle', x: 1105, y: 420, w: 32, h: 48, moving: true, baseX: 1105, ampX: 46, speed: 1.8 }
        ],
        corridors: [
          { id: 'corridor_g1', name: 'Section I Corridor', x1: 380, y1: 368, x2: 478, y2: 514, targetId: 'guitar' },
          { id: 'corridor_g2', name: 'Section II Corridor', x1: 585, y1: 368, x2: 745, y2: 202, targetId: 'blueprints' },
          { id: 'corridor_g3', name: 'Section III Corridor', x1: 790, y1: 368, x2: 1035, y2: 514, targetId: 'violin_mold' },
          { id: 'corridor_g4', name: 'Section IV Corridor', x1: 995, y1: 368, x2: 1188, y2: 422, targetId: 'periscope' },
          { id: 'corridor_g5', name: 'Section V Corridor', x1: 1200, y1: 368, x2: 1016, y2: 215, targetId: 'hanging_violins' }
        ],
        acousticStrings: [
          { x1: 300, y1: 225, x2: 490, y2: 565, freq: 110 },
          { x1: 530, y1: 565, x2: 720, y2: 225, freq: 146.8 },
          { x1: 760, y1: 225, x2: 960, y2: 565, freq: 196 },
          { x1: 1010, y1: 565, x2: 1240, y2: 225, freq: 246.9 }
        ]
      }
    },

    // Palette — warm aged spruce, walnut, lime plaster & antique brass
    PALETTE: {
      plasterLight: '#ead9bb',
      plasterMid: '#d4bd97',
      plasterShadow: '#9e815b',
      wainscot: '#5c3c24',
      wainscotDark: '#3f2715',
      wainscotTrim: '#7a5232',
      beamDark: '#301d11',
      beamMid: '#4c301d',
      floorLight: '#734b2d',
      floorMid: '#5a3820',
      floorDark: '#3d2413',
      benchTopLight: '#bf8c52',
      benchTopMid: '#9f6e39',
      benchTopDark: '#6e4721',
      benchApron: '#5c391c',
      brassBright: '#f2d084',
      brassMid: '#c99746',
      brassDark: '#7a561e',
      spruce: '#e7c58a',
      spruceWarm: '#d4a35d',
      varnishAmber: '#a84f1d',
      varnishDeep: '#6a280e',
      ebony: '#1e1917',
      parchment: '#f3e7ce',
      blueprintBlue: '#1f3e59',
      blueprintInk: '#d7e8f5',
      sunlight: '#ffefc2'
    },

    // Interactive hotspots in Level 1: Acoustic Workshop
    // Coordinates match the world geometry rendered in workshop.js
    HOTSPOTS: [
      {
        id: 'guitar',
        name: 'Parlor Acoustic Guitar',
        detail: 'Spruce soundboard · X-bracing ready for periscope check',
        kind: 'instrument',
        noteLabel: 'E3',
        notes: [164.81, 220.0, 293.66, 392.0, 493.88],
        x: 345, y: 465, w: 300, h: 120,
        xrayTitle: 'X-BRACING · 84% SYMMETRY'
      },
      {
        id: 'cello',
        name: 'Standing Concert Cello',
        detail: 'Aged European maple back · Deep warm resonance',
        kind: 'instrument',
        noteLabel: 'G2',
        notes: [98.0, 146.83, 220.0],
        x: 92, y: 380, w: 128, h: 315,
        xrayTitle: 'BASS BAR · TAPPED 98 Hz'
      },
      {
        id: 'periscope',
        name: 'G1419 Brass Periscope',
        detail: 'Articulated prism scope · Click to toggle optical sight',
        kind: 'tool',
        noteLabel: 'OPTIC',
        notes: [523.25, 659.25],
        x: 1140, y: 400, w: 100, h: 140,
        xrayTitle: 'PRISM 45° · 2.4x FOCUS'
      },
      {
        id: 'violin_mold',
        name: 'Violin-in-Mold',
        detail: 'Carved spruce plate clamped inside walnut garland mold',
        kind: 'instrument',
        noteLabel: 'A4',
        notes: [196.0, 293.66, 440.0, 659.25],
        x: 950, y: 462, w: 170, h: 108,
        xrayTitle: 'GRADUATION · 2.8 mm CENTER'
      },
      {
        id: 'hanging_violins',
        name: 'Seasoning Rail Instruments',
        detail: 'Hanging violins, mandolin & lute curing in sunlight',
        kind: 'instrument',
        noteLabel: 'D4',
        notes: [293.66, 440.0, 587.33],
        x: 840, y: 120, w: 360, h: 185,
        xrayTitle: 'HUMIDITY · 46% RH STABLE'
      },
      {
        id: 'blueprints',
        name: 'G1419 Acoustic Blueprints',
        detail: 'Soundboard thickness map & f-hole proportion chart',
        kind: 'info',
        noteLabel: 'SPEC',
        notes: [392.0, 523.25],
        x: 560, y: 116, w: 235, h: 170,
        xrayTitle: 'ARCHING · QUINTIC CURVE'
      },
      {
        id: 'tool_wall',
        name: 'Luthiery Tool Rack',
        detail: 'Gouges, brass calipers, finger planes & tuning forks',
        kind: 'tool',
        noteLabel: 'A440',
        notes: [440.0],
        x: 1200, y: 145, w: 190, h: 245,
        xrayTitle: 'FORK · A = 440.0 Hz'
      }
    ]
  };
})(window);
