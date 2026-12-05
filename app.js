const STORAGE_KEY = 'bmi_spectrum_stage_v9';

    // Exact linear calibration from shared ground floor (0 cm) to 220 cm
    const FLOOR_HEIGHT_PX = 44;
    const TOP_CARD_STRIP_PX = 96;
    const PX_PER_CM = 1.85; // 220 cm * 1.85 = 407 px -> 407 + 44 + 96 = 547 px (fits 540-580px stage cleanly)

    const SCALE_MIN = 14.0;
    const SCALE_MAX = 40.0;
    const SCALE_SPAN = SCALE_MAX - SCALE_MIN;
    const SPECTRUM_STEPS = 64;

    // Sex-specific body shapes: 3 for Male, 5 for Female
    // Each shape's multipliers are normalized around a volume-preserving average (~1.0)
    // so changing body shape alters proportions (waist/hip/shoulder balance) without fat/skinny mass distortion.
    const BODY_SHAPES = {
      male: {
        rectangle: {
          id: 'rectangle',
          label: 'Rectangle',
          hint: 'Straight shoulder-to-waist-to-hip alignment',
          shoulderMult: 0.98,
          chestMult: 0.98,
          waistMult: 1.04,
          hipMult: 0.98,
          limbMult: 0.98
        },
        inverted_triangle: {
          id: 'inverted_triangle',
          label: 'Inverted Triangle',
          hint: 'Broader shoulders & chest tapering to waist',
          shoulderMult: 1.14,
          chestMult: 1.06,
          waistMult: 0.88,
          hipMult: 0.92,
          limbMult: 1.04
        },
        oval: {
          id: 'oval',
          label: 'Oval',
          hint: 'Softer central torso & narrower shoulders',
          shoulderMult: 0.90,
          chestMult: 1.02,
          waistMult: 1.14,
          hipMult: 1.04,
          limbMult: 0.98
        }
      },
      female: {
        hourglass: {
          id: 'hourglass',
          label: 'Hourglass',
          hint: 'Balanced bust & hips with defined waist',
          shoulderMult: 1.00,
          bustMult: 1.05,
          waistMult: 0.84,
          hipMult: 1.06,
          limbMult: 0.98
        },
        pear: {
          id: 'pear',
          label: 'Pear',
          hint: 'Hips & thighs wider than shoulders & bust',
          shoulderMult: 0.90,
          bustMult: 0.90,
          waistMult: 0.96,
          hipMult: 1.15,
          limbMult: 1.03
        },
        inverted_triangle: {
          id: 'inverted_triangle',
          label: 'Inverted Triangle',
          hint: 'Broader shoulders/bust with slimmer hips',
          shoulderMult: 1.13,
          bustMult: 1.08,
          waistMult: 0.98,
          hipMult: 0.88,
          limbMult: 0.98
        },
        rectangle: {
          id: 'rectangle',
          label: 'Rectangle',
          hint: 'Even bust, waist & hip widths',
          shoulderMult: 1.00,
          bustMult: 0.98,
          waistMult: 1.05,
          hipMult: 0.99,
          limbMult: 0.98
        },
        apple: {
          id: 'apple',
          label: 'Apple',
          hint: 'Fuller midsection relative to hips & legs',
          shoulderMult: 1.02,
          bustMult: 1.05,
          waistMult: 1.18,
          hipMult: 0.94,
          limbMult: 0.99
        }
      }
    };

    function getShapeConfig(sex, shapeId) {
      const group = BODY_SHAPES[sex] || BODY_SHAPES.male;
      if (group[shapeId]) return group[shapeId];
      return Object.values(group)[0];
    }

    // 64-color RGB palette dividing BMI 14.0 to 40.0 into 64 equal intervals (0.40625 BMI each)
    const PALETTE_64 = (() => {
      const anchors = [
        { pos: 0.0000, rgb: [56, 189, 248] },   // BMI 14.0 - Sky blue
        { pos: 0.1731, rgb: [34, 211, 238] },   // BMI 18.5 - Cyan transition
        { pos: 0.2500, rgb: [16, 185, 129] },   // BMI 20.5 - Emerald green
        { pos: 0.3600, rgb: [101, 214, 68] },   // BMI 23.4 - Fresh green-lime
        { pos: 0.4231, rgb: [234, 208, 24] },   // BMI 25.0 - Warm gold-yellow
        { pos: 0.5200, rgb: [249, 158, 22] },   // BMI 27.5 - Amber-orange
        { pos: 0.6154, rgb: [244, 92, 44] },    // BMI 30.0 - Coral-red
        { pos: 0.8000, rgb: [225, 29, 72] },    // BMI 34.8 - Crimson rose
        { pos: 1.0000, rgb: [159, 18, 57] }     // BMI 40.0 - Deep burgundy-rose
      ];

      const smoothLerp = (a, b, t) => {
        const eased = 0.5 * (1 - Math.cos(Math.PI * t));
        return Math.round(a + (b - a) * eased);
      };

      const table = new Array(SPECTRUM_STEPS);
      for (let i = 0; i < SPECTRUM_STEPS; i++) {
        const u = (i + 0.5) / SPECTRUM_STEPS;
        let idx = 0;
        while (idx < anchors.length - 2 && u > anchors[idx + 1].pos) {
          idx++;
        }
        const a0 = anchors[idx];
        const a1 = anchors[idx + 1];
        const span = Math.max(1e-6, a1.pos - a0.pos);
        const t = Math.max(0, Math.min(1, (u - a0.pos) / span));

        const r = smoothLerp(a0.rgb[0], a1.rgb[0], t);
        const g = smoothLerp(a0.rgb[1], a1.rgb[1], t);
        const b = smoothLerp(a0.rgb[2], a1.rgb[2], t);

        const darkerR = Math.max(0, Math.round(r * 0.72));
        const darkerG = Math.max(0, Math.round(g * 0.72));
        const darkerB = Math.max(0, Math.round(b * 0.72));

        const bmiStart = SCALE_MIN + (i / SPECTRUM_STEPS) * SCALE_SPAN;
        const bmiEnd = SCALE_MIN + ((i + 1) / SPECTRUM_STEPS) * SCALE_SPAN;
        const stopPct = ((i + 0.5) / SPECTRUM_STEPS) * 100;

        table[i] = {
          index: i,
          r,
          g,
          b,
          rgbString: `rgb(${r}, ${g}, ${b})`,
          strokeRgbString: `rgb(${darkerR}, ${darkerG}, ${darkerB})`,
          bmiStart,
          bmiEnd,
          bmiMid: (bmiStart + bmiEnd) / 2,
          stopPct
        };
      }
      return table;
    })();

    function get64ColorEntryForBMI(bmi) {
      const pct = getSpectrumPercentage(bmi) / 100;
      const index = Math.max(0, Math.min(SPECTRUM_STEPS - 1, Math.floor(pct * SPECTRUM_STEPS)));
      return PALETTE_64[index];
    }

    function getFigureGradientStopsForBMI(bmi) {
      const baseEntry = get64ColorEntryForBMI(bmi);
      const centerIdx = baseEntry.index;
      const span = 5;
      const startIdx = Math.max(0, centerIdx - span);
      const endIdx = Math.min(SPECTRUM_STEPS - 1, centerIdx + span);
      const stops = [];
      for (let i = startIdx; i <= endIdx; i++) {
        const offsetPct = Math.round(((i - startIdx) / Math.max(1, endIdx - startIdx)) * 100);
        stops.push(`<stop offset="${offsetPct}%" stop-color="${PALETTE_64[i].rgbString}" />`);
      }
      return stops.join('\n');
    }

    function render64SpectrumBar() {
      const bar = document.getElementById('spectrum-64-bar');
      const hoverVal = document.getElementById('spectrum-hover-value');
      if (!bar) return;

      const stops = [
        `${PALETTE_64[0].rgbString} 0%`,
        ...PALETTE_64.map(c => `${c.rgbString} ${c.stopPct.toFixed(3)}%`),
        `${PALETTE_64[SPECTRUM_STEPS - 1].rgbString} 100%`
      ];
      bar.style.background = `linear-gradient(to right, ${stops.join(', ')})`;

      bar.addEventListener('pointermove', (e) => {
        const rect = bar.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const bmi = SCALE_MIN + ratio * SCALE_SPAN;
        const entry = get64ColorEntryForBMI(bmi);
        if (hoverVal) {
          hoverVal.innerHTML = `<span class="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1.5 border border-black/20" style="background:${entry.rgbString};"></span>BMI ${bmi.toFixed(1)} • Step ${entry.index + 1}/64 • ${entry.rgbString}`;
        }
      });

      bar.addEventListener('pointerleave', () => {
        if (hoverVal) hoverVal.textContent = '';
      });
    }

    const state = {
      heightUnit: 'cm',
      weightUnit: 'kg',
      editingId: null,
      draftSex: 'male',
      draftBodyShape: 'inverted_triangle',
      draftHeightCm: 179.0,
      draftWeightKg: 75.0,
      baselineId: null,
      isExpandedStage: false,
      profiles: []
    };

    const dragState = {
      activeId: null,
      startX: 0,
      initialXPct: 0,
      hasMoved: false
    };

    const els = {
      headerCounterText: document.getElementById('header-counter-text'),

      formPanelTitle: document.getElementById('form-panel-title'),
      formPanelSubtitle: document.getElementById('form-panel-subtitle'),
      formModeBadge: document.getElementById('form-mode-badge'),
      btnCancelEdit: document.getElementById('btn-cancel-edit'),
      profileLabelInput: document.getElementById('profile-label-input'),
      cardSexMale: document.getElementById('card-sex-male'),
      cardSexFemale: document.getElementById('card-sex-female'),
      bodyShapeGrid: document.getElementById('body-shape-grid'),
      bodyShapeHint: document.getElementById('body-shape-hint'),

      unitHeightCm: document.getElementById('unit-height-cm'),
      unitHeightFt: document.getElementById('unit-height-ft'),
      heightCmControls: document.getElementById('height-cm-controls'),
      heightFtControls: document.getElementById('height-ft-controls'),

      unitWeightKg: document.getElementById('unit-weight-kg'),
      unitWeightLbs: document.getElementById('unit-weight-lbs'),
      weightKgControls: document.getElementById('weight-kg-controls'),
      weightLbsControls: document.getElementById('weight-lbs-controls'),

      heightCmInput: document.getElementById('height-cm-input'),
      heightCmSlider: document.getElementById('height-cm-slider'),
      weightKgInput: document.getElementById('weight-kg-input'),
      weightKgSlider: document.getElementById('weight-kg-slider'),

      heightFtInput: document.getElementById('height-ft-input'),
      heightInInput: document.getElementById('height-in-input'),
      heightTotalInSlider: document.getElementById('height-total-in-slider'),
      weightLbsInput: document.getElementById('weight-lbs-input'),
      weightLbsSlider: document.getElementById('weight-lbs-slider'),

      formBmiPreview: document.getElementById('form-bmi-preview'),
      formCategoryBadge: document.getElementById('form-category-badge'),
      formCategoryDot: document.getElementById('form-category-dot'),
      formCategoryText: document.getElementById('form-category-text'),
      formHealthyRange: document.getElementById('form-healthy-range'),
      btnSpawnFigure: document.getElementById('btn-spawn-figure'),
      btnSpawnLabel: document.getElementById('btn-spawn-label'),

      stagePanelWrapper: document.getElementById('stage-panel-wrapper'),
      stageCountBadge: document.getElementById('stage-count-badge'),
      visualizerStage: document.getElementById('visualizer-stage'),
      stageTopCardsLayer: document.getElementById('stage-top-cards-layer'),
      stageRulerLines: document.getElementById('stage-ruler-lines'),
      stageEmptyOverlay: document.getElementById('stage-empty-overlay'),
      stageFiguresLayer: document.getElementById('stage-figures-layer'),
      stageProfilePills: document.getElementById('stage-profile-pills'),
      fullscreenLabel: document.getElementById('fullscreen-label'),

      baselineControlWrapper: document.getElementById('baseline-control-wrapper'),
      baselineSelect: document.getElementById('baseline-select'),
      spectrumMultiMarkers: document.getElementById('spectrum-multi-markers'),
      comparisonTableWrapper: document.getElementById('comparison-table-wrapper'),
      comparisonTableBody: document.getElementById('comparison-table-body'),
      tableEmptyNote: document.getElementById('table-empty-note'),
      toastContainer: document.getElementById('toast-container')
    };

    // =========================================================================
    // FULLSCREEN STAGE TOGGLE
    // =========================================================================
    function syncFullscreenUI() {
      const active = Boolean(document.fullscreenElement) || state.isExpandedStage;
      els.fullscreenLabel.textContent = active ? 'Exit Fullscreen' : 'Fullscreen';
      els.stagePanelWrapper.classList.toggle('stage-expanded-mode', active);
    }

    async function toggleStageFullscreen() {
      const el = els.stagePanelWrapper;
      const isNativeFs = Boolean(document.fullscreenElement);

      if (isNativeFs) {
        try { await document.exitFullscreen(); } catch (_) {}
        state.isExpandedStage = false;
        syncFullscreenUI();
        return;
      }

      if (state.isExpandedStage) {
        state.isExpandedStage = false;
        syncFullscreenUI();
        return;
      }

      if (el.requestFullscreen) {
        try {
          await el.requestFullscreen();
          state.isExpandedStage = true;
          syncFullscreenUI();
          return;
        } catch (_) {}
      }

      state.isExpandedStage = true;
      syncFullscreenUI();
    }

    document.addEventListener('fullscreenchange', () => {
      state.isExpandedStage = Boolean(document.fullscreenElement);
      syncFullscreenUI();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.isExpandedStage && !document.fullscreenElement) {
        state.isExpandedStage = false;
        syncFullscreenUI();
      }
    });

    // =========================================================================
    // PERSISTENCE
    // =========================================================================
    function saveStateToStorage() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          heightUnit: state.heightUnit,
          weightUnit: state.weightUnit,
          baselineId: state.baselineId,
          profiles: state.profiles
        }));
      } catch (_) {}
    }

    function loadStateFromStorage() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.profiles)) {
          state.heightUnit = parsed.heightUnit === 'ft' ? 'ft' : 'cm';
          state.weightUnit = parsed.weightUnit === 'lbs' ? 'lbs' : 'kg';
          state.profiles = parsed.profiles.map((p, idx) => {
            const sex = p.sex === 'female' ? 'female' : 'male';
            const shape = getShapeConfig(sex, p.bodyShape || p.bodyType);
            return {
              id: p.id || `prof_${Date.now()}_${idx}`,
              label: String(p.label || `Figure ${idx + 1}`),
              sex,
              bodyShape: shape.id,
              heightCm: Number(p.heightCm) || 175,
              weightKg: Number(p.weightKg) || 70,
              xPct: typeof p.xPct === 'number' ? clampXPct(p.xPct) : getEvenSlotXPct(idx, parsed.profiles.length)
            };
          });
          state.baselineId = parsed.baselineId || (state.profiles[0] ? state.profiles[0].id : null);
          return true;
        }
      } catch (_) {}
      return false;
    }

    // =========================================================================
    // CALCULATIONS & FORMATTING
    // =========================================================================
    function calculateBMI(weightKg, heightCm) {
      if (!heightCm || heightCm <= 0) return 0;
      const heightM = heightCm / 100;
      return weightKg / (heightM * heightM);
    }

    function getBMICategory(bmi) {
      if (bmi < 18.5) {
        return {
          name: 'Underweight',
          shortName: 'Underweight',
          badgeBg: 'bg-sky-50',
          badgeText: 'text-sky-700',
          badgeBorder: 'border-sky-200',
          dotColor: 'bg-sky-400'
        };
      } else if (bmi < 25.0) {
        return {
          name: 'Normal Weight',
          shortName: 'Normal',
          badgeBg: 'bg-emerald-50',
          badgeText: 'text-emerald-700',
          badgeBorder: 'border-emerald-200',
          dotColor: 'bg-emerald-500'
        };
      } else if (bmi < 30.0) {
        return {
          name: 'Overweight',
          shortName: 'Overweight',
          badgeBg: 'bg-amber-50',
          badgeText: 'text-amber-700',
          badgeBorder: 'border-amber-200',
          dotColor: 'bg-amber-400'
        };
      } else {
        return {
          name: 'Obese',
          shortName: 'Obese',
          badgeBg: 'bg-rose-50',
          badgeText: 'text-rose-700',
          badgeBorder: 'border-rose-200',
          dotColor: 'bg-rose-500'
        };
      }
    }

    function getSpectrumPercentage(bmi) {
      const clamped = Math.max(SCALE_MIN, Math.min(SCALE_MAX, bmi));
      return ((clamped - SCALE_MIN) / SCALE_SPAN) * 100;
    }

    // Exact linear pixel height from the floor (0 cm = 0 px above floor)
    function heightCmToStagePx(heightCm) {
      const clampedH = Math.max(40, Math.min(220, heightCm));
      return Math.round(clampedH * PX_PER_CM);
    }

    function clampXPct(xPct) {
      return Math.max(8, Math.min(92, xPct));
    }

    function getEvenSlotXPct(index, total) {
      if (total <= 1) return 50;
      const minX = 14;
      const maxX = 86;
      return minX + (index / (total - 1)) * (maxX - minX);
    }

    function findOpenSlotXPct() {
      const count = state.profiles.length;
      if (count === 0) return 50;
      if (count === 1) {
        return state.profiles[0].xPct < 50 ? 72 : 28;
      }
      const sorted = [...state.profiles].map(p => p.xPct).sort((a, b) => a - b);
      const candidates = [10, ...sorted, 90];
      let bestGap = 0;
      let bestPos = 50;
      for (let i = 0; i < candidates.length - 1; i++) {
        const gap = candidates[i + 1] - candidates[i];
        if (gap > bestGap) {
          bestGap = gap;
          bestPos = (candidates[i] + candidates[i + 1]) / 2;
        }
      }
      return clampXPct(bestPos);
    }

    function formatHeight(heightCm, hUnit = state.heightUnit) {
      if (hUnit === 'cm') {
        return `${Number(heightCm.toFixed(1))} cm`;
      }
      const totalInches = heightCm / 2.54;
      let feet = Math.floor(totalInches / 12);
      let inches = Math.round((totalInches % 12) * 2) / 2;
      if (inches === 12) {
        feet += 1;
        inches = 0;
      }
      return `${feet}'${inches}"`;
    }

    function formatWeight(weightKg, wUnit = state.weightUnit) {
      if (wUnit === 'kg') {
        return `${Number(weightKg.toFixed(1))} kg`;
      }
      const lbs = weightKg * 2.20462262;
      return `${Number(lbs.toFixed(1))} lbs`;
    }

    function formatWeightDiff(diffKg, wUnit = state.weightUnit) {
      const sign = diffKg > 0 ? '+' : '';
      if (wUnit === 'kg') {
        return `${sign}${diffKg.toFixed(1)} kg`;
      }
      const diffLbs = diffKg * 2.20462262;
      return `${sign}${diffLbs.toFixed(1)} lbs`;
    }

    function showToast(message, type = 'info') {
      const toast = document.createElement('div');
      const dotClass = type === 'success' ? 'bg-emerald-400' : (type === 'warn' ? 'bg-amber-400' : 'bg-blue-400');
      toast.className = 'pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-xs font-semibold bg-slate-900 text-white transform transition-all duration-300 translate-y-2 opacity-0';
      toast.innerHTML = `
        <span class="w-2 h-2 rounded-full ${dotClass}"></span>
        <span>${escapeHTML(message)}</span>
      `;
      els.toastContainer.appendChild(toast);

      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
      });

      setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
      }, 2500);
    }

    function escapeHTML(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    // =========================================================================
    // PROPORTIONAL BMI + BODY SHAPE ILLUSTRATED SVG FIGURE GENERATOR
    // =========================================================================
    function computeBmiShapeMetrics(bmi) {
      const safeBmi = Math.max(6.0, Math.min(75.0, bmi));
      const normRef = 21.7;

      const rawDiff = (safeBmi - normRef) / 11.5;
      const sign = rawDiff >= 0 ? 1 : -1;
      const mag = Math.pow(Math.abs(rawDiff), 0.72) / (1 + 0.12 * Math.abs(rawDiff));
      const massShift = sign * mag;

      const centralRoundness = rawDiff >= 0
        ? Math.pow(rawDiff, 0.78) / (1 + 0.08 * rawDiff)
        : -Math.pow(Math.abs(rawDiff), 0.68) / (1 + 0.15 * Math.abs(rawDiff));

      return { massShift, centralRoundness };
    }

    function generateHumanFigureSVG(sex, bmi, heightCm, bodyShapeId, uid = 'fig') {
      const colorEntry = get64ColorEntryForBMI(bmi);
      const fillRef = `url(#bmi-grad-${uid})`;
      const strokeColor = colorEntry.strokeRgbString;
      const shape = getShapeConfig(sex, bodyShapeId);
      const { massShift: m, centralRoundness: c } = computeBmiShapeMetrics(bmi);
      const renderedHeight = heightCmToStagePx(heightCm);
      const cx = 135;
      const gradientStops = getFigureGradientStopsForBMI(bmi);

      if (sex === 'male') {
        const headRx = Math.max(18.0, (22.0 + m * 2.0) * (0.96 + 0.04 * shape.limbMult));
        const headRy = Math.max(23.5, 26.5 + m * 1.1);
        const neckW = Math.max(10.5, (15.0 + m * 3.8) * shape.limbMult);

        const shoulderW = Math.max(40.0, (62.0 + m * 12.5) * shape.shoulderMult);
        const chestW = Math.max(36.0, (55.0 + c * 14.5) * shape.chestMult);
        const waistW = Math.max(25.0, (44.0 + c * 22.0) * shape.waistMult);
        const hipW = Math.max(30.0, (48.0 + c * 17.5) * shape.hipMult);

        const deltoidW = Math.max(8.8, (13.5 + m * 5.2) * shape.limbMult);
        const forearmW = Math.max(6.6, (10.0 + m * 4.2) * shape.limbMult);

        const upperThighW = Math.max(13.5, (21.5 + c * 11.5) * shape.limbMult);
        const kneeW = Math.max(9.8, (15.0 + m * 5.5) * shape.limbMult);
        const calfW = Math.max(8.8, (14.0 + m * 5.2) * shape.limbMult);
        const ankleW = Math.max(6.4, (9.5 + m * 2.8) * shape.limbMult);
        const legGap = Math.max(4.0, 11.5 - c * 3.5);

        const leftOuterShoulder = cx - shoulderW;
        const rightOuterShoulder = cx + shoulderW;
        const leftElbowOuter = cx - shoulderW - Math.max(0, deltoidW - 11);
        const rightElbowOuter = cx + shoulderW + Math.max(0, deltoidW - 11);
        const leftWristOuter = cx - shoulderW + 3 - Math.max(0, m * 3.5);
        const rightWristOuter = cx + shoulderW - 3 + Math.max(0, m * 3.5);

        const leftArmInnerElbow = cx - chestW - 3 - Math.max(0, c * 2.5);
        const rightArmInnerElbow = cx + chestW + 3 + Math.max(0, c * 2.5);
        const leftWristInner = leftWristOuter + forearmW;
        const rightWristInner = rightWristOuter - forearmW;

        const leftThighOuter = cx - legGap - upperThighW;
        const rightThighOuter = cx + legGap + upperThighW;
        const leftKneeOuter = cx - legGap - kneeW;
        const rightKneeOuter = cx + legGap + kneeW;
        const leftCalfOuter = cx - legGap - calfW;
        const rightCalfOuter = cx + legGap + calfW;
        const leftAnkleOuter = cx - legGap - ankleW;
        const rightAnkleOuter = cx + legGap + ankleW;
        const leftAnkleInner = cx - legGap - ankleW * 0.25;
        const rightAnkleInner = cx + legGap + ankleW * 0.25;

        const bodyPath = `
          M ${cx - neckW} 112
          L ${cx - neckW} 134
          C ${cx - neckW - 5} 143, ${leftOuterShoulder + 8} 145, ${leftOuterShoulder} 156
          C ${leftOuterShoulder - deltoidW * 0.35} 174, ${leftElbowOuter} 248, ${leftWristOuter} 336
          L ${leftWristOuter - 2} 354
          C ${leftWristOuter - 1} 362, ${leftWristInner + 1} 362, ${leftWristInner} 352
          L ${leftWristInner} 334
          C ${leftArmInnerElbow} 260, ${cx - chestW - 2} 206, ${cx - chestW} 194
          C ${cx - chestW - 1} 236, ${cx - waistW - 1} 276, ${cx - waistW} 310
          C ${cx - waistW - 1} 342, ${cx - hipW - 1} 362, ${cx - hipW} 392
          C ${cx - hipW} 418, ${leftThighOuter} 446, ${leftThighOuter} 480
          C ${leftThighOuter + 2} 505, ${leftKneeOuter} 522, ${leftKneeOuter} 542
          C ${leftKneeOuter - 1} 562, ${leftCalfOuter - 2} 576, ${leftCalfOuter} 596
          L ${leftAnkleOuter} 632
          L ${leftAnkleOuter - 5} 648
          L ${leftAnkleInner + 2} 648
          L ${leftAnkleInner} 630
          C ${leftAnkleInner + 1} 575, ${cx - legGap} 510, ${cx} 418
          C ${cx + legGap} 510, ${rightAnkleInner - 1} 575, ${rightAnkleInner} 630
          L ${rightAnkleInner - 2} 648
          L ${rightAnkleOuter + 5} 648
          L ${rightAnkleOuter} 632
          L ${rightCalfOuter} 596
          C ${rightCalfOuter + 2} 576, ${rightKneeOuter + 1} 562, ${rightKneeOuter} 542
          C ${rightKneeOuter} 522, ${rightThighOuter - 2} 505, ${rightThighOuter} 480
          C ${rightThighOuter} 446, ${cx + hipW} 418, ${cx + hipW} 392
          C ${cx + hipW + 1} 362, ${cx + waistW + 1} 342, ${cx + waistW} 310
          C ${cx + waistW + 1} 276, ${cx + chestW + 1} 236, ${cx + chestW} 194
          C ${cx + chestW + 2} 206, ${rightArmInnerElbow} 260, ${rightWristInner} 334
          L ${rightWristInner} 352
          C ${rightWristInner - 1} 362, ${rightWristOuter + 1} 362, ${rightWristOuter + 2} 354
          L ${rightWristOuter} 336
          C ${rightElbowOuter} 248, ${rightOuterShoulder + deltoidW * 0.35} 174, ${rightOuterShoulder} 156
          C ${rightOuterShoulder - 8} 145, ${cx + neckW + 5} 143, ${cx + neckW} 134
          L ${cx + neckW} 112
          Z
        `;

        return `
          <svg viewBox="0 0 270 660" style="height: ${renderedHeight}px; width: auto;" class="overflow-visible pointer-events-none" aria-label="Male realistic flat-style body illustration">
            <defs>
              <linearGradient id="bmi-grad-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                ${gradientStops}
              </linearGradient>
            </defs>
            <ellipse cx="${cx}" cy="650" rx="${Math.max(34, hipW + 16)}" ry="6" fill="#0f172a" opacity="0.12" class="figure-morph" />
            <ellipse cx="${cx}" cy="75" rx="${headRx}" ry="${headRy}" fill="${fillRef}" stroke="${strokeColor}" stroke-width="2.4" class="figure-morph" />
            <path d="${bodyPath}" fill="${fillRef}" stroke="${strokeColor}" stroke-width="2.4" stroke-linejoin="round" class="figure-morph" />
            <path d="M ${cx - chestW * 0.72} 214 Q ${cx - chestW * 0.25} 222 ${cx - 4} 216 M ${cx + 4} 216 Q ${cx + chestW * 0.25} 222 ${cx + chestW * 0.72} 214" fill="none" stroke="${strokeColor}" stroke-opacity="0.32" stroke-width="1.8" stroke-linecap="round" class="figure-morph" />
            <path d="M ${cx - waistW + 6} 312 Q ${cx} 319 ${cx + waistW - 6} 312" fill="none" stroke="${strokeColor}" stroke-opacity="0.36" stroke-width="1.8" stroke-linecap="round" class="figure-morph" />
          </svg>
        `;
      } else {
        const bustMult = shape.bustMult || 1.0;
        const headRx = Math.max(17.5, (21.0 + m * 1.8) * (0.97 + 0.03 * shape.limbMult));
        const headRy = Math.max(22.5, 25.5 + m * 1.1);
        const neckW = Math.max(9.0, (12.5 + m * 3.0) * shape.limbMult);

        const shoulderW = Math.max(35.0, (48.0 + m * 9.0) * shape.shoulderMult);
        const bustW = Math.max(36.0, (54.0 + c * 14.5) * bustMult);
        const waistW = Math.max(21.0, (33.5 + c * 19.5) * shape.waistMult);
        const hipW = Math.max(37.0, (59.5 + c * 19.5) * shape.hipMult);

        const armW = Math.max(6.8, (10.2 + m * 4.5) * shape.limbMult);
        const forearmW = Math.max(5.5, (8.2 + m * 3.5) * shape.limbMult);

        const upperThighW = Math.max(14.5, (23.5 + c * 12.5) * shape.limbMult);
        const kneeW = Math.max(9.0, (13.5 + m * 4.8) * shape.limbMult);
        const calfW = Math.max(8.2, (12.8 + m * 4.6) * shape.limbMult);
        const ankleW = Math.max(5.8, (8.5 + m * 2.4) * shape.limbMult);
        const legGap = Math.max(3.5, 9.0 - c * 2.8);

        const leftOuterShoulder = cx - shoulderW;
        const rightOuterShoulder = cx + shoulderW;
        const leftElbowOuter = cx - shoulderW - Math.max(0, armW - 9);
        const rightElbowOuter = cx + shoulderW + Math.max(0, armW - 9);
        const leftWristOuter = cx - shoulderW + 4 - Math.max(0, m * 3.0);
        const rightWristOuter = cx + shoulderW - 4 + Math.max(0, m * 3.0);

        const leftArmInnerElbow = cx - bustW + 2 - Math.max(0, c * 2.0);
        const rightArmInnerElbow = cx + bustW - 2 + Math.max(0, c * 2.0);
        const leftWristInner = leftWristOuter + forearmW;
        const rightWristInner = rightWristOuter - forearmW;

        const leftThighOuter = cx - legGap - upperThighW;
        const rightThighOuter = cx + legGap + upperThighW;
        const leftKneeOuter = cx - legGap - kneeW;
        const rightKneeOuter = cx + legGap + kneeW;
        const leftCalfOuter = cx - legGap - calfW;
        const rightCalfOuter = cx + legGap + calfW;
        const leftAnkleOuter = cx - legGap - ankleW;
        const rightAnkleOuter = cx + legGap + ankleW;
        const leftAnkleInner = cx - legGap - ankleW * 0.2;
        const rightAnkleInner = cx + legGap + ankleW * 0.2;

        const hairPath = `
          M ${cx - headRx - 3} 70
          C ${cx - headRx - 9} 104, ${cx - neckW - 15} 128, ${cx - neckW - 11} 144
          C ${cx - neckW - 3} 141, ${cx + neckW + 3} 141, ${cx + neckW + 11} 144
          C ${cx + neckW + 15} 128, ${cx + headRx + 9} 104, ${cx + headRx + 3} 70
          C ${cx + headRx + 3} 30, ${cx - headRx - 3} 30, ${cx - headRx - 3} 70
          Z
        `;

        const bodyPath = `
          M ${cx - neckW} 112
          L ${cx - neckW} 134
          C ${cx - neckW - 4} 143, ${leftOuterShoulder + 6} 146, ${leftOuterShoulder} 157
          C ${leftOuterShoulder - armW * 0.3} 175, ${leftElbowOuter} 248, ${leftWristOuter} 334
          L ${leftWristOuter - 2} 352
          C ${leftWristOuter - 1} 360, ${leftWristInner + 1} 360, ${leftWristInner} 350
          L ${leftWristInner} 332
          C ${leftArmInnerElbow} 262, ${cx - bustW - 2} 222, ${cx - bustW} 204
          C ${cx - bustW - 2} 242, ${cx - waistW - 2} 274, ${cx - waistW} 304
          C ${cx - waistW - 2} 336, ${cx - hipW - 2} 356, ${cx - hipW} 390
          C ${cx - hipW - 1} 422, ${leftThighOuter} 448, ${leftThighOuter} 482
          C ${leftThighOuter + 2} 506, ${leftKneeOuter} 524, ${leftKneeOuter} 543
          C ${leftKneeOuter - 1} 562, ${leftCalfOuter - 2} 576, ${leftCalfOuter} 596
          L ${leftAnkleOuter} 632
          L ${leftAnkleOuter - 4} 648
          L ${leftAnkleInner + 2} 648
          L ${leftAnkleInner} 630
          C ${leftAnkleInner + 1} 575, ${cx - legGap} 510, ${cx} 418
          C ${cx + legGap} 510, ${rightAnkleInner - 1} 575, ${rightAnkleInner} 630
          L ${rightAnkleInner - 2} 648
          L ${rightAnkleOuter + 4} 648
          L ${rightAnkleOuter} 632
          L ${rightCalfOuter} 596
          C ${rightCalfOuter + 2} 576, ${rightKneeOuter + 1} 562, ${rightKneeOuter} 543
          C ${rightKneeOuter} 524, ${rightThighOuter - 2} 506, ${rightThighOuter} 482
          C ${rightThighOuter} 448, ${cx + hipW + 1} 422, ${cx + hipW} 390
          C ${cx + hipW + 2} 356, ${cx + waistW + 2} 336, ${cx + waistW} 304
          C ${cx + waistW + 2} 274, ${cx + bustW + 2} 242, ${cx + bustW} 204
          C ${cx + bustW + 2} 222, ${rightArmInnerElbow} 262, ${rightWristInner} 332
          L ${rightWristInner} 350
          C ${rightWristInner - 1} 360, ${rightWristOuter + 1} 360, ${rightWristOuter + 2} 352
          L ${rightWristOuter} 334
          C ${rightElbowOuter} 248, ${rightOuterShoulder + armW * 0.3} 175, ${rightOuterShoulder} 157
          C ${rightOuterShoulder - 6} 146, ${cx + neckW + 4} 143, ${cx + neckW} 134
          L ${cx + neckW} 112
          Z
        `;

        return `
          <svg viewBox="0 0 270 660" style="height: ${renderedHeight}px; width: auto;" class="overflow-visible pointer-events-none" aria-label="Female realistic flat-style body illustration">
            <defs>
              <linearGradient id="bmi-grad-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                ${gradientStops}
              </linearGradient>
            </defs>
            <ellipse cx="${cx}" cy="650" rx="${Math.max(36, hipW + 16)}" ry="6" fill="#0f172a" opacity="0.12" class="figure-morph" />
            <path d="${hairPath}" fill="${strokeColor}" class="figure-morph" />
            <ellipse cx="${cx}" cy="75" rx="${headRx}" ry="${headRy}" fill="${fillRef}" stroke="${strokeColor}" stroke-width="2.4" class="figure-morph" />
            <path d="${bodyPath}" fill="${fillRef}" stroke="${strokeColor}" stroke-width="2.4" stroke-linejoin="round" class="figure-morph" />
            <path d="M ${cx - bustW * 0.78} 214 Q ${cx - bustW * 0.35} 230 ${cx - 5} 222 M ${cx + 5} 222 Q ${cx + bustW * 0.35} 230 ${cx + bustW * 0.78} 214" fill="none" stroke="${strokeColor}" stroke-opacity="0.34" stroke-width="1.8" stroke-linecap="round" class="figure-morph" />
            <path d="M ${cx - waistW + 5} 304 Q ${cx} 312 ${cx + waistW - 5} 304" fill="none" stroke="${strokeColor}" stroke-opacity="0.36" stroke-width="1.8" stroke-linecap="round" class="figure-morph" />
          </svg>
        `;
      }
    }

    // =========================================================================
    // PROFILE CREATOR & LIVE EDITOR
    // =========================================================================
    function setHeightUnit(newUnit) {
      if (state.heightUnit === newUnit) return;
      state.heightUnit = newUnit;

      if (newUnit === 'cm') {
        els.unitHeightCm.className = 'px-2.5 py-1 text-[11px] font-bold rounded-md bg-white text-slate-900 shadow-2xs transition-all';
        els.unitHeightFt.className = 'px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-600 hover:text-slate-900 transition-all';
        els.heightCmControls.classList.remove('hidden');
        els.heightFtControls.classList.add('hidden');
      } else {
        els.unitHeightFt.className = 'px-2.5 py-1 text-[11px] font-bold rounded-md bg-white text-slate-900 shadow-2xs transition-all';
        els.unitHeightCm.className = 'px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-600 hover:text-slate-900 transition-all';
        els.heightFtControls.classList.remove('hidden');
        els.heightCmControls.classList.add('hidden');
      }

      syncInputsFromState();
      updateFormPreview();
      renderStageRuler();
      renderAll();
      saveStateToStorage();
    }

    function setWeightUnit(newUnit) {
      if (state.weightUnit === newUnit) return;
      state.weightUnit = newUnit;

      if (newUnit === 'kg') {
        els.unitWeightKg.className = 'px-2.5 py-1 text-[11px] font-bold rounded-md bg-white text-slate-900 shadow-2xs transition-all';
        els.unitWeightLbs.className = 'px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-600 hover:text-slate-900 transition-all';
        els.weightKgControls.classList.remove('hidden');
        els.weightLbsControls.classList.add('hidden');
      } else {
        els.unitWeightLbs.className = 'px-2.5 py-1 text-[11px] font-bold rounded-md bg-white text-slate-900 shadow-2xs transition-all';
        els.unitWeightKg.className = 'px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-600 hover:text-slate-900 transition-all';
        els.weightLbsControls.classList.remove('hidden');
        els.weightKgControls.classList.add('hidden');
      }

      syncInputsFromState();
      updateFormPreview();
      renderAll();
      saveStateToStorage();
    }

    function renderBodyShapeOptions() {
      const shapes = Object.values(BODY_SHAPES[state.draftSex] || BODY_SHAPES.male);
      const validShape = getShapeConfig(state.draftSex, state.draftBodyShape);
      state.draftBodyShape = validShape.id;

      if (els.bodyShapeHint) {
        els.bodyShapeHint.textContent = validShape.hint;
      }

      if (!els.bodyShapeGrid) return;
      els.bodyShapeGrid.innerHTML = shapes.map(sh => {
        const isSelected = sh.id === validShape.id;
        const activeClass = state.draftSex === 'male'
          ? 'border-2 border-blue-600 bg-blue-50/70 text-blue-900'
          : 'border-2 border-rose-500 bg-rose-50/70 text-rose-900';
        const inactiveClass = 'border border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100';
        return `
          <button type="button" onclick="setBodyShape('${sh.id}')" class="px-2.5 py-2 rounded-xl text-left transition-all ${isSelected ? activeClass : inactiveClass}">
            <span class="block text-xs font-bold">${escapeHTML(sh.label)}</span>
            <span class="block text-[10px] opacity-75 truncate">${escapeHTML(sh.hint)}</span>
          </button>
        `;
      }).join('');
    }

    function setSex(newSex) {
      state.draftSex = newSex;

      if (newSex === 'male') {
        els.cardSexMale.className = 'flex items-center justify-center gap-2 py-2 px-3 rounded-xl border-2 border-blue-600 bg-blue-50/60 text-blue-900 font-bold text-xs sm:text-sm transition-all';
        els.cardSexFemale.className = 'flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-slate-100 font-semibold text-xs sm:text-sm transition-all';
      } else {
        els.cardSexFemale.className = 'flex items-center justify-center gap-2 py-2 px-3 rounded-xl border-2 border-rose-500 bg-rose-50/60 text-rose-900 font-bold text-xs sm:text-sm transition-all';
        els.cardSexMale.className = 'flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-slate-100 font-semibold text-xs sm:text-sm transition-all';
      }

      const validShape = getShapeConfig(newSex, state.draftBodyShape);
      state.draftBodyShape = validShape.id;
      renderBodyShapeOptions();
      applyLiveEditIfActive();
      updateFormPreview();
    }

    function setBodyShape(shapeId) {
      const validShape = getShapeConfig(state.draftSex, shapeId);
      state.draftBodyShape = validShape.id;
      renderBodyShapeOptions();
      applyLiveEditIfActive();
    }

    function syncInputsFromState() {
      els.heightCmInput.value = Number(state.draftHeightCm.toFixed(1));
      els.heightCmSlider.value = Math.max(100, Math.min(220, state.draftHeightCm));
      els.weightKgInput.value = Number(state.draftWeightKg.toFixed(1));
      els.weightKgSlider.value = Math.max(30, Math.min(200, state.draftWeightKg));

      const totalInches = state.draftHeightCm / 2.54;
      let feet = Math.floor(totalInches / 12);
      let inches = Math.round((totalInches % 12) * 2) / 2;
      if (inches === 12) {
        feet += 1;
        inches = 0;
      }
      els.heightFtInput.value = feet;
      els.heightInInput.value = inches;
      els.heightTotalInSlider.value = Math.max(39.4, Math.min(86.6, totalInches));

      const lbs = state.draftWeightKg * 2.20462262;
      els.weightLbsInput.value = Number(lbs.toFixed(1));
      els.weightLbsSlider.value = Math.max(65, Math.min(440, lbs));
    }

    function applyLiveEditIfActive() {
      if (!state.editingId) return;
      const target = state.profiles.find(p => p.id === state.editingId);
      if (!target) {
        exitEditMode(false);
        return;
      }

      const rawLabel = els.profileLabelInput.value.trim();
      if (rawLabel) {
        target.label = rawLabel;
      }
      target.sex = state.draftSex;
      target.bodyShape = getShapeConfig(state.draftSex, state.draftBodyShape).id;
      target.heightCm = state.draftHeightCm;
      target.weightKg = state.draftWeightKg;

      saveStateToStorage();
      renderAll();
    }

    function enterEditMode(profileId) {
      const profile = state.profiles.find(p => p.id === profileId);
      if (!profile) return;

      state.editingId = profile.id;
      state.draftSex = profile.sex;
      state.draftBodyShape = getShapeConfig(profile.sex, profile.bodyShape).id;
      state.draftHeightCm = profile.heightCm;
      state.draftWeightKg = profile.weightKg;

      els.profileLabelInput.value = profile.label;
      setSex(profile.sex);
      syncInputsFromState();
      updateFormPreview();
      updateFormChrome();
      renderAll();
    }

    function exitEditMode(resetDraft = true) {
      state.editingId = null;
      if (resetDraft) {
        els.profileLabelInput.value = '';
        state.draftSex = 'male';
        state.draftBodyShape = 'inverted_triangle';
        state.draftHeightCm = 179.0;
        state.draftWeightKg = 75.0;
        setSex('male');
        syncInputsFromState();
      }
      updateFormPreview();
      updateFormChrome();
      renderAll();
    }

    function updateFormChrome() {
      if (state.editingId) {
        const target = state.profiles.find(p => p.id === state.editingId);
        els.formPanelTitle.textContent = target ? `Editing "${target.label}"` : 'Edit Figure';
        els.formPanelSubtitle.textContent = 'Changes morph the selected figure in real time';
        els.formModeBadge.classList.remove('hidden');
        els.btnCancelEdit.classList.remove('hidden');
        els.btnSpawnLabel.textContent = 'Done Editing Figure';
        els.btnSpawnFigure.className = 'w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-sm px-4 py-3 rounded-xl shadow-soft transition-all duration-150';
      } else {
        els.formPanelTitle.textContent = 'Create New Profile';
        els.formPanelSubtitle.textContent = 'Configure units, body shape & measurements';
        els.formModeBadge.classList.add('hidden');
        els.btnCancelEdit.classList.add('hidden');
        els.btnSpawnLabel.textContent = 'Add Figure to Visualizer';
        els.btnSpawnFigure.className = 'w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-blue-600 active:scale-[0.99] text-white font-semibold text-sm px-4 py-3 rounded-xl shadow-soft transition-all duration-150';
      }
    }

    function updateFormPreview() {
      const bmi = calculateBMI(state.draftWeightKg, state.draftHeightCm);
      const category = getBMICategory(bmi);
      els.formBmiPreview.textContent = bmi.toFixed(1);
      els.formCategoryBadge.className = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${category.badgeBg} ${category.badgeText} ${category.badgeBorder}`;
      els.formCategoryDot.className = `w-2 h-2 rounded-full ${category.dotColor}`;
      els.formCategoryText.textContent = category.shortName;

      const heightM = state.draftHeightCm / 100;
      const minHealthyKg = 18.5 * heightM * heightM;
      const maxHealthyKg = 24.9 * heightM * heightM;
      els.formHealthyRange.textContent = `Healthy: ${formatWeight(minHealthyKg, state.weightUnit)} – ${formatWeight(maxHealthyKg, state.weightUnit)}`;
    }

    function handlePrimaryFormAction() {
      if (state.editingId) {
        const edited = state.profiles.find(p => p.id === state.editingId);
        const name = edited ? edited.label : 'Figure';
        exitEditMode(true);
        showToast(`Saved changes to "${name}"`, 'success');
        return;
      }

      const sexLabel = state.draftSex === 'male' ? 'Male' : 'Female';
      const shape = getShapeConfig(state.draftSex, state.draftBodyShape);
      let label = els.profileLabelInput.value.trim();
      if (!label) {
        label = `${sexLabel} #${state.profiles.length + 1}`;
      }

      const newProfile = {
        id: 'prof_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        label,
        sex: state.draftSex,
        bodyShape: shape.id,
        heightCm: state.draftHeightCm,
        weightKg: state.draftWeightKg,
        xPct: findOpenSlotXPct()
      };

      state.profiles.push(newProfile);
      if (!state.baselineId) {
        state.baselineId = newProfile.id;
      }

      els.profileLabelInput.value = '';
      saveStateToStorage();
      updateFormChrome();
      renderAll();
      showToast(`Spawned "${label}" (${shape.label}) onto visualizer`, 'success');
    }

    function quickFillLabel(label) {
      els.profileLabelInput.value = label;
      applyLiveEditIfActive();
      els.profileLabelInput.focus();
    }

    function setupInputListeners() {
      els.profileLabelInput.addEventListener('input', applyLiveEditIfActive);
      els.profileLabelInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handlePrimaryFormAction();
        }
      });

      els.heightCmSlider.addEventListener('input', (e) => {
        state.draftHeightCm = parseFloat(e.target.value) || 175;
        syncInputsFromState();
        updateFormPreview();
        applyLiveEditIfActive();
      });

      els.heightCmInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (!isNaN(val) && val >= 50 && val <= 230) {
          state.draftHeightCm = val;
          els.heightCmSlider.value = Math.max(100, Math.min(220, val));
          updateFormPreview();
          applyLiveEditIfActive();
        }
      });

      els.weightKgSlider.addEventListener('input', (e) => {
        state.draftWeightKg = parseFloat(e.target.value) || 70;
        syncInputsFromState();
        updateFormPreview();
        applyLiveEditIfActive();
      });

      els.weightKgInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (!isNaN(val) && val >= 15 && val <= 350) {
          state.draftWeightKg = val;
          els.weightKgSlider.value = Math.max(30, Math.min(200, val));
          updateFormPreview();
          applyLiveEditIfActive();
        }
      });

      els.heightTotalInSlider.addEventListener('input', (e) => {
        const totalIn = parseFloat(e.target.value) || 69;
        state.draftHeightCm = totalIn * 2.54;
        syncInputsFromState();
        updateFormPreview();
        applyLiveEditIfActive();
      });

      const updateFromFtIn = () => {
        const ft = parseFloat(els.heightFtInput.value) || 0;
        const inc = parseFloat(els.heightInInput.value) || 0;
        const totalIn = (ft * 12) + inc;
        if (totalIn >= 20 && totalIn <= 95) {
          state.draftHeightCm = totalIn * 2.54;
          els.heightTotalInSlider.value = Math.max(39.4, Math.min(86.6, totalIn));
          updateFormPreview();
          applyLiveEditIfActive();
        }
      };
      els.heightFtInput.addEventListener('input', updateFromFtIn);
      els.heightInInput.addEventListener('input', updateFromFtIn);

      els.weightLbsSlider.addEventListener('input', (e) => {
        const lbs = parseFloat(e.target.value) || 154;
        state.draftWeightKg = lbs / 2.20462262;
        syncInputsFromState();
        updateFormPreview();
        applyLiveEditIfActive();
      });

      els.weightLbsInput.addEventListener('input', (e) => {
        const lbs = parseFloat(e.target.value);
        if (!isNaN(lbs) && lbs >= 35 && lbs <= 770) {
          state.draftWeightKg = lbs / 2.20462262;
          els.weightLbsSlider.value = Math.max(65, Math.min(440, lbs));
          updateFormPreview();
          applyLiveEditIfActive();
        }
      });
    }

    // =========================================================================
    // DRAG-AND-DROP HORIZONTAL POSITIONING (MOVES BOTH TOP CARD & FIGURE)
    // =========================================================================
    function syncHorizontalPosition(profileId, xPct) {
      const figEl = document.getElementById(`stage-fig-${profileId}`);
      const cardEl = document.getElementById(`stage-top-card-${profileId}`);
      if (figEl) figEl.style.left = `${xPct}%`;
      if (cardEl) cardEl.style.left = `${xPct}%`;
    }

    function setupStageDragHandlers() {
      window.addEventListener('pointermove', (e) => {
        if (!dragState.activeId) return;
        const stageRect = els.visualizerStage.getBoundingClientRect();
        if (stageRect.width <= 0) return;

        const deltaPx = e.clientX - dragState.startX;
        if (Math.abs(deltaPx) > 4) {
          dragState.hasMoved = true;
        }

        const deltaPct = (deltaPx / stageRect.width) * 100;
        const newXPct = clampXPct(dragState.initialXPct + deltaPct);

        const profile = state.profiles.find(p => p.id === dragState.activeId);
        if (profile) {
          profile.xPct = newXPct;
          syncHorizontalPosition(profile.id, newXPct);
        }
      });

      const endDrag = () => {
        if (!dragState.activeId) return;
        const draggedId = dragState.activeId;
        const didMove = dragState.hasMoved;
        dragState.activeId = null;
        dragState.hasMoved = false;

        const domEl = document.getElementById(`stage-fig-${draggedId}`);
        if (domEl) domEl.classList.remove('is-dragging');

        if (didMove) {
          saveStateToStorage();
          renderComparisonSection();
        } else {
          enterEditMode(draggedId);
        }
      };

      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }

    function startFigureDrag(e, profileId) {
      if (e.target.closest('[data-remove-btn="true"]')) return;
      const profile = state.profiles.find(p => p.id === profileId);
      if (!profile) return;

      dragState.activeId = profileId;
      dragState.startX = e.clientX;
      dragState.initialXPct = profile.xPct;
      dragState.hasMoved = false;

      const domEl = document.getElementById(`stage-fig-${profileId}`);
      if (domEl) domEl.classList.add('is-dragging');
    }

    // =========================================================================
    // STAGE & PROFILE ACTIONS
    // =========================================================================
    function autoSpaceFigures() {
      if (state.profiles.length === 0) return;
      const ordered = [...state.profiles].sort((a, b) => a.xPct - b.xPct);
      ordered.forEach((p, idx) => {
        p.xPct = getEvenSlotXPct(idx, ordered.length);
      });
      saveStateToStorage();
      renderAll();
      showToast('Spaced figures evenly across the stage');
    }

    function sortFiguresBy(criterion) {
      if (state.profiles.length === 0) return;
      const ordered = [...state.profiles].sort((a, b) => {
        if (criterion === 'height') return a.heightCm - b.heightCm;
        return calculateBMI(a.weightKg, a.heightCm) - calculateBMI(b.weightKg, b.heightCm);
      });
      ordered.forEach((p, idx) => {
        p.xPct = getEvenSlotXPct(idx, ordered.length);
      });
      saveStateToStorage();
      renderAll();
      showToast(`Sorted figures by ${criterion === 'height' ? 'height' : 'BMI'}`);
    }

    function removeProfile(id) {
      const target = state.profiles.find(p => p.id === id);
      state.profiles = state.profiles.filter(p => p.id !== id);
      if (state.editingId === id) {
        exitEditMode(true);
      }
      if (state.baselineId === id) {
        state.baselineId = state.profiles.length > 0 ? state.profiles[0].id : null;
      }
      saveStateToStorage();
      updateFormChrome();
      renderAll();
      if (target) {
        showToast(`Removed "${target.label}" from stage`);
      }
    }

    function clearAllProfiles() {
      state.profiles = [];
      state.baselineId = null;
      if (state.editingId) {
        exitEditMode(true);
      }
      saveStateToStorage();
      updateFormChrome();
      renderAll();
      showToast('Cleared all figures from stage');
    }

    function loadSampleProfiles() {
      state.profiles = [
        { id: 'sample_alex', label: 'Alex', sex: 'male', bodyShape: 'inverted_triangle', heightCm: 179.0, weightKg: 75.0, xPct: 35 },
        { id: 'sample_maya', label: 'Maya', sex: 'female', bodyShape: 'hourglass', heightCm: 164.0, weightKg: 58.0, xPct: 65 }
      ];
      state.baselineId = 'sample_alex';
      if (state.editingId) {
        exitEditMode(true);
      }
      saveStateToStorage();
      updateFormChrome();
      renderAll();
      showToast('Loaded sample pair (Alex & Maya)', 'success');
    }

    // =========================================================================
    // RENDERING
    // =========================================================================
    function renderStageRuler() {
      const marksCm = [200, 180, 160, 140, 120, 100];
      els.stageRulerLines.innerHTML = marksCm.map(cm => {
        const figHeightPx = heightCmToStagePx(cm);
        const bottomPx = FLOOR_HEIGHT_PX + figHeightPx;
        const label = state.heightUnit === 'cm' ? `${cm} cm` : formatHeight(cm, 'ft');
        return `
          <div class="absolute inset-x-0 border-t border-dashed border-slate-300/85 flex items-center justify-between px-3" style="bottom: ${bottomPx}px;">
            <span class="-mt-4 px-1.5 py-0.5 rounded bg-white/90 text-[10px] font-bold text-slate-500 tabular-nums shadow-2xs">${label}</span>
            <span class="-mt-4 px-1.5 py-0.5 rounded bg-white/90 text-[10px] font-bold text-slate-500 tabular-nums shadow-2xs hidden sm:inline">${label}</span>
          </div>
        `;
      }).join('');
    }

    function renderStageFigures() {
      const count = state.profiles.length;
      els.headerCounterText.textContent = `${count} ${count === 1 ? 'Figure' : 'Figures'}`;
      els.stageCountBadge.textContent = `${count} ${count === 1 ? 'Figure' : 'Figures'}`;

      if (count === 0) {
        els.stageEmptyOverlay.classList.remove('hidden');
        els.stageTopCardsLayer.innerHTML = '';
        els.stageFiguresLayer.innerHTML = '';
        els.stageProfilePills.innerHTML = '';
        return;
      }

      els.stageEmptyOverlay.classList.add('hidden');

      // Top section docked cards
      els.stageTopCardsLayer.innerHTML = state.profiles.map((profile, idx) => {
        const bmi = calculateBMI(profile.weightKg, profile.heightCm);
        const category = getBMICategory(bmi);
        const colorEntry = get64ColorEntryForBMI(bmi);
        const shape = getShapeConfig(profile.sex, profile.bodyShape);
        const isEditing = state.editingId === profile.id;
        const sexLabel = profile.sex === 'male' ? 'Male' : 'Female';
        const sexAccent = profile.sex === 'male' ? 'text-blue-600' : 'text-rose-600';

        return `
          <div id="stage-top-card-${profile.id}"
               onpointerdown="startFigureDrag(event, '${profile.id}')"
               style="left: ${profile.xPct}%; top: 8px; transform: translateX(-50%); z-index: ${isEditing ? 35 : 20 + idx};"
               class="stage-figure-item absolute px-2.5 py-1.5 rounded-xl bg-white/95 backdrop-blur-xs border ${isEditing ? 'border-blue-500 ring-2 ring-blue-500/25 shadow-md' : 'border-slate-200/90 shadow-xs hover:border-slate-300'} text-center min-w-[116px] max-w-[154px] cursor-grab">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[11px] font-bold text-slate-900 truncate" title="${escapeHTML(profile.label)}">${escapeHTML(profile.label)}</span>
              <button type="button" data-remove-btn="true" onclick="removeProfile('${profile.id}')" title="Remove figure" class="w-4 h-4 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>
            <div class="flex items-center justify-center gap-1 mt-0.5">
              <span style="background-color: ${colorEntry.rgbString};" class="px-1.5 py-0.5 rounded text-[10px] font-extrabold text-white tabular-nums shadow-2xs" title="64-Color Step ${colorEntry.index + 1}/64 • ${colorEntry.rgbString}">${bmi.toFixed(1)}</span>
              <span class="px-1.5 py-0.2 rounded-full text-[9px] font-bold border ${category.badgeBg} ${category.badgeText} ${category.badgeBorder}">${category.shortName}</span>
            </div>
            <p class="text-[9px] font-semibold text-indigo-600 mt-0.5 truncate">${shape.label}</p>
            <p class="text-[9px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
              <span class="font-bold ${sexAccent}">${sexLabel[0]}</span> • ${formatHeight(profile.heightCm, state.heightUnit)} • ${formatWeight(profile.weightKg, state.weightUnit)}
            </p>
          </div>
        `;
      }).join('');

      // Ground-aligned figures
      els.stageFiguresLayer.innerHTML = state.profiles.map((profile, idx) => {
        const bmi = calculateBMI(profile.weightKg, profile.heightCm);
        const isEditing = state.editingId === profile.id;
        const svgMarkup = generateHumanFigureSVG(profile.sex, bmi, profile.heightCm, profile.bodyShape, `${profile.id}_${idx}`);

        return `
          <div id="stage-fig-${profile.id}"
               onpointerdown="startFigureDrag(event, '${profile.id}')"
               style="left: ${profile.xPct}%; bottom: ${FLOOR_HEIGHT_PX}px; transform: translateX(-50%); z-index: ${isEditing ? 25 : 10 + idx};"
               class="stage-figure-item absolute flex flex-col items-center cursor-grab group">
            <div class="relative flex items-end justify-center">
              ${svgMarkup}
            </div>
          </div>
        `;
      }).join('');

      els.stageProfilePills.innerHTML = state.profiles.map(profile => {
        const isEditing = state.editingId === profile.id;
        const bmi = calculateBMI(profile.weightKg, profile.heightCm);
        const colorEntry = get64ColorEntryForBMI(bmi);
        const shape = getShapeConfig(profile.sex, profile.bodyShape);
        return `
          <button type="button" onclick="enterEditMode('${profile.id}')" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${isEditing ? 'bg-blue-600 text-white border-blue-600 shadow-xs' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'}">
            <span class="w-2 h-2 rounded-full border border-black/15" style="background-color: ${isEditing ? '#ffffff' : colorEntry.rgbString};"></span>
            <span>${escapeHTML(profile.label)}</span>
            <span class="text-[10px] opacity-70">(${shape.label})</span>
            <span class="opacity-75 tabular-nums">${bmi.toFixed(1)}</span>
          </button>
        `;
      }).join('');
    }

    function renderComparisonSection() {
      const count = state.profiles.length;

      if (count === 0) {
        els.baselineControlWrapper.classList.add('hidden');
        els.comparisonTableWrapper.classList.add('hidden');
        els.tableEmptyNote.classList.remove('hidden');
        els.spectrumMultiMarkers.innerHTML = '';
        return;
      }

      els.baselineControlWrapper.classList.remove('hidden');
      els.comparisonTableWrapper.classList.remove('hidden');
      els.tableEmptyNote.classList.add('hidden');

      if (!state.profiles.some(p => p.id === state.baselineId)) {
        state.baselineId = state.profiles[0].id;
      }

      els.baselineSelect.innerHTML = state.profiles.map(p => {
        const selected = p.id === state.baselineId ? 'selected' : '';
        return `<option value="${p.id}" ${selected}>${escapeHTML(p.label)} (${p.sex === 'female' ? 'F' : 'M'})</option>`;
      }).join('');

      els.baselineSelect.onchange = (e) => {
        state.baselineId = e.target.value;
        saveStateToStorage();
        renderComparisonSection();
      };

      const baselineProfile = state.profiles.find(p => p.id === state.baselineId) || state.profiles[0];
      const baselineBMI = calculateBMI(baselineProfile.weightKg, baselineProfile.heightCm);

      els.spectrumMultiMarkers.innerHTML = state.profiles.map((profile, idx) => {
        const bmi = calculateBMI(profile.weightKg, profile.heightCm);
        const pct = getSpectrumPercentage(bmi);
        const colorEntry = get64ColorEntryForBMI(bmi);
        const stemHeightClass = idx % 2 === 0 ? 'h-4' : 'h-2';

        return `
          <div style="left: ${pct}%; transform: translateX(-50%); z-index: ${10 + idx};" class="absolute bottom-0 flex flex-col items-center transition-all duration-200">
            <div style="background-color: ${colorEntry.rgbString};" class="px-2 py-0.5 rounded-md text-white text-[10px] font-bold shadow-sm whitespace-nowrap tabular-nums" title="64-Color Step ${colorEntry.index + 1}/64 • ${colorEntry.rgbString}">
              ${escapeHTML(profile.label)}: ${bmi.toFixed(1)}
            </div>
            <div class="w-0.5 ${stemHeightClass} bg-slate-700"></div>
            <div class="w-2.5 h-2.5 rounded-full bg-white border-2 border-slate-800 -mb-1"></div>
          </div>
        `;
      }).join('');

      els.comparisonTableBody.innerHTML = state.profiles.map(profile => {
        const bmi = calculateBMI(profile.weightKg, profile.heightCm);
        const category = getBMICategory(bmi);
        const colorEntry = get64ColorEntryForBMI(bmi);
        const shape = getShapeConfig(profile.sex, profile.bodyShape);
        const isBaseline = profile.id === baselineProfile.id;
        const isEditing = state.editingId === profile.id;
        const sexLabel = profile.sex === 'male' ? 'Male' : 'Female';
        const sexBadge = profile.sex === 'male'
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-rose-50 text-rose-700 border-rose-200';

        const heightM = profile.heightCm / 100;
        const minHealthyKg = 18.5 * heightM * heightM;
        const maxHealthyKg = 24.9 * heightM * heightM;

        const bmiDiff = bmi - baselineBMI;
        const weightDiffKg = profile.weightKg - baselineProfile.weightKg;

        let comparisonCellHTML = '';
        if (isBaseline) {
          comparisonCellHTML = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">Baseline</span>`;
        } else {
          const bmiSign = bmiDiff > 0 ? '+' : '';
          const bmiDiffColor = bmiDiff === 0 ? 'text-slate-500' : (bmiDiff < 0 ? 'text-emerald-600' : 'text-amber-600');
          comparisonCellHTML = `
            <div class="flex flex-col">
              <span class="text-xs font-bold tabular-nums ${bmiDiffColor}">${bmiSign}${bmiDiff.toFixed(1)} BMI</span>
              <span class="text-[11px] text-slate-400 tabular-nums">${formatWeightDiff(weightDiffKg, state.weightUnit)}</span>
            </div>
          `;
        }

        return `
          <tr class="${isEditing ? 'bg-blue-50/40' : 'hover:bg-slate-50/90'} transition-colors">
            <td class="py-3.5 px-4 font-bold text-slate-900">
              <div class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15" style="background-color: ${colorEntry.rgbString};" title="Step ${colorEntry.index + 1}/64 • ${colorEntry.rgbString}"></span>
                <span>${escapeHTML(profile.label)}</span>
                ${isEditing ? '<span class="text-[10px] font-bold text-blue-600">(Editing)</span>' : ''}
              </div>
            </td>
            <td class="py-3.5 px-4">
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${sexBadge}">${sexLabel}</span>
            </td>
            <td class="py-3.5 px-4">
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">${shape.label}</span>
            </td>
            <td class="py-3.5 px-4 text-slate-600 tabular-nums font-medium">${formatHeight(profile.heightCm, state.heightUnit)}</td>
            <td class="py-3.5 px-4 text-slate-600 tabular-nums font-medium">${formatWeight(profile.weightKg, state.weightUnit)}</td>
            <td class="py-3.5 px-4 font-extrabold text-slate-900 tabular-nums">${bmi.toFixed(1)}</td>
            <td class="py-3.5 px-4">
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${category.badgeBg} ${category.badgeText} ${category.badgeBorder}">
                <span class="w-1.5 h-1.5 rounded-full ${category.dotColor}"></span>
                ${category.shortName}
              </span>
            </td>
            <td class="py-3.5 px-4 text-xs text-slate-500 tabular-nums">
              ${formatWeight(minHealthyKg, state.weightUnit)} – ${formatWeight(maxHealthyKg, state.weightUnit)}
            </td>
            <td class="py-3.5 px-4">${comparisonCellHTML}</td>
            <td class="py-3.5 px-4 text-right">
              <div class="inline-flex items-center gap-1">
                <button type="button" onclick="enterEditMode('${profile.id}')" title="Edit figure live" class="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                  </svg>
                </button>
                <button type="button" onclick="removeProfile('${profile.id}')" title="Remove figure" class="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    function renderAll() {
      renderStageFigures();
      renderComparisonSection();
    }

    // =========================================================================
    // INITIALIZATION
    // =========================================================================
    function init() {
      render64SpectrumBar();
      setupInputListeners();
      setupStageDragHandlers();

      const restored = loadStateFromStorage();
      if (!restored) {
        state.profiles = [
          { id: 'init_alex', label: 'Alex', sex: 'male', bodyShape: 'inverted_triangle', heightCm: 179.0, weightKg: 75.0, xPct: 35 },
          { id: 'init_maya', label: 'Maya', sex: 'female', bodyShape: 'hourglass', heightCm: 164.0, weightKg: 58.0, xPct: 65 }
        ];
        state.baselineId = 'init_alex';
        saveStateToStorage();
      }

      if (state.heightUnit === 'ft') {
        els.unitHeightFt.className = 'px-2.5 py-1 text-[11px] font-bold rounded-md bg-white text-slate-900 shadow-2xs transition-all';
        els.unitHeightCm.className = 'px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-600 hover:text-slate-900 transition-all';
        els.heightFtControls.classList.remove('hidden');
        els.heightCmControls.classList.add('hidden');
      }

      if (state.weightUnit === 'lbs') {
        els.unitWeightLbs.className = 'px-2.5 py-1 text-[11px] font-bold rounded-md bg-white text-slate-900 shadow-2xs transition-all';
        els.unitWeightKg.className = 'px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-600 hover:text-slate-900 transition-all';
        els.weightLbsControls.classList.remove('hidden');
        els.weightKgControls.classList.add('hidden');
      }

      renderBodyShapeOptions();
      syncInputsFromState();
      updateFormPreview();
      updateFormChrome();
      renderStageRuler();
      renderAll();
    }

    window.addEventListener('bmiSectionsLoaded', init);
