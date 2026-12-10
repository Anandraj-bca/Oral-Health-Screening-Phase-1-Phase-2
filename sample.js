(function () {
  const DATA = window.TN_DENTAL_DATA;
  if (!DATA) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const allUnits = [...DATA.districts, ...DATA.utUnits].sort((a, b) => a.name.localeCompare(b.name));
  const unitById = Object.fromEntries(allUnits.map((u) => [u.id, u]));

  const p1RankedIds = [...allUnits]
    .sort((a, b) => DATA.unitStats[b.id].p1Schools - DATA.unitStats[a.id].p1Schools)
    .map((u) => u.id);

  const p1ByDist = {};
  DATA.phase1Schools.forEach((s) => {
    (p1ByDist[s.districtId] ||= []).push(s);
  });

  const p2ByDist = {};
  DATA.phase2Schools.forEach((s) => {
    (p2ByDist[s.districtId] ||= []).push(s);
  });

  // Exact Editorial Pastel Palette matching the reference map image
  const EDITORIAL_COLORS = {
    thiruvallur: '#F4C8CC',
    chennai: '#C9EE88',
    chengalpattu: '#F6B683',
    kanchipuram: '#C3E2BA',
    ranipet: '#9BC7C9',
    vellore: '#F6B683',
    tirupathur: '#C9EE88',
    krishnagiri: '#F4C8CC',
    dharmapuri: '#C3E2BA',
    tiruvannamalai: '#F6F2C5',
    viluppuram: '#C8D0EB',
    kallakurichi: '#9BC7C9',
    salem: '#F6F2C5',
    erode: '#F4C8CC',
    nilgiris: '#C3E2BA',
    coimbatore: '#F6F2C5',
    tiruppur: '#C8D0EB',
    namakkal: '#C8D0EB',
    perambalur: '#F6B683',
    cuddalore: '#F4C8CC',
    ariyalur: '#C3E2BA',
    mayiladuthurai: '#9BC7C9',
    tiruchirappalli: '#F4C8CC',
    karur: '#C9EE88',
    thanjavur: '#C8D0EB',
    thiruvarur: '#C9EE88',
    nagapattinam: '#F6F2C5',
    pudukkottai: '#F6B683',
    dindigul: '#F6F2C5',
    theni: '#C8D0EB',
    madurai: '#C9EE88',
    sivaganga: '#C8D0EB',
    virudhunagar: '#F6F2C5',
    ramanathapuram: '#F4C8CC',
    tenkasi: '#F6B683',
    thoothukkudi: '#C9EE88',
    tirunelveli: '#C8D0EB',
    kanyakumari: '#F4C8CC',
  };

  // Coastal labels that float gracefully over the ocean with leader lines
  const COASTAL_LABEL_POS = {
    chennai: { x: 922, y: 184 },
    nagapattinam: { x: 874, y: 568 },
  };

  const VIEW_THEMES = {
    all: {
      badge: 'All Data · Editorial Map',
      legendText: 'Editorial Pastel Districts',
      strokeActive: '#0f172a',
    },
    phase1: {
      badge: 'Phase 1 · Warm Sand',
      legendText: 'Phase 1 Districts (Warm Sand)',
      strokeActive: '#92400e',
    },
    phase2: {
      badge: 'Phase 2 · Lavender',
      legendText: 'Phase 2 Districts (Lavender)',
      strokeActive: '#5b21b6',
    },
  };

  const state = {
    viewMode: 'all',
    selectedUnitId: null,
    hoveredUnitId: null,
    tableHoveredUnitId: null,
    spotlight: 'none',
    labelMode: 'counts',
    p1Search: '',
    p2Search: '',
    tableSearch: '',
    tableSortKey: 'combinedSchools',
    tableSortDir: 'desc',
    collegeSearch: '',
    selectedCollegeName: null,
    timelinePhase: 'p2',
    zoom: 1,
    panX: 0,
    panY: 0,
  };

  // DOM References
  const svgEl = document.getElementById('tn-dental-map');
  const panZoomGroup = document.getElementById('map-pan-zoom-group');
  const mapStage = document.getElementById('map-stage');
  const districtsLayer = document.getElementById('districts-layer');
  const utLayer = document.getElementById('ut-units-layer');
  const highlightLayer = document.getElementById('highlight-layer');
  const labelsLayer = document.getElementById('labels-layer');

  const mapViewBadge = document.getElementById('map-view-badge');
  const legendPastelText = document.getElementById('legend-pastel-text');

  const tooltip = document.getElementById('map-tooltip');
  const ttSwatch = document.getElementById('tooltip-swatch');
  const ttName = document.getElementById('tooltip-name');
  const ttUnitBadge = document.getElementById('tooltip-unit-badge');
  const ttGrid = document.getElementById('tooltip-phase-grid');
  const ttBoxP1 = document.getElementById('tt-box-p1');
  const ttBoxP2 = document.getElementById('tt-box-p2');
  const ttP1Schools = document.getElementById('tt-p1-schools');
  const ttP1Students = document.getElementById('tt-p1-students');
  const ttP2Schools = document.getElementById('tt-p2-schools');
  const ttP2Students = document.getElementById('tt-p2-students');
  const ttFooterSummary = document.getElementById('tt-footer-summary');

  const searchInput = document.getElementById('global-district-select-search');
  const autoBox = document.getElementById('district-autocomplete');
  const districtDropdown = document.getElementById('district-dropdown');
  const resetScopeBtn = document.getElementById('reset-scope-btn');
  const clearPinBtn = document.getElementById('clear-pin-btn');
  const prevDistBtn = document.getElementById('prev-dist-btn');
  const nextDistBtn = document.getElementById('next-dist-btn');

  const hdrTotalSchools = document.getElementById('hdr-total-schools');
  const hdrTotalStudents = document.getElementById('hdr-total-students');
  const hdrUniverseSchools = document.getElementById('hdr-universe-schools');

  const scopeBadge = document.getElementById('scope-badge');
  const scopeUnitCount = document.getElementById('scope-unit-count');
  const scopeTitle = document.getElementById('scope-title');
  const scopeUniverseSchools = document.getElementById('scope-universe-schools');
  const scopeCombinedSchools = document.getElementById('scope-combined-schools');
  const scopeCombinedStudents = document.getElementById('scope-combined-students');
  const combinedRatioWrap = document.getElementById('combined-ratio-wrap');
  const ratioFillP1 = document.getElementById('ratio-fill-p1');
  const ratioFillP2 = document.getElementById('ratio-fill-p2');
  const ratioP1Pct = document.getElementById('ratio-p1-pct');
  const ratioP2Pct = document.getElementById('ratio-p2-pct');

  const focusP1MapBtn = document.getElementById('focus-p1-map-btn');
  const focusP2MapBtn = document.getElementById('focus-p2-map-btn');

  const p1SchoolsVal = document.getElementById('p1-schools-val');
  const p1StudentsVal = document.getElementById('p1-students-val');
  const p1AvgVal = document.getElementById('p1-avg-val');
  const p1ExtraVal = document.getElementById('p1-extra-val');
  const p1ExtraLbl = document.getElementById('p1-extra-lbl');
  const p1ListCount = document.getElementById('p1-list-count');
  const p1SchoolSearch = document.getElementById('p1-school-search');
  const p1SchoolList = document.getElementById('p1-school-list');

  const p2SchoolsVal = document.getElementById('p2-schools-val');
  const p2StudentsVal = document.getElementById('p2-students-val');
  const p2CollegesVal = document.getElementById('p2-colleges-val');
  const p2DoctorsVal = document.getElementById('p2-doctors-val');
  const p2ListCount = document.getElementById('p2-list-count');
  const p2SchoolSearch = document.getElementById('p2-school-search');
  const p2SchoolList = document.getElementById('p2-school-list');

  const tableSearch = document.getElementById('table-district-search');
  const districtsTbody = document.getElementById('districts-tbody');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const collegeSearch = document.getElementById('table-college-search');
  const collegesGrid = document.getElementById('colleges-grid');
  const collegesLayout = document.querySelector('.colleges-layout');
  const collegeDrawer = document.getElementById('college-detail-drawer');
  const drawerCollegeName = document.getElementById('drawer-college-name');
  const drawerCollegeStats = document.getElementById('drawer-college-stats');
  const drawerCollegeSchools = document.getElementById('drawer-college-schools');
  const closeCollegeDrawer = document.getElementById('close-college-drawer');
  const timelineSummary = document.getElementById('timeline-summary');
  const timelineBars = document.getElementById('timeline-bars');

  function fmt(n) {
    return Number(n || 0).toLocaleString('en-IN');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  }

  function getDistrictFill(id) {
    if (state.viewMode === 'phase1') return '#F5ECD7';
    if (state.viewMode === 'phase2') return '#EAE4FA';
    return EDITORIAL_COLORS[id] || '#DCEEFF';
  }

  const activeAnimations = new WeakMap();
  function animateNumber(el, targetValue, duration = 650, prefix = '', fromZero = false) {
    if (!el) return;
    const target = Number(targetValue) || 0;
    const prev = activeAnimations.get(el);
    if (prev) cancelAnimationFrame(prev);

    const currentRaw = Number(el.dataset.currentValue ?? (fromZero ? 0 : target));
    const startVal = fromZero ? 0 : currentRaw;

    if (startVal === target && !fromZero) {
      el.textContent = `${prefix}${fmt(target)}`;
      el.dataset.currentValue = String(target);
      return;
    }

    const startTime = performance.now();
    function tick(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(startVal + (target - startVal) * eased);
      el.textContent = `${prefix}${fmt(val)}`;
      el.dataset.currentValue = String(val);

      if (t < 1) {
        activeAnimations.set(el, requestAnimationFrame(tick));
      } else {
        el.textContent = `${prefix}${fmt(target)}`;
        el.dataset.currentValue = String(target);
        activeAnimations.delete(el);
      }
    }
    activeAnimations.set(el, requestAnimationFrame(tick));
  }

  function setViewMode(mode) {
    const valid = VIEW_THEMES[mode] ? mode : 'all';
    state.viewMode = valid;
    document.body.setAttribute('data-view', valid);

    const cfg = VIEW_THEMES[valid];
    mapViewBadge.textContent = cfg.badge;
    legendPastelText.textContent = cfg.legendText;

    document.querySelectorAll('.view-mode-btn').forEach((btn) => {
      const active = btn.dataset.viewMode === valid;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (focusP1MapBtn) {
      focusP1MapBtn.classList.toggle('is-active', valid === 'phase1');
      focusP1MapBtn.textContent = valid === 'phase1' ? 'Showing on Map' : 'View on Map';
    }
    if (focusP2MapBtn) {
      focusP2MapBtn.classList.toggle('is-active', valid === 'phase2');
      focusP2MapBtn.textContent = valid === 'phase2' ? 'Showing on Map' : 'View on Map';
    }

    if (valid === 'phase1' || valid === 'phase2') {
      state.timelinePhase = valid === 'phase1' ? 'p1' : 'p2';
      document.querySelectorAll('[data-timeline-phase]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.timelinePhase === state.timelinePhase);
      });
      renderTimeline();
    }

    populateDropdown();
    renderDistrictsAndLabels();
    renderUtUnits();
    updateMapVisualStates();
    updateDualPhasePanel(false);
  }

  function populateDropdown() {
    const curVal = state.selectedUnitId || 'all';
    districtDropdown.innerHTML = '<option value="all">All Tamil Nadu &amp; UT (40 Units)</option>';
    allUnits.forEach((u) => {
      const s = DATA.unitStats[u.id];
      const opt = document.createElement('option');
      opt.value = u.id;
      let summary = `P1: ${s.p1Schools} | P2: ${s.p2CoveredSchools}`;
      if (state.viewMode === 'phase1') summary = `P1: ${s.p1Schools} schools`;
      if (state.viewMode === 'phase2') summary = `P2: ${s.p2CoveredSchools} schools`;
      opt.textContent = `${u.name}${u.type === 'ut' ? ' (UT)' : ''} — ${summary}`;
      districtDropdown.appendChild(opt);
    });
    districtDropdown.value = curVal;
  }

  function renderAutocomplete(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      autoBox.hidden = true;
      autoBox.innerHTML = '';
      return;
    }

    const matches = allUnits.filter((u) => u.name.toLowerCase().includes(q)).slice(0, 10);
    if (!matches.length) {
      autoBox.innerHTML = '<div class="auto-item"><span class="auto-item-meta">No matching district found</span></div>';
      autoBox.hidden = false;
      return;
    }

    autoBox.innerHTML = '';
    matches.forEach((u) => {
      const s = DATA.unitStats[u.id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'auto-item';
      const metaStr =
        state.viewMode === 'phase1'
          ? `Phase 1: ${s.p1Schools} schools`
          : state.viewMode === 'phase2'
            ? `Phase 2: ${s.p2CoveredSchools} schools`
            : `P1: ${s.p1Schools} · P2: ${s.p2CoveredSchools}`;
      btn.innerHTML = `
        <span><strong>${escapeHtml(u.name)}</strong>${u.type === 'ut' ? ' (UT)' : ''}</span>
        <span class="auto-item-meta">${metaStr}</span>
      `;
      btn.addEventListener('click', () => {
        selectUnit(u.id);
        searchInput.value = '';
        autoBox.hidden = true;
      });
      autoBox.appendChild(btn);
    });
    autoBox.hidden = false;
  }

  function getSpotlightSet() {
    if (state.spotlight === 'none') return null;

    if (state.spotlight === 'top5') {
      const metricKey =
        state.viewMode === 'phase1'
          ? 'p1Schools'
          : state.viewMode === 'phase2'
            ? 'p2CoveredSchools'
            : 'combinedSchools';
      const top5 = [...allUnits]
        .sort((a, b) => DATA.unitStats[b.id][metricKey] - DATA.unitStats[a.id][metricKey])
        .slice(0, 5)
        .map((u) => u.id);
      return new Set(top5);
    }

    if (state.spotlight === 'both') {
      return new Set(
        allUnits
          .filter((u) => DATA.unitStats[u.id].p1Schools > 0 && DATA.unitStats[u.id].p2CoveredSchools > 0)
          .map((u) => u.id)
      );
    }

    if (state.spotlight === 'p1only') {
      return new Set(
        allUnits
          .filter((u) => DATA.unitStats[u.id].p1Schools > 0 && DATA.unitStats[u.id].p2CoveredSchools === 0)
          .map((u) => u.id)
      );
    }

    return null;
  }

  function getLabelSubText(unitId) {
    const s = DATA.unitStats[unitId];
    if (state.labelMode === 'total') {
      return `${s.totalDistrictSchools} Total`;
    }
    if (state.viewMode === 'phase1') {
      return `P1: ${s.p1Schools}`;
    }
    if (state.viewMode === 'phase2') {
      return `P2: ${s.p2CoveredSchools}`;
    }
    return `P1:${s.p1Schools} · P2:${s.p2CoveredSchools}`;
  }

  function renderDistrictsAndLabels() {
    districtsLayer.innerHTML = '';
    labelsLayer.innerHTML = '';

    DATA.districts.forEach((d, idx) => {
      const s = DATA.unitStats[d.id];
      const g = createSvgEl('g', {
        class: 'district-group',
        'data-id': d.id,
        tabindex: '0',
        role: 'button',
        'aria-label': `${d.name}: Phase 1 ${s.p1Schools} schools, Phase 2 ${s.p2CoveredSchools} schools`,
      });

      const path = createSvgEl('path', {
        class: 'district-path',
        d: d.path,
      });
      path.style.setProperty('--district-fill', getDistrictFill(d.id));
      g.appendChild(path);
      attachUnitEvents(g, d);
      districtsLayer.appendChild(g);

      // Little Floating Wording Card
      const coastal = COASTAL_LABEL_POS[d.id];
      const lx = coastal ? coastal.x : d.labelX;
      const ly = coastal ? coastal.y : d.labelY;

      const wrap = createSvgEl('g', {
        class: 'floating-label-wrap',
        'data-id': d.id,
      });

      // Coastal leader line if floated off-shore
      if (coastal) {
        const line = createSvgEl('path', {
          class: 'coastal-leader-line',
          d: `M ${d.labelX},${d.labelY} Q ${(d.labelX + lx) / 2},${ly} ${lx - 34},${ly}`,
        });
        wrap.appendChild(line);

        const dot = createSvgEl('circle', {
          class: 'coastal-anchor-dot',
          cx: d.labelX,
          cy: d.labelY,
          r: 3.5,
        });
        wrap.appendChild(dot);
      }

      const bob = createSvgEl('g', {
        class: 'floating-label-bob',
        style: `--float-delay: ${((idx % 8) * 0.42).toFixed(2)}s;`,
      });

      const showSub = state.labelMode !== 'names';
      const subTextStr = getLabelSubText(d.id);
      const nameLen = d.name.length;
      const subLen = showSub ? subTextStr.length : 0;

      const pillW = Math.max(46, Math.round(Math.max(nameLen * 5.6, subLen * 4.6) + 14));
      const pillH = showSub ? 25 : 16;
      const pillX = lx - pillW / 2;
      const pillY = ly - pillH / 2;

      const card = createSvgEl('rect', {
        class: 'float-pill-card',
        x: pillX,
        y: pillY,
        width: pillW,
        height: pillH,
        rx: showSub ? 8 : 7,
      });
      bob.appendChild(card);

      const nameText = createSvgEl('text', {
        x: lx,
        y: showSub ? ly - 4.5 : ly,
        class: d.id === 'tiruchirappalli' || d.id === 'tiruvannamalai' ? 'float-name-text is-compact' : 'float-name-text',
      });
      nameText.textContent = d.name;
      bob.appendChild(nameText);

      if (showSub) {
        const subText = createSvgEl('text', {
          x: lx,
          y: ly + 6.5,
          class: 'float-sub-text',
        });
        subText.textContent = subTextStr;
        bob.appendChild(subText);
      }

      wrap.appendChild(bob);
      labelsLayer.appendChild(wrap);
    });
  }

  function renderUtUnits() {
    utLayer.innerHTML = '';

    DATA.utUnits.forEach((u, idx) => {
      const s = DATA.unitStats[u.id];
      const g = createSvgEl('g', {
        class: 'ut-unit-group',
        'data-id': u.id,
        tabindex: '0',
        role: 'button',
        'aria-label': `${u.name} UT: Phase 1 ${s.p1Schools} schools, Phase 2 ${s.p2CoveredSchools} schools`,
      });

      const midX = u.cardX - 14;
      const cardCenterY = u.cardY + u.cardH / 2;
      const line = createSvgEl('path', {
        class: 'ut-connector',
        d: `M ${u.anchorX},${u.anchorY} L ${midX},${cardCenterY} L ${u.cardX},${cardCenterY}`,
      });
      g.appendChild(line);

      const dot = createSvgEl('circle', {
        class: 'ut-anchor-dot',
        cx: u.anchorX,
        cy: u.anchorY,
        r: 4.5,
      });
      g.appendChild(dot);

      const bob = createSvgEl('g', {
        class: 'floating-label-bob',
        style: `--float-delay: ${(idx * 0.7).toFixed(2)}s;`,
      });

      const card = createSvgEl('rect', {
        class: 'ut-card-rect',
        x: u.cardX,
        y: u.cardY,
        width: u.cardW,
        height: u.cardH,
        rx: 10,
      });
      bob.appendChild(card);

      const name = createSvgEl('text', {
        class: 'ut-card-name',
        x: u.cardX + 12,
        y: u.cardY + 20,
      });
      name.textContent = u.name;
      bob.appendChild(name);

      const sub = createSvgEl('text', {
        class: 'ut-card-sub',
        x: u.cardX + 12,
        y: u.cardY + 37,
      });
      if (state.viewMode === 'phase1') {
        sub.textContent = `Phase 1: ${s.p1Schools} Schools`;
      } else if (state.viewMode === 'phase2') {
        sub.textContent = `Phase 2: ${s.p2CoveredSchools} Schools`;
      } else {
        sub.textContent = `P1: ${s.p1Schools} Sch  ·  P2: ${s.p2CoveredSchools} Sch`;
      }
      bob.appendChild(sub);

      g.appendChild(bob);
      attachUnitEvents(g, u);
      utLayer.appendChild(g);
    });
  }

  function attachUnitEvents(el, unit) {
    el.addEventListener('mouseenter', (e) => {
      state.hoveredUnitId = unit.id;
      showTooltip(unit, e);
      updateMapVisualStates();
    });

    el.addEventListener('mousemove', (e) => {
      positionTooltip(e);
    });

    el.addEventListener('mouseleave', () => {
      if (state.hoveredUnitId === unit.id) {
        state.hoveredUnitId = null;
        hideTooltip();
        updateMapVisualStates();
      }
    });

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      selectUnit(state.selectedUnitId === unit.id ? null : unit.id);
    });

    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectUnit(state.selectedUnitId === unit.id ? null : unit.id);
      }
    });
  }

  function renderHighlights() {
    highlightLayer.innerHTML = '';
    const cfg = VIEW_THEMES[state.viewMode];
    const activeIds = [state.selectedUnitId, state.hoveredUnitId, state.tableHoveredUnitId].filter(Boolean);
    const seen = new Set();

    activeIds.forEach((uid) => {
      if (seen.has(uid)) return;
      seen.add(uid);
      const u = unitById[uid];
      if (!u || u.type !== 'district') return;

      const isSel = uid === state.selectedUnitId;
      const outline = createSvgEl('path', {
        d: u.path,
        fill: 'none',
        stroke: cfg.strokeActive,
        'stroke-width': isSel ? '2.8' : '2.2',
        'stroke-linejoin': 'round',
      });
      highlightLayer.appendChild(outline);
    });
  }

  function updateMapVisualStates() {
    const sel = state.selectedUnitId;
    const hov = state.hoveredUnitId || state.tableHoveredUnitId;
    const spotSet = getSpotlightSet();
    const tblHover = state.tableHoveredUnitId;

    districtsLayer.querySelectorAll('.district-group').forEach((g) => {
      const id = g.dataset.id;
      const isSelected = id === sel || (spotSet && spotSet.has(id) && !sel);
      const isDimmed = sel ? id !== sel : Boolean(spotSet && !spotSet.has(id));
      g.classList.toggle('is-selected', isSelected);
      g.classList.toggle('is-dimmed', isDimmed);
      g.classList.toggle('is-table-hovered', id === tblHover);
    });

    labelsLayer.querySelectorAll('.floating-label-wrap').forEach((lg) => {
      const id = lg.dataset.id;
      const isActive = id === sel || (spotSet && spotSet.has(id) && !sel);
      const isDimmed = sel ? id !== sel : Boolean(spotSet && !spotSet.has(id));
      lg.classList.toggle('is-active', isActive);
      lg.classList.toggle('is-hovered', id === hov && !isActive);
      lg.classList.toggle('is-dimmed', isDimmed);
    });

    utLayer.querySelectorAll('.ut-unit-group').forEach((ug) => {
      const id = ug.dataset.id;
      const isSelected = id === sel || (spotSet && spotSet.has(id) && !sel);
      const isDimmed = sel ? id !== sel : Boolean(spotSet && !spotSet.has(id));
      ug.classList.toggle('is-selected', isSelected);
      ug.classList.toggle('is-dimmed', isDimmed);
      ug.classList.toggle('is-table-hovered', id === tblHover);
    });

    renderHighlights();
  }

  function showTooltip(unit, event) {
    const s = DATA.unitStats[unit.id];
    ttName.textContent = unit.name;
    ttUnitBadge.textContent = unit.type === 'ut' ? 'UT Unit' : 'TN District';
    if (ttSwatch) {
      ttSwatch.style.background = unit.type === 'district' ? getDistrictFill(unit.id) : '#ffffff';
    }

    if (state.viewMode === 'phase1') {
      ttGrid.classList.add('is-single');
      ttBoxP1.hidden = false;
      ttBoxP2.hidden = true;
      ttP1Schools.textContent = `${fmt(s.p1Schools)} ${s.p1Schools === 1 ? 'School' : 'Schools'} Completed`;
      ttP1Students.textContent = `${fmt(s.p1Students)} students screened`;
      ttFooterSummary.innerHTML = `Total Schools in District: <strong>${fmt(s.totalDistrictSchools)}</strong>`;
    } else if (state.viewMode === 'phase2') {
      ttGrid.classList.add('is-single');
      ttBoxP1.hidden = true;
      ttBoxP2.hidden = false;
      ttP2Schools.textContent = `${fmt(s.p2CoveredSchools)} ${s.p2CoveredSchools === 1 ? 'School' : 'Schools'} Completed`;
      ttP2Students.textContent = `${fmt(s.p2Students)} students · ${fmt(s.p2Colleges)} colleges`;
      ttFooterSummary.innerHTML = `Total Schools in District: <strong>${fmt(s.totalDistrictSchools)}</strong>`;
    } else {
      ttGrid.classList.remove('is-single');
      ttBoxP1.hidden = false;
      ttBoxP2.hidden = false;
      ttP1Schools.textContent = `${fmt(s.p1Schools)} ${s.p1Schools === 1 ? 'School' : 'Schools'}`;
      ttP1Students.textContent = `${fmt(s.p1Students)} students`;
      ttP2Schools.textContent = `${fmt(s.p2CoveredSchools)} ${s.p2CoveredSchools === 1 ? 'School' : 'Schools'}`;
      ttP2Students.textContent = `${fmt(s.p2Students)} students`;
      ttFooterSummary.innerHTML = `Combined: <strong>${fmt(s.combinedSchools)}</strong> · District Total: <strong>${fmt(s.totalDistrictSchools)}</strong>`;
    }

    tooltip.classList.add('is-visible');
    tooltip.setAttribute('aria-hidden', 'false');
    positionTooltip(event);
  }

  function positionTooltip(event) {
    const rect = mapStage.getBoundingClientRect();
    const ttW = tooltip.offsetWidth || 274;
    const ttH = tooltip.offsetHeight || 150;
    const offset = 16;

    let x = event.clientX - rect.left + offset;
    let y = event.clientY - rect.top - ttH / 2;

    if (x + ttW > rect.width - 10) {
      x = event.clientX - rect.left - ttW - offset;
    }
    if (x < 10) x = 10;
    if (y < 10) y = 10;
    if (y + ttH > rect.height - 10) {
      y = rect.height - ttH - 10;
    }

    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  function hideTooltip() {
    tooltip.classList.remove('is-visible');
    tooltip.setAttribute('aria-hidden', 'true');
  }

  function applyTransform() {
    const cx = 490;
    const cy = 520;
    panZoomGroup.setAttribute(
      'transform',
      `translate(${state.panX} ${state.panY}) translate(${cx} ${cy}) scale(${state.zoom}) translate(${-cx} ${-cy})`
    );
  }

  function setupZoomPan() {
    document.getElementById('zoom-in-btn').addEventListener('click', () => {
      state.zoom = Math.min(2.6, +(state.zoom + 0.25).toFixed(2));
      applyTransform();
    });
    document.getElementById('zoom-out-btn').addEventListener('click', () => {
      state.zoom = Math.max(1, +(state.zoom - 0.25).toFixed(2));
      if (state.zoom === 1) {
        state.panX = 0;
        state.panY = 0;
      }
      applyTransform();
    });
    document.getElementById('zoom-reset-btn').addEventListener('click', () => {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      applyTransform();
    });

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origPanX = 0;
    let origPanY = 0;

    svgEl.addEventListener('mousedown', (e) => {
      if (state.zoom <= 1) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      origPanX = state.panX;
      origPanY = state.panY;
      svgEl.classList.add('is-panning');
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const rect = svgEl.getBoundingClientRect();
      const scaleFactor = 1055 / (rect.width || 600);
      state.panX = Math.max(-280, Math.min(280, origPanX + dx * scaleFactor));
      state.panY = Math.max(-280, Math.min(280, origPanY + dy * scaleFactor));
      applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (dragging) {
        dragging = false;
        svgEl.classList.remove('is-panning');
      }
    });
  }

  function updateDualPhasePanel(fromZero = false) {
    const uid = state.selectedUnitId;
    const isDistrict = Boolean(uid && unitById[uid]);
    const unit = isDistrict ? unitById[uid] : null;
    const stats = isDistrict ? DATA.unitStats[uid] : null;

    resetScopeBtn.hidden = !isDistrict;
    clearPinBtn.hidden = !isDistrict;
    districtDropdown.value = isDistrict ? uid : 'all';

    if (isDistrict) {
      scopeBadge.textContent = unit.type === 'ut' ? 'UT Administrative Unit' : 'Tamil Nadu District';
      scopeUnitCount.textContent = `Phase 1 Rank #${p1RankedIds.indexOf(uid) + 1}`;
      scopeTitle.textContent = `${unit.name} — Screening Details`;

      animateNumber(scopeUniverseSchools, stats.totalDistrictSchools, 550, '', fromZero);
      animateNumber(scopeCombinedSchools, stats.combinedSchools, 550, '', fromZero);
      animateNumber(scopeCombinedStudents, stats.combinedStudents, 650, '', fromZero);

      const combSch = stats.combinedSchools;
      const p1Pct = combSch > 0 ? Math.round((stats.p1Schools / combSch) * 100) : 0;
      const p2Pct = combSch > 0 ? 100 - p1Pct : 0;
      ratioFillP1.style.width = `${p1Pct}%`;
      ratioFillP2.style.width = `${p2Pct}%`;
      ratioP1Pct.textContent = `${p1Pct}%`;
      ratioP2Pct.textContent = `${p2Pct}%`;
    } else {
      scopeBadge.textContent =
        state.viewMode === 'phase1'
          ? 'Phase 1 Statewide View'
          : state.viewMode === 'phase2'
            ? 'Phase 2 Statewide View'
            : 'Statewide Overview';
      scopeUnitCount.textContent = '40 / 40 Units';
      scopeTitle.textContent = 'Tamil Nadu & UT — All Units';

      const m = DATA.meta;
      animateNumber(scopeUniverseSchools, m.totalDistrictSchoolsUniverse, 650, '', fromZero);
      animateNumber(scopeCombinedSchools, m.combined.totalSchoolsCovered, 650, '', fromZero);
      animateNumber(scopeCombinedStudents, m.combined.totalStudentsScreened, 750, '', fromZero);

      const p1Pct = Math.round((m.phase1.totalSchools / m.combined.totalSchoolsCovered) * 100);
      const p2Pct = 100 - p1Pct;
      ratioFillP1.style.width = `${p1Pct}%`;
      ratioFillP2.style.width = `${p2Pct}%`;
      ratioP1Pct.textContent = `${p1Pct}%`;
      ratioP2Pct.textContent = `${p2Pct}%`;
    }

    combinedRatioWrap.hidden = state.viewMode !== 'all';

    const p1Schools = isDistrict ? stats.p1Schools : DATA.meta.phase1.totalSchools;
    const p1Students = isDistrict ? stats.p1Students : DATA.meta.phase1.totalStudents;
    const p1Avg = p1Schools > 0 ? Math.round(p1Students / p1Schools) : 0;

    animateNumber(p1SchoolsVal, p1Schools, 600, '', fromZero);
    animateNumber(p1StudentsVal, p1Students, 700, '', fromZero);
    animateNumber(p1AvgVal, p1Avg, 550, '', fromZero);

    if (isDistrict) {
      animateNumber(p1ExtraVal, p1RankedIds.indexOf(uid) + 1, 500, '#', fromZero);
      p1ExtraLbl.textContent = 'Phase 1 Rank';
    } else {
      animateNumber(p1ExtraVal, DATA.meta.phase1.activeDistricts, 550, '', fromZero);
      p1ExtraLbl.textContent = 'Active Districts';
    }

    const p2Cov = isDistrict ? stats.p2CoveredSchools : DATA.meta.phase2.coveredSchools;
    const p2Stu = isDistrict ? stats.p2Students : DATA.meta.phase2.studentsScreened;
    const p2Col = isDistrict ? stats.p2Colleges : DATA.meta.phase2.totalColleges;
    const p2Doc = isDistrict ? stats.p2Doctors : DATA.meta.phase2.totalDoctors;

    animateNumber(p2SchoolsVal, p2Cov, 600, '', fromZero);
    animateNumber(p2StudentsVal, p2Stu, 700, '', fromZero);
    animateNumber(p2CollegesVal, p2Col, 550, '', fromZero);
    animateNumber(p2DoctorsVal, p2Doc, 650, '', fromZero);

    renderPhase1SchoolList();
    renderPhase2SchoolList();
  }

  function renderPhase1SchoolList() {
    const uid = state.selectedUnitId;
    const source = uid ? (p1ByDist[uid] || []) : DATA.phase1Schools;
    const q = state.p1Search.trim().toLowerCase();

    const filtered = q
      ? source.filter(
          (s) =>
            s.school.toLowerCase().includes(q) ||
            (unitById[s.districtId]?.name.toLowerCase().includes(q)) ||
            s.date.includes(q)
        )
      : source;

    p1ListCount.textContent = fmt(filtered.length);

    if (!filtered.length) {
      p1SchoolList.innerHTML = `<div class="empty-list-msg">No Phase 1 schools match this filter.</div>`;
      return;
    }

    const limit = 100;
    const slice = filtered.slice(0, limit);

    p1SchoolList.innerHTML = slice
      .map(
        (s) => `
      <div class="school-item">
        <div class="school-item-top">
          <span class="school-item-name">${escapeHtml(s.school)}</span>
          <span class="school-count-badge badge-p1">${fmt(s.students)} stu</span>
        </div>
        <div class="school-item-meta">
          <span>${escapeHtml(s.date)}</span>
          ${!uid ? `<span>&bull; ${escapeHtml(unitById[s.districtId]?.name || s.districtId)}</span>` : ''}
        </div>
      </div>`
      )
      .join('');

    if (filtered.length > limit) {
      p1SchoolList.insertAdjacentHTML(
        'beforeend',
        `<div class="list-truncation-note">Showing top ${limit} of ${fmt(filtered.length)} schools. Click a district or search to narrow down.</div>`
      );
    }
  }

  function renderPhase2SchoolList() {
    const uid = state.selectedUnitId;
    const source = uid ? (p2ByDist[uid] || []) : DATA.phase2Schools;
    const q = state.p2Search.trim().toLowerCase();

    const filtered = q
      ? source.filter(
          (s) =>
            s.school.toLowerCase().includes(q) ||
            s.college.toLowerCase().includes(q) ||
            (unitById[s.districtId]?.name.toLowerCase().includes(q)) ||
            s.date.includes(q)
        )
      : source;

    p2ListCount.textContent = fmt(filtered.length);

    if (!filtered.length) {
      const msg =
        uid && DATA.unitStats[uid].p2CoveredSchools === 0
          ? `No Phase 2 completed schools recorded in ${unitById[uid].name} yet.`
          : 'No Phase 2 schools match this filter.';
      p2SchoolList.innerHTML = `<div class="empty-list-msg">${escapeHtml(msg)}</div>`;
      return;
    }

    const limit = 100;
    const slice = filtered.slice(0, limit);

    p2SchoolList.innerHTML = slice
      .map(
        (s) => `
      <div class="school-item">
        <div class="school-item-top">
          <span class="school-item-name">${escapeHtml(s.school)}</span>
          <span class="school-count-badge badge-p2">${fmt(s.studentsScreened)} stu</span>
        </div>
        <div class="school-item-meta">
          <span>${escapeHtml(s.date)}</span>
          ${!uid ? `<span>&bull; ${escapeHtml(unitById[s.districtId]?.name || s.districtId)}</span>` : ''}
          <span>&bull; ${s.doctors > 0 ? `${s.doctors} Drs` : 'Drs N/A'}</span>
        </div>
        <div class="school-college-line">${escapeHtml(s.college)}</div>
      </div>`
      )
      .join('');

    if (filtered.length > limit) {
      p2SchoolList.insertAdjacentHTML(
        'beforeend',
        `<div class="list-truncation-note">Showing top ${limit} of ${fmt(filtered.length)} schools. Click a district or search to narrow down.</div>`
      );
    }
  }

  function renderDistrictsTable() {
    const q = state.tableSearch.trim().toLowerCase();
    const rows = allUnits
      .map((u) => ({ unit: u, ...DATA.unitStats[u.id] }))
      .filter((r) => !q || r.unit.name.toLowerCase().includes(q));

    rows.sort((a, b) => {
      const key = state.tableSortKey;
      const cmp = key === 'name' ? a.unit.name.localeCompare(b.unit.name) : (a[key] || 0) - (b[key] || 0);
      return state.tableSortDir === 'asc' ? cmp : -cmp;
    });

    districtsTbody.innerHTML = '';
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      if (r.unit.id === state.selectedUnitId) tr.classList.add('is-selected-row');
      tr.innerHTML = `
        <td>
          <div class="dist-cell-name">
            <span>${escapeHtml(r.unit.name)}</span>
            ${r.unit.type === 'ut' ? '<span class="ut-mini-tag">UT</span>' : ''}
          </div>
        </td>
        <td class="num-col">${fmt(r.totalDistrictSchools)}</td>
        <td class="num-col"><strong>${fmt(r.p1Schools)}</strong></td>
        <td class="num-col">${fmt(r.p1Students)}</td>
        <td class="num-col"><strong>${fmt(r.p2CoveredSchools)}</strong></td>
        <td class="num-col">${fmt(r.p2Students)}</td>
        <td class="num-col">${fmt(r.p2Colleges)}</td>
        <td class="num-col"><strong>${fmt(r.combinedSchools)}</strong></td>
      `;
      tr.addEventListener('mouseenter', () => {
        state.tableHoveredUnitId = r.unit.id;
        updateMapVisualStates();
      });
      tr.addEventListener('mouseleave', () => {
        if (state.tableHoveredUnitId === r.unit.id) {
          state.tableHoveredUnitId = null;
          updateMapVisualStates();
        }
      });
      tr.addEventListener('click', () => {
        selectUnit(r.unit.id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      districtsTbody.appendChild(tr);
    });
  }

  function exportDistrictCsv() {
    const header = [
      'District / UT',
      'Type',
      'Total Schools in District',
      'Phase 1 Schools Covered',
      'Phase 1 Students Screened',
      'Phase 2 Schools Covered',
      'Phase 2 Students Screened',
      'Phase 2 Dental Colleges',
      'Phase 2 Doctors Attended',
      'Combined Schools Screened',
      'Combined Students Screened',
    ];
    const lines = [header.join(',')];
    allUnits.forEach((u) => {
      const s = DATA.unitStats[u.id];
      lines.push(
        [
          `"${u.name}"`,
          u.type === 'ut' ? 'UT Unit' : 'TN District',
          s.totalDistrictSchools,
          s.p1Schools,
          s.p1Students,
          s.p2CoveredSchools,
          s.p2Students,
          s.p2Colleges,
          s.p2Doctors,
          s.combinedSchools,
          s.combinedStudents,
        ].join(',')
      );
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tn-oral-health-screening-phase1-phase2.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function renderColleges() {
    const q = state.collegeSearch.trim().toLowerCase();
    const list = DATA.phase2Colleges.filter((c) => !q || c.name.toLowerCase().includes(q));

    collegesGrid.innerHTML = '';
    list.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'college-card';
      if (state.selectedCollegeName === c.name) btn.classList.add('is-active');
      btn.innerHTML = `
        <div class="college-card-title">${c.sno}. ${escapeHtml(c.name)}</div>
        <div class="college-card-metrics">
          <span><strong>${fmt(c.schoolsCompleted)}</strong> Schools</span>
          <span><strong>${fmt(c.studentsScreened)}</strong> Screened</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        state.selectedCollegeName = state.selectedCollegeName === c.name ? null : c.name;
        renderColleges();
        renderCollegeDrawer();
      });
      collegesGrid.appendChild(btn);
    });
  }

  function renderCollegeDrawer() {
    const cname = state.selectedCollegeName;
    if (!cname) {
      collegeDrawer.hidden = true;
      collegesLayout.classList.remove('has-drawer');
      return;
    }

    const col = DATA.phase2Colleges.find((c) => c.name === cname);
    if (!col) return;

    const visited = DATA.phase2Schools.filter((s) => s.college === cname);
    const districtsCovered = new Set(visited.map((s) => unitById[s.districtId]?.name || s.districtId));

    drawerCollegeName.textContent = col.name;
    drawerCollegeStats.innerHTML = `
      <div class="phase-kpi"><span class="kpi-num">${fmt(col.schoolsCompleted)}</span><span class="kpi-lbl">Schools Done</span></div>
      <div class="phase-kpi"><span class="kpi-num">${fmt(col.studentsScreened)}</span><span class="kpi-lbl">Students Screened</span></div>
      <div class="phase-kpi"><span class="kpi-num">${districtsCovered.size}</span><span class="kpi-lbl">Districts Visited</span></div>
    `;

    drawerCollegeSchools.innerHTML = visited
      .map(
        (s) => `
      <div class="school-item">
        <div class="school-item-top">
          <span class="school-item-name">${escapeHtml(s.school)}</span>
          <span class="school-count-badge badge-p2">${fmt(s.studentsScreened)} stu</span>
        </div>
        <div class="school-item-meta">
          <span>${escapeHtml(s.date)}</span>
          <span>&bull; ${escapeHtml(unitById[s.districtId]?.name || s.districtId)}</span>
          <span>&bull; ${s.doctors} Drs</span>
        </div>
      </div>`
      )
      .join('');

    collegeDrawer.hidden = false;
    collegesLayout.classList.add('has-drawer');
  }

  function renderTimeline() {
    const isP2 = state.timelinePhase === 'p2';
    const data = isP2 ? DATA.phase2Daily : DATA.phase1Daily;
    const maxSchools = Math.max(...data.map((d) => d.schools), 1);
    const peakSchoolsDay = data.reduce((best, cur) => (cur.schools > best.schools ? cur : best), data[0]);
    const peakStudentsDay = data.reduce((best, cur) => (cur.students > best.students ? cur : best), data[0]);

    if (isP2) {
      timelineSummary.innerHTML = `
        <span><strong>Oral Health Screening Phase 2:</strong> ${data.length} screening days (${escapeHtml(data[0].date)} – ${escapeHtml(data[data.length - 1].date)})</span>
        <span>&bull; Peak day: <strong>${fmt(peakSchoolsDay.schools)} schools</strong> (${escapeHtml(peakSchoolsDay.date)}) / <strong>${fmt(peakStudentsDay.students)} students</strong> (${escapeHtml(peakStudentsDay.date)})</span>
      `;
    } else {
      timelineSummary.innerHTML = `
        <span><strong>Oral Health Screening Phase 1:</strong> ${data.length} screening days (${escapeHtml(data[0].date)} – ${escapeHtml(data[data.length - 1].date)})</span>
        <span>&bull; Peak day: <strong>${fmt(peakSchoolsDay.schools)} schools</strong> &amp; <strong>${fmt(peakStudentsDay.students)} students</strong> (${escapeHtml(peakStudentsDay.date)})</span>
      `;
    }

    timelineBars.innerHTML = data
      .map((d) => {
        const pct = Math.max(8, Math.round((d.schools / maxSchools) * 100));
        return `
        <div class="day-bar-card">
          <div class="day-date">${escapeHtml(d.date)}</div>
          <div class="day-bar-track">
            <div class="day-bar-fill ${isP2 ? 'is-p2' : 'is-p1'}" style="height: ${pct}%"></div>
          </div>
          <div class="day-meta">
            <div><strong>${fmt(d.schools)}</strong> schools</div>
            <div>${fmt(d.students)} students</div>
            <div>${fmt(d.districts)} districts</div>
          </div>
        </div>`;
      })
      .join('');
  }

  function selectUnit(uid) {
    state.selectedUnitId = uid || null;
    updateMapVisualStates();
    updateDualPhasePanel(false);
    renderDistrictsTable();
  }

  function stepUnit(dir) {
    if (!state.selectedUnitId) {
      selectUnit(dir > 0 ? allUnits[0].id : allUnits[allUnits.length - 1].id);
      return;
    }
    const idx = allUnits.findIndex((u) => u.id === state.selectedUnitId);
    const nextIdx = (idx + dir + allUnits.length) % allUnits.length;
    selectUnit(allUnits[nextIdx].id);
  }

  function bindEvents() {
    document.querySelectorAll('.view-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => setViewMode(btn.dataset.viewMode));
    });

    focusP1MapBtn.addEventListener('click', () => {
      setViewMode(state.viewMode === 'phase1' ? 'all' : 'phase1');
    });
    focusP2MapBtn.addEventListener('click', () => {
      setViewMode(state.viewMode === 'phase2' ? 'all' : 'phase2');
    });

    document.querySelectorAll('.spotlight-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.spotlight = chip.dataset.spotlight;
        if (state.spotlight !== 'none') state.selectedUnitId = null;
        document.querySelectorAll('.spotlight-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
        updateMapVisualStates();
        updateDualPhasePanel(false);
      });
    });

    searchInput.addEventListener('input', () => renderAutocomplete(searchInput.value));
    searchInput.addEventListener('focus', () => {
      if (searchInput.value.trim()) renderAutocomplete(searchInput.value);
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-input-wrap')) autoBox.hidden = true;
    });

    districtDropdown.addEventListener('change', () => {
      const val = districtDropdown.value;
      selectUnit(val === 'all' ? null : val);
    });

    resetScopeBtn.addEventListener('click', () => selectUnit(null));
    clearPinBtn.addEventListener('click', () => selectUnit(null));
    prevDistBtn.addEventListener('click', () => stepUnit(-1));
    nextDistBtn.addEventListener('click', () => stepUnit(1));

    document.querySelectorAll('[data-label-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.labelMode = btn.dataset.labelMode;
        document.querySelectorAll('[data-label-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
        renderDistrictsAndLabels();
        updateMapVisualStates();
      });
    });

    p1SchoolSearch.addEventListener('input', () => {
      state.p1Search = p1SchoolSearch.value;
      renderPhase1SchoolList();
    });
    p2SchoolSearch.addEventListener('input', () => {
      state.p2Search = p2SchoolSearch.value;
      renderPhase2SchoolList();
    });

    document.querySelectorAll('.hub-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        document.querySelectorAll('.hub-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        ['districts', 'colleges', 'timeline'].forEach((name) => {
          document.getElementById(`tab-panel-${name}`).hidden = name !== target;
          document.getElementById(`hub-actions-${name}`).hidden = name !== target;
        });
      });
    });

    tableSearch.addEventListener('input', () => {
      state.tableSearch = tableSearch.value;
      renderDistrictsTable();
    });
    exportCsvBtn.addEventListener('click', exportDistrictCsv);

    document.querySelectorAll('#districts-table thead th[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.tableSortKey === key) {
          state.tableSortDir = state.tableSortDir === 'desc' ? 'asc' : 'desc';
        } else {
          state.tableSortKey = key;
          state.tableSortDir = key === 'name' ? 'asc' : 'desc';
        }
        document.querySelectorAll('#districts-table thead th').forEach((h) => {
          h.classList.remove('is-sorted-asc', 'is-sorted-desc');
        });
        th.classList.add(state.tableSortDir === 'asc' ? 'is-sorted-asc' : 'is-sorted-desc');
        renderDistrictsTable();
      });
    });

    collegeSearch.addEventListener('input', () => {
      state.collegeSearch = collegeSearch.value;
      renderColleges();
    });
    closeCollegeDrawer.addEventListener('click', () => {
      state.selectedCollegeName = null;
      renderColleges();
      renderCollegeDrawer();
    });

    document.querySelectorAll('[data-timeline-phase]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.timelinePhase = btn.dataset.timelinePhase;
        document.querySelectorAll('[data-timeline-phase]').forEach((b) => b.classList.toggle('is-active', b === btn));
        renderTimeline();
      });
    });

    svgEl.addEventListener('click', (e) => {
      if (e.target === svgEl) {
        selectUnit(null);
      }
    });
  }

  function init() {
    animateNumber(hdrTotalSchools, DATA.meta.combined.totalSchoolsCovered, 950, '', true);
    animateNumber(hdrTotalStudents, DATA.meta.combined.totalStudentsScreened, 1050, '', true);
    animateNumber(hdrUniverseSchools, DATA.meta.totalDistrictSchoolsUniverse, 950, '', true);

    setupZoomPan();
    bindEvents();
    setViewMode('all');
    updateDualPhasePanel(true);
    renderDistrictsTable();
    renderColleges();
    renderTimeline();
  }

  init();
})();
