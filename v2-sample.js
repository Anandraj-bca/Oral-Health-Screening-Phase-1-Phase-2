(function () {
  const DATA = window.TN_DENTAL_DATA;
  if (!DATA) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const allUnits = [...DATA.districts, ...DATA.utUnits].sort((a, b) => a.name.localeCompare(b.name));
  const unitById = Object.fromEntries(allUnits.map((u) => [u.id, u]));

  const p1ByDist = {};
  DATA.phase1Schools.forEach((s) => (p1ByDist[s.districtId] ||= []).push(s));
  const p2ByDist = {};
  DATA.phase2Schools.forEach((s) => (p2ByDist[s.districtId] ||= []).push(s));

  const allSchoolsCombined = [
    ...DATA.phase1Schools.map((s) => ({ ...s, phase: 'p1', studentsCount: s.students })),
    ...DATA.phase2Schools.map((s) => ({ ...s, phase: 'p2', studentsCount: s.studentsScreened })),
  ];

  // Coastal / fine-tuned label positions so ALL 38 districts stay big, bold, and non-overlapping
  const LABEL_OVERRIDES = {
    chennai: { x: 922, y: 184, coastal: true },
    nagapattinam: { x: 882, y: 568, coastal: true, anchorX: 786, anchorY: 568 },
    chengalpattu: { x: 786, y: 222 },
    dharmapuri: { x: 460, y: 285 },
    cuddalore: { x: 712, y: 368 },
    thanjavur: { x: 646, y: 526 },
    tirunelveli: { x: 324, y: 842 },
  };

  const state = {
    activePage: 'dashboard',
    viewMode: 'all', // 'all' | 'phase1' | 'phase2'
    selectedUnitId: null,
    hoveredUnitId: null,
    labelMode: 'names', // 'names' | 'counts'
    qtTab: 'districts',
    distSortKey: 'combinedSchools',
    distSortDir: 'desc',
    distSearch: '',
    collegeSearch: '',
    selectedCollege: null,
    schoolPhaseFilter: 'all',
    schoolDistFilter: 'all',
    schoolSearch: '',
    tlPhase: 'p2',
    zoom: 1,
    panX: 0,
    panY: 0,
  };

  function fmt(n) {
    return Number(n || 0).toLocaleString('en-IN');
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  }

  const animMap = new WeakMap();
  function animateNumber(el, targetValue, duration = 650, fromZero = false) {
    if (!el) return;
    const target = Number(targetValue) || 0;
    const prev = animMap.get(el);
    if (prev) cancelAnimationFrame(prev);

    const startVal = fromZero ? 0 : Number(el.dataset.cur ?? target);
    if (startVal === target && !fromZero) {
      el.textContent = fmt(target);
      el.dataset.cur = String(target);
      return;
    }

    const t0 = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(startVal + (target - startVal) * eased);
      el.textContent = fmt(val);
      el.dataset.cur = String(val);
      if (p < 1) {
        animMap.set(el, requestAnimationFrame(tick));
      } else {
        el.textContent = fmt(target);
        el.dataset.cur = String(target);
        animMap.delete(el);
      }
    }
    animMap.set(el, requestAnimationFrame(tick));
  }

  // ==================== Coverage Map Colors ====================
  const DEFAULT_MAP_PALETTE = {
    both: '#0F766E',
    p1Only: '#34D399',
    p2Only: '#A7F3D0',
    none: '#E2E8F0',
    p1View: '#EBDAB3',
    p1None: '#FAF4E8',
    p1Label: 'Warm Sand',
    p2View: '#D4C7F5',
    p2None: '#F3F0FC',
    p2Label: 'Lavender',
  };

  function getMapPalette() {
    return window.TN_MAP_PALETTE ? { ...DEFAULT_MAP_PALETTE, ...window.TN_MAP_PALETTE } : DEFAULT_MAP_PALETTE;
  }

  function getDistrictColor(id) {
    const pal = getMapPalette();
    const s = DATA.unitStats[id];
    const hasP1 = s.p1Schools > 0;
    const hasP2 = s.p2CoveredSchools > 0;

    if (state.viewMode === 'phase1') {
      return hasP1 ? pal.p1View : pal.p1None;
    }
    if (state.viewMode === 'phase2') {
      return hasP2 ? pal.p2View : pal.p2None;
    }
    // All Data: Coverage Coloring
    if (hasP1 && hasP2) return pal.both;
    if (hasP1) return pal.p1Only;
    if (hasP2) return pal.p2Only;
    return pal.none;
  }

  function renderLegendSvg() {
    const pal = getMapPalette();
    const legTitle = document.getElementById('svg-leg-title');
    const legItems = document.getElementById('svg-leg-items');
    legItems.innerHTML = '';

    let rows = [];
    if (state.viewMode === 'phase1') {
      legTitle.textContent = `Phase 1 Map (${pal.p1Label})`;
      rows = [
        { color: pal.p1View, label: 'Phase 1 Covered' },
        { color: pal.p1None, label: 'Not Covered' },
      ];
    } else if (state.viewMode === 'phase2') {
      legTitle.textContent = `Phase 2 Map (${pal.p2Label})`;
      rows = [
        { color: pal.p2View, label: 'Phase 2 Completed' },
        { color: pal.p2None, label: 'Pending Districts' },
      ];
    } else {
      legTitle.textContent = 'Screening Coverage';
      rows = [
        { color: pal.both, label: 'Both Phases (P1 & P2)' },
        { color: pal.p1Only, label: 'Phase 1 Only (P1)' },
        { color: pal.p2Only, label: 'Phase 2 Only (P2)' },
        { color: pal.none, label: 'Not Yet Covered' },
      ];
    }

    rows.forEach((r, i) => {
      const y = 42 + i * 25;
      legItems.appendChild(
        svgEl('rect', { x: 16, y, width: 22, height: 14, rx: 4, fill: r.color, stroke: '#cbd5e1', 'stroke-width': 0.8 })
      );
      const txt = svgEl('text', { x: 46, y: y + 11, class: 'svg-leg-lbl' });
      txt.textContent = r.label;
      legItems.appendChild(txt);
    });
  }

  // ==================== Map Rendering ====================
  const tnSvg = document.getElementById('tn-svg');
  const panZoom = document.getElementById('map-pan-zoom');
  const districtsLayer = document.getElementById('districts-layer');
  const highlightLayer = document.getElementById('highlight-layer');
  const labelsLayer = document.getElementById('labels-layer');
  const utBoxLayer = document.getElementById('ut-box-layer');
  const mapCanvas = document.getElementById('map-canvas');
  const tooltip = document.getElementById('hover-tooltip');

  function renderMap() {
    districtsLayer.innerHTML = '';
    labelsLayer.innerHTML = '';

    DATA.districts.forEach((d, idx) => {
      const s = DATA.unitStats[d.id];
      const cascadeSec = (0.12 + Math.max(0, Math.min(1, (d.labelY - 120) / 830)) * 0.32).toFixed(2);
      const labelSec = (Number(cascadeSec) + 0.08).toFixed(2);
      const g = svgEl('g', {
        class: 'dist-group',
        'data-id': d.id,
        tabindex: '0',
        role: 'button',
        style: `--cascade-d: ${cascadeSec}s;`,
        'aria-label': `${d.name}: Phase 1 ${s.p1Schools} schools, Phase 2 ${s.p2CoveredSchools} schools`,
      });

      const p = svgEl('path', {
        class: 'dist-path',
        d: d.path,
        fill: getDistrictColor(d.id),
      });
      g.appendChild(p);
      attachHoverClick(g, d);
      districtsLayer.appendChild(g);

      // Floating Label Pill (ALL 38 districts always visible!)
      const showAllCounts = state.labelMode === 'counts';
      const ov = LABEL_OVERRIDES[d.id];
      const lx = ov ? ov.x : d.labelX;
      const ly = ov ? ov.y : d.labelY;

      const lg = svgEl('g', { class: 'map-lbl-group', 'data-id': d.id, style: `--label-d: ${labelSec}s;` });
      if (ov && ov.coastal) {
        const ax = ov.anchorX ?? d.labelX;
        const ay = ov.anchorY ?? d.labelY;
        lg.appendChild(svgEl('path', { d: `M ${ax},${ay} L ${lx - 36},${ly}`, stroke: '#0f172a', 'stroke-width': 1.25, 'stroke-dasharray': '3 2', fill: 'none' }));
        lg.appendChild(svgEl('circle', { cx: ax, cy: ay, r: 3.6, fill: '#f59e0b', stroke: '#ffffff', 'stroke-width': 1.5 }));
      }

      const bob = svgEl('g', { class: 'map-lbl-bob', style: `--d: ${((idx % 7) * 0.45).toFixed(2)}s;` });
      const subStr =
        state.viewMode === 'phase1'
          ? `P1: ${s.p1Schools}`
          : state.viewMode === 'phase2'
            ? `P2: ${s.p2CoveredSchools}`
            : `P1:${s.p1Schools} · P2:${s.p2CoveredSchools}`;

      const displayName = d.name;
      const isLong = displayName.length >= 12;
      const charW = isLong ? 5.3 : 6.0;
      const pillW = Math.max(52, Math.round(Math.max(displayName.length * charW, showAllCounts ? subStr.length * 4.8 : 0) + 16));
      const pillH = showAllCounts ? 27 : 19;

      bob.appendChild(svgEl('rect', { class: 'lbl-pill-bg', x: lx - pillW / 2, y: ly - pillH / 2, width: pillW, height: pillH, rx: 8 }));

      const nameEl = svgEl('text', { class: isLong ? 'lbl-name is-long' : 'lbl-name', x: lx, y: showAllCounts ? ly - 5 : ly });
      nameEl.textContent = displayName;
      bob.appendChild(nameEl);

      if (showAllCounts) {
        const subEl = svgEl('text', { class: 'lbl-sub', x: lx, y: ly + 6.5 });
        subEl.textContent = subStr;
        bob.appendChild(subEl);
      }

      lg.appendChild(bob);
      labelsLayer.appendChild(lg);
    });

    renderUtFloatingBox();
    renderLegendSvg();
    updateMapStates();
  }

  function renderUtFloatingBox() {
    utBoxLayer.innerHTML = '';

    // Leader lines from Puducherry (765,386) & Karaikal (776,478) to the UT Box
    utBoxLayer.appendChild(svgEl('path', { d: 'M 765,386 L 822,375', stroke: '#0f766e', 'stroke-width': 1.2, 'stroke-dasharray': '3 3', fill: 'none' }));
    utBoxLayer.appendChild(svgEl('circle', { cx: 765, cy: 386, r: 4, fill: '#0f766e', stroke: '#fff', 'stroke-width': 1.5 }));
    utBoxLayer.appendChild(svgEl('path', { d: 'M 776,478 L 822,455', stroke: '#0f766e', 'stroke-width': 1.2, 'stroke-dasharray': '3 3', fill: 'none' }));
    utBoxLayer.appendChild(svgEl('circle', { cx: 776, cy: 478, r: 4, fill: '#0f766e', stroke: '#fff', 'stroke-width': 1.5 }));

    const box = svgEl('g', { transform: 'translate(822, 318)' });
    box.appendChild(svgEl('rect', { x: 0, y: 0, width: 162, height: 158, rx: 12, fill: '#ffffff', stroke: '#cbd5e1', 'stroke-width': 1.2, filter: 'url(#label-shadow)' }));
    box.appendChild(svgEl('rect', { x: 8, y: 8, width: 146, height: 22, rx: 7, fill: '#dcfce7' }));
    const head = svgEl('text', { x: 81, y: 22.5, 'text-anchor': 'middle', style: 'font-size:10px; font-weight:800; fill:#0f766e;' });
    head.textContent = 'UT Units';
    box.appendChild(head);

    DATA.utUnits.forEach((u, idx) => {
      const s = DATA.unitStats[u.id];
      const ry = 38 + idx * 58;
      const ug = svgEl('g', { class: 'dist-group', 'data-id': u.id, tabindex: '0', role: 'button' });
      ug.appendChild(svgEl('rect', { x: 8, y: ry, width: 146, height: 50, rx: 9, fill: '#f8fafc', stroke: '#e2e8f0', 'stroke-width': 1 }));
      const nm = svgEl('text', { x: 18, y: ry + 20, style: 'font-size:11px; font-weight:800; fill:#0f172a;' });
      nm.textContent = u.name;
      ug.appendChild(nm);

      const sb = svgEl('text', { x: 18, y: ry + 37, style: 'font-size:9.2px; font-weight:700; fill:#0f766e;' });
      sb.textContent =
        state.viewMode === 'phase1'
          ? `Phase 1: ${s.p1Schools} Sch`
          : state.viewMode === 'phase2'
            ? `Phase 2: ${s.p2CoveredSchools} Sch`
            : `P1: ${s.p1Schools}  |  P2: ${s.p2CoveredSchools}`;
      ug.appendChild(sb);

      attachHoverClick(ug, u);
      box.appendChild(ug);
    });

    utBoxLayer.appendChild(box);
  }

  function attachHoverClick(el, unit) {
    el.addEventListener('mouseenter', (e) => {
      state.hoveredUnitId = unit.id;
      showTooltip(unit, e);
      updateMapStates();
    });
    el.addEventListener('mousemove', positionTooltip);
    el.addEventListener('mouseleave', () => {
      if (state.hoveredUnitId === unit.id) {
        state.hoveredUnitId = null;
        hideTooltip();
        updateMapStates();
      }
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      selectUnit(state.selectedUnitId === unit.id ? null : unit.id);
    });
  }

  function updateMapStates() {
    const sel = state.selectedUnitId;
    districtsLayer.querySelectorAll('.dist-group').forEach((g) => {
      const id = g.dataset.id;
      g.classList.toggle('is-selected', id === sel);
      g.classList.toggle('is-dimmed', Boolean(sel && id !== sel));
    });
    labelsLayer.querySelectorAll('.map-lbl-group').forEach((lg) => {
      const id = lg.dataset.id;
      lg.classList.toggle('is-selected', id === sel);
      lg.classList.toggle('is-dimmed', Boolean(sel && id !== sel));
    });

    highlightLayer.innerHTML = '';
    [sel, state.hoveredUnitId].filter(Boolean).forEach((uid) => {
      const u = unitById[uid];
      if (!u || u.type !== 'district') return;
      highlightLayer.appendChild(svgEl('path', { d: u.path, fill: 'none', stroke: '#0f172a', 'stroke-width': uid === sel ? 2.5 : 1.8, 'stroke-linejoin': 'round' }));
    });
  }

  // ==================== Tooltip ====================
  function showTooltip(unit, e) {
    const s = DATA.unitStats[unit.id];
    document.getElementById('tt-dot').style.background = getDistrictColor(unit.id);
    document.getElementById('tt-name').textContent = unit.name;
    document.getElementById('tt-tag').textContent = unit.type === 'ut' ? 'UT Unit' : 'TN District';

    const boxes = document.getElementById('tt-boxes');
    const b1 = document.getElementById('tt-p1-box');
    const b2 = document.getElementById('tt-p2-box');

    if (state.viewMode === 'phase1') {
      boxes.classList.add('is-single');
      b1.hidden = false;
      b2.hidden = true;
      document.getElementById('tt-p1-sch').textContent = `${fmt(s.p1Schools)} Schools Completed`;
      document.getElementById('tt-p1-stu').textContent = `${fmt(s.p1Students)} students screened`;
      document.getElementById('tt-foot').innerHTML = `Total Schools in District: <strong>${fmt(s.totalDistrictSchools)}</strong>`;
    } else if (state.viewMode === 'phase2') {
      boxes.classList.add('is-single');
      b1.hidden = true;
      b2.hidden = false;
      document.getElementById('tt-p2-sch').textContent = `${fmt(s.p2CoveredSchools)} Schools Completed`;
      document.getElementById('tt-p2-stu').textContent = `${fmt(s.p2Students)} students · ${fmt(s.p2Colleges)} colleges`;
      document.getElementById('tt-foot').innerHTML = `Total Schools in District: <strong>${fmt(s.totalDistrictSchools)}</strong>`;
    } else {
      boxes.classList.remove('is-single');
      b1.hidden = false;
      b2.hidden = false;
      document.getElementById('tt-p1-sch').textContent = `${fmt(s.p1Schools)} Schools`;
      document.getElementById('tt-p1-stu').textContent = `${fmt(s.p1Students)} students`;
      document.getElementById('tt-p2-sch').textContent = `${fmt(s.p2CoveredSchools)} Schools`;
      document.getElementById('tt-p2-stu').textContent = `${fmt(s.p2Students)} students`;
      document.getElementById('tt-foot').innerHTML = `Combined: <strong>${fmt(s.combinedSchools)}</strong> &middot; Total Schools: <strong>${fmt(s.totalDistrictSchools)}</strong>`;
    }

    tooltip.classList.add('is-visible');
    tooltip.setAttribute('aria-hidden', 'false');
    positionTooltip(e);
  }

  function positionTooltip(e) {
    const r = mapCanvas.getBoundingClientRect();
    const w = tooltip.offsetWidth || 266;
    const h = tooltip.offsetHeight || 140;
    let x = e.clientX - r.left + 14;
    let y = e.clientY - r.top - h / 2;
    if (x + w > r.width - 8) x = e.clientX - r.left - w - 14;
    if (x < 8) x = 8;
    if (y < 8) y = 8;
    if (y + h > r.height - 8) y = r.height - h - 8;
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  function hideTooltip() {
    tooltip.classList.remove('is-visible');
    tooltip.setAttribute('aria-hidden', 'true');
  }

  // ==================== Overview, Phase Cards, Donut & Top 5 ====================
  function updateDashboardPanels(fromZero = false) {
    const uid = state.selectedUnitId;
    const u = uid ? unitById[uid] : null;
    const s = u ? DATA.unitStats[uid] : null;

    document.getElementById('reset-btn').hidden = !u;
    document.getElementById('clear-btn').hidden = !u;
    document.getElementById('district-select').value = uid || 'all';

    const totalArea = u ? s.totalDistrictSchools : DATA.meta.totalDistrictSchoolsUniverse;
    const combSch = u ? s.combinedSchools : DATA.meta.combined.totalSchoolsCovered;
    const combStu = u ? s.combinedStudents : DATA.meta.combined.totalStudentsScreened;
    const p1Sch = u ? s.p1Schools : DATA.meta.phase1.totalSchools;
    const p1Stu = u ? s.p1Students : DATA.meta.phase1.totalStudents;
    const p2Sch = u ? s.p2CoveredSchools : DATA.meta.phase2.coveredSchools;
    const p2Stu = u ? s.p2Students : DATA.meta.phase2.studentsScreened;

    document.getElementById('ov-badge').textContent = u ? (u.type === 'ut' ? 'UT Unit' : 'TN District') : 'Statewide Overview';
    document.getElementById('ov-unit-count').textContent = u ? `District View` : '40 / 40 Units';
    document.getElementById('ov-title').textContent = u ? `${u.name} — Summary` : 'Tamil Nadu & UT — All Units';

    animateNumber(document.getElementById('ov-total-area'), totalArea, 550, fromZero);
    animateNumber(document.getElementById('ov-combined-sch'), combSch, 550, fromZero);
    animateNumber(document.getElementById('ov-combined-stu'), combStu, 650, fromZero);

    animateNumber(document.getElementById('p1-card-schools'), p1Sch, 550, fromZero);
    animateNumber(document.getElementById('p1-card-students'), p1Stu, 650, fromZero);
    animateNumber(document.getElementById('p2-card-schools'), p2Sch, 550, fromZero);
    animateNumber(document.getElementById('p2-card-students'), p2Stu, 650, fromZero);

    // Student Share & Donut
    const stuTotal = p1Stu + p2Stu;
    const p1Pct = stuTotal > 0 ? +((p1Stu / stuTotal) * 100).toFixed(1) : 0;
    const p2Pct = stuTotal > 0 ? +(100 - p1Pct).toFixed(1) : 0;

    document.getElementById('share-p1-fill').style.width = `${p1Pct}%`;
    document.getElementById('share-p2-fill').style.width = `${p2Pct}%`;
    document.getElementById('share-p1-pct').textContent = `${p1Pct}%`;
    document.getElementById('share-p2-pct').textContent = `${p2Pct}%`;

    const circ = 2 * Math.PI * 52; // ~326.7
    const arc1 = (p1Pct / 100) * circ;
    const arc2 = circ - arc1;
    document.getElementById('donut-arc-p1').setAttribute('stroke-dasharray', `${arc1.toFixed(1)} ${circ.toFixed(1)}`);
    const arc2El = document.getElementById('donut-arc-p2');
    arc2El.setAttribute('stroke-dasharray', `${arc2.toFixed(1)} ${circ.toFixed(1)}`);
    arc2El.setAttribute('stroke-dashoffset', `${(-arc1).toFixed(1)}`);

    animateNumber(document.getElementById('donut-total'), stuTotal, 650, fromZero);
    document.getElementById('dl-p1-val').textContent = `${fmt(p1Stu)} (${p1Pct}%)`;
    document.getElementById('dl-p2-val').textContent = `${fmt(p2Stu)} (${p2Pct}%)`;

    renderTop5Bars();
    renderQuickTable();
  }

  function renderTop5Bars() {
    const key =
      state.viewMode === 'phase1' ? 'p1Schools' : state.viewMode === 'phase2' ? 'p2CoveredSchools' : 'combinedSchools';
    const top5 = [...allUnits].sort((a, b) => DATA.unitStats[b.id][key] - DATA.unitStats[a.id][key]).slice(0, 5);
    const maxVal = Math.max(DATA.unitStats[top5[0].id][key], 1);

    document.getElementById('top5-title').textContent =
      state.viewMode === 'phase1'
        ? 'Phase 1 Top 5 Districts'
        : state.viewMode === 'phase2'
          ? 'Phase 2 Top 5 Districts'
          : 'District-wise Screening (Top 5)';

    const container = document.getElementById('top5-bars');
    container.innerHTML = '';
    top5.forEach((u) => {
      const val = DATA.unitStats[u.id][key];
      const pct = Math.round((val / maxVal) * 100);
      const row = document.createElement('div');
      row.className = 't5-row';
      row.innerHTML = `
        <span class="t5-name">${esc(u.name)}</span>
        <div class="t5-track"><div class="t5-fill" style="width:${pct}%"></div></div>
        <span class="t5-val">${fmt(val)}</span>
      `;
      row.addEventListener('click', () => selectUnit(u.id));
      container.appendChild(row);
    });
  }

  function renderQuickTable() {
    const body = document.getElementById('qt-body');
    if (state.qtTab === 'districts') {
      const sorted = [...allUnits].sort((a, b) => DATA.unitStats[b.id].combinedSchools - DATA.unitStats[a.id].combinedSchools);
      body.innerHTML = `
        <table class="mini-tbl">
          <thead><tr><th>District / UT</th><th class="num">Total</th><th class="num">P1</th><th class="num">P2</th><th class="num">Combined</th></tr></thead>
          <tbody>
            ${sorted
              .map((u) => {
                const s = DATA.unitStats[u.id];
                return `<tr data-id="${u.id}"><td><strong>${esc(u.name)}</strong></td><td class="num">${fmt(s.totalDistrictSchools)}</td><td class="num">${fmt(s.p1Schools)}</td><td class="num">${fmt(s.p2CoveredSchools)}</td><td class="num"><strong>${fmt(s.combinedSchools)}</strong></td></tr>`;
              })
              .join('')}
          </tbody>
        </table>`;
      body.querySelectorAll('tbody tr').forEach((tr) => tr.addEventListener('click', () => selectUnit(tr.dataset.id)));
    } else if (state.qtTab === 'colleges') {
      body.innerHTML = `
        <table class="mini-tbl">
          <thead><tr><th>Dental College</th><th class="num">Schools</th><th class="num">Screened</th></tr></thead>
          <tbody>
            ${DATA.phase2Colleges
              .map((c) => `<tr><td>${esc(c.name)}</td><td class="num"><strong>${fmt(c.schoolsCompleted)}</strong></td><td class="num">${fmt(c.studentsScreened)}</td></tr>`)
              .join('')}
          </tbody>
        </table>`;
    } else {
      body.innerHTML = `
        <table class="mini-tbl">
          <thead><tr><th>Date (Phase 2)</th><th class="num">Schools</th><th class="num">Students</th><th class="num">Districts</th></tr></thead>
          <tbody>
            ${DATA.phase2Daily
              .map((d) => `<tr><td><strong>${esc(d.date)}</strong></td><td class="num">${fmt(d.schools)}</td><td class="num">${fmt(d.students)}</td><td class="num">${fmt(d.districts)}</td></tr>`)
              .join('')}
          </tbody>
        </table>`;
    }
  }

  // ==================== View Mode & Navigation ====================
  function setViewMode(mode) {
    state.viewMode = mode;
    document.body.setAttribute('data-view', mode);
    document.querySelectorAll('.view-pill[data-view-mode]').forEach((b) => {
      const act = b.dataset.viewMode === mode;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-selected', String(act));
    });

    const pal = getMapPalette();
    const badge = document.getElementById('map-mode-badge');
    badge.textContent = mode === 'phase1' ? `Phase 1 · ${pal.p1Label}` : mode === 'phase2' ? `Phase 2 · ${pal.p2Label}` : 'Coverage View';

    document.getElementById('btn-map-p1').classList.toggle('is-active', mode === 'phase1');
    document.getElementById('btn-map-p1').textContent = mode === 'phase1' ? 'Showing on Map' : 'View on Map';
    document.getElementById('btn-map-p2').classList.toggle('is-active', mode === 'phase2');
    document.getElementById('btn-map-p2').textContent = mode === 'phase2' ? 'Showing on Map' : 'View on Map';

    renderMap();
    updateDashboardPanels(false);
  }

  function switchPage(pageId) {
    state.activePage = pageId;
    document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('is-active', n.dataset.nav === pageId));
    document.querySelectorAll('.page-section').forEach((sec) => {
      sec.hidden = sec.id !== `page-${pageId}`;
    });
    document.getElementById('sidebar').classList.remove('is-open');
  }

  function selectUnit(uid) {
    state.selectedUnitId = uid || null;
    updateMapStates();
    updateDashboardPanels(false);
  }

  function stepUnit(dir) {
    if (!state.selectedUnitId) return selectUnit(dir > 0 ? allUnits[0].id : allUnits[allUnits.length - 1].id);
    const idx = allUnits.findIndex((u) => u.id === state.selectedUnitId);
    selectUnit(allUnits[(idx + dir + allUnits.length) % allUnits.length].id);
  }

  // ==================== Full Sub-Pages ====================
  function renderFullDistrictsTable() {
    const q = state.distSearch.trim().toLowerCase();
    const hasCombinedStuCol = Boolean(document.querySelector('#full-districts-table th[data-sort="combinedStudents"]'));
    const rows = allUnits
      .map((u) => ({ u, ...DATA.unitStats[u.id] }))
      .filter((r) => !q || r.u.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const k = state.distSortKey;
        const c = k === 'name' ? a.u.name.localeCompare(b.u.name) : (a[k] || 0) - (b[k] || 0);
        return state.distSortDir === 'asc' ? c : -c;
      });

    const tb = document.getElementById('full-districts-tbody');
    tb.innerHTML = rows
      .map((r) =>
        hasCombinedStuCol
          ? `
      <tr data-id="${r.u.id}">
        <td><strong>${esc(r.u.name)}</strong>${r.u.type === 'ut' ? ' (UT)' : ''}</td>
        <td class="num">${fmt(r.totalDistrictSchools)}</td>
        <td class="num"><strong>${fmt(r.p1Schools)}</strong></td>
        <td class="num">${fmt(r.p1Students)}</td>
        <td class="num"><strong>${fmt(r.p2CoveredSchools)}</strong></td>
        <td class="num">${fmt(r.p2Students)}</td>
        <td class="num"><strong>${fmt(r.combinedSchools)}</strong></td>
        <td class="num"><strong>${fmt(r.combinedStudents)}</strong></td>
      </tr>`
          : `
      <tr data-id="${r.u.id}">
        <td><strong>${esc(r.u.name)}</strong>${r.u.type === 'ut' ? ' (UT)' : ''}</td>
        <td class="num">${fmt(r.totalDistrictSchools)}</td>
        <td class="num"><strong>${fmt(r.p1Schools)}</strong></td>
        <td class="num">${fmt(r.p1Students)}</td>
        <td class="num"><strong>${fmt(r.p2CoveredSchools)}</strong></td>
        <td class="num">${fmt(r.p2Students)}</td>
        <td class="num">${fmt(r.p2Colleges)}</td>
        <td class="num"><strong>${fmt(r.combinedSchools)}</strong></td>
      </tr>`
      )
      .join('');
    tb.querySelectorAll('tr').forEach((tr) =>
      tr.addEventListener('click', () => {
        selectUnit(tr.dataset.id);
        switchPage('dashboard');
      })
    );
  }

  function formatCollegeCard(fullName) {
    const parts = String(fullName || '').split(',').map((s) => s.trim()).filter(Boolean);
    let title = parts[0] || fullName;
    const loc = parts.length > 1 ? parts[parts.length - 1] : '';
    title = title
      .replace(/\s+(?:&|and)\s+Hospitals?/gi, '')
      .replace(/Medical college hospital and research institute/i, 'Medical College & Research')
      .replace(/Postgraduate Institute of Dental Sciences/i, 'PG Institute of Dental Sciences')
      .replace(/Institute of Dental Science and Research/i, 'Institute of Dental Sciences')
      .replace(/Dental College and Research Institute/i, 'Dental College & Research');
    return { title, loc };
  }

  function renderFullColleges() {
    const q = state.collegeSearch.trim().toLowerCase();
    const grid = document.getElementById('colleges-grid');
    const hasCustomCardStyles = Boolean(document.querySelector('link[href*="v3-preview.css"]'));
    const list = DATA.phase2Colleges.filter((c) => !q || c.name.toLowerCase().includes(q));
    grid.innerHTML = '';
    list.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'col-card' + (state.selectedCollege === c.name ? ' is-active' : '');
      if (hasCustomCardStyles) {
        const { title, loc } = formatCollegeCard(c.name);
        btn.innerHTML = `
          <div class="col-card-top">
            <span class="col-sno">#${c.sno}</span>
            ${loc ? `<span class="col-loc">${esc(loc)}</span>` : ''}
          </div>
          <strong>${esc(title)}</strong>
          <div class="col-card-meta"><span>${fmt(c.schoolsCompleted)} Schools</span><span>${fmt(c.studentsScreened)} Screened</span></div>`;
      } else {
        btn.innerHTML = `<strong>${c.sno}. ${esc(c.name)}</strong><div class="col-card-meta"><span>${fmt(c.schoolsCompleted)} Schools</span><span>${fmt(c.studentsScreened)} Screened</span></div>`;
      }
      btn.addEventListener('click', () => {
        state.selectedCollege = state.selectedCollege === c.name ? null : c.name;
        renderFullColleges();
        renderCollegeDrawer();
      });
      grid.appendChild(btn);
    });
  }

  function renderCollegeDrawer() {
    const split = document.getElementById('colleges-split');
    const drawer = document.getElementById('college-drawer');
    if (!state.selectedCollege) {
      drawer.hidden = true;
      split.classList.remove('has-drawer');
      return;
    }
    const col = DATA.phase2Colleges.find((c) => c.name === state.selectedCollege);
    const visits = DATA.phase2Schools.filter((s) => s.college === state.selectedCollege);
    const dists = new Set(visits.map((v) => v.districtId));

    document.getElementById('cd-title').textContent = col.name;
    document.getElementById('cd-stats').innerHTML = `
      <div class="cd-stat"><strong>${fmt(col.schoolsCompleted)}</strong><span>Schools</span></div>
      <div class="cd-stat"><strong>${fmt(col.studentsScreened)}</strong><span>Screened</span></div>
      <div class="cd-stat"><strong>${dists.size}</strong><span>Districts</span></div>
    `;
    document.getElementById('cd-list').innerHTML = visits
      .map(
        (v) => `
      <div class="sch-card">
        <div class="sch-top"><strong>${esc(v.school)}</strong><span class="sch-badge sch-p2">${fmt(v.studentsScreened)} stu</span></div>
        <div class="sch-meta">${esc(v.date)} &bull; ${esc(unitById[v.districtId]?.name || v.districtId)} &bull; ${v.doctors} Drs</div>
      </div>`
      )
      .join('');
    drawer.hidden = false;
    split.classList.add('has-drawer');
  }

  function renderFullSchools() {
    const q = state.schoolSearch.trim().toLowerCase();
    const filtered = allSchoolsCombined.filter((s) => {
      if (state.schoolPhaseFilter !== 'all' && s.phase !== state.schoolPhaseFilter) return false;
      if (state.schoolDistFilter !== 'all' && s.districtId !== state.schoolDistFilter) return false;
      if (q) {
        const dn = unitById[s.districtId]?.name.toLowerCase() || '';
        const col = (s.college || '').toLowerCase();
        return s.school.toLowerCase().includes(q) || dn.includes(q) || col.includes(q) || s.date.includes(q);
      }
      return true;
    });

    document.getElementById('schools-count-bar').textContent = `Showing ${fmt(Math.min(filtered.length, 150))} of ${fmt(filtered.length)} matching schools`;
    document.getElementById('schools-grid').innerHTML = filtered
      .slice(0, 150)
      .map(
        (s) => `
      <div class="sch-card">
        <div class="sch-top">
          <strong>${esc(s.school)}</strong>
          <span class="sch-badge ${s.phase === 'p1' ? 'sch-p1' : 'sch-p2'}">${s.phase === 'p1' ? 'Phase 1' : 'Phase 2'} &middot; ${fmt(s.studentsCount)}</span>
        </div>
        <div class="sch-meta">${esc(s.date)} &bull; ${esc(unitById[s.districtId]?.name || s.districtId)}${s.college ? ` &bull; ${esc(s.college)}` : ''}</div>
      </div>`
      )
      .join('');
  }

  function renderFullTimeline() {
    const isP2 = state.tlPhase === 'p2';
    const data = isP2 ? DATA.phase2Daily : DATA.phase1Daily;
    const maxS = Math.max(...data.map((d) => d.schools), 1);
    document.getElementById('tl-summary').innerHTML = `<strong>${isP2 ? 'Oral Health Screening Phase 2' : 'Oral Health Screening Phase 1'}:</strong> ${data.length} screening days (${esc(data[0].date)} – ${esc(data[data.length - 1].date)})`;
    document.getElementById('tl-grid').innerHTML = data
      .map(
        (d) => `
      <div class="tl-bar-card">
        <strong style="font-size:0.75rem">${esc(d.date)}</strong>
        <div class="tl-track"><div class="tl-fill ${isP2 ? 'is-p2' : ''}" style="height:${Math.max(8, Math.round((d.schools / maxS) * 100))}%"></div></div>
        <div style="font-size:0.72rem; color:#475569"><strong>${fmt(d.schools)}</strong> schools<br>${fmt(d.students)} students</div>
      </div>`
      )
      .join('');
  }

  // ==================== CSV Downloads ====================
  function downloadCsv(filename, rows) {
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportDistrictsCsv() {
    const lines = ['District,Type,District Schools,P1 Schools,P1 Students,P2 Schools,P2 Students,Total Schools (P1 & P2),Total Students (P1 & P2)'];
    allUnits.forEach((u) => {
      const s = DATA.unitStats[u.id];
      lines.push(`"${u.name}",${u.type === 'ut' ? 'UT' : 'District'},${s.totalDistrictSchools},${s.p1Schools},${s.p1Students},${s.p2CoveredSchools},${s.p2Students},${s.combinedSchools},${s.combinedStudents}`);
    });
    downloadCsv('tn-oral-health-districts-summary.csv', lines);
  }

  // ==================== Zoom & Pan + Events ====================
  function setupZoomPan() {
    const apply = () => {
      panZoom.setAttribute('transform', `translate(${state.panX} ${state.panY}) translate(495 530) scale(${state.zoom}) translate(-495 -530)`);
    };
    document.getElementById('zoom-in').addEventListener('click', () => { state.zoom = Math.min(2.6, +(state.zoom + 0.25).toFixed(2)); apply(); });
    document.getElementById('zoom-out').addEventListener('click', () => { state.zoom = Math.max(1, +(state.zoom - 0.25).toFixed(2)); if (state.zoom === 1) { state.panX = 0; state.panY = 0; } apply(); });
    document.getElementById('zoom-reset').addEventListener('click', () => { state.zoom = 1; state.panX = 0; state.panY = 0; apply(); });
  }

  function bindAll() {
    // Sidebar nav
    document.querySelectorAll('.nav-item').forEach((n) => n.addEventListener('click', () => switchPage(n.dataset.nav)));
    document.getElementById('mobile-menu-btn').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('is-open'));

    // View mode pills & Phase card map buttons
    document.querySelectorAll('.view-pill[data-view-mode]').forEach((b) => b.addEventListener('click', () => setViewMode(b.dataset.viewMode)));
    document.getElementById('btn-map-p1').addEventListener('click', () => setViewMode(state.viewMode === 'phase1' ? 'all' : 'phase1'));
    document.getElementById('btn-map-p2').addEventListener('click', () => setViewMode(state.viewMode === 'phase2' ? 'all' : 'phase2'));

    // Phase card "Browse Schools" links
    document.getElementById('btn-schools-p1').addEventListener('click', () => {
      state.schoolPhaseFilter = 'p1';
      state.schoolDistFilter = state.selectedUnitId || 'all';
      document.getElementById('schools-dist-filter').value = state.schoolDistFilter;
      document.querySelectorAll('[data-school-phase]').forEach((b) => b.classList.toggle('is-active', b.dataset.schoolPhase === 'p1'));
      renderFullSchools();
      switchPage('schools');
    });
    document.getElementById('btn-schools-p2').addEventListener('click', () => {
      state.schoolPhaseFilter = 'p2';
      state.schoolDistFilter = state.selectedUnitId || 'all';
      document.getElementById('schools-dist-filter').value = state.schoolDistFilter;
      document.querySelectorAll('[data-school-phase]').forEach((b) => b.classList.toggle('is-active', b.dataset.schoolPhase === 'p2'));
      renderFullSchools();
      switchPage('schools');
    });

    // District selects & search
    const dSel = document.getElementById('district-select');
    const sDistSel = document.getElementById('schools-dist-filter');
    allUnits.forEach((u) => {
      dSel.add(new Option(`${u.name}${u.type === 'ut' ? ' (UT)' : ''}`, u.id));
      sDistSel.add(new Option(u.name, u.id));
    });
    dSel.addEventListener('change', () => selectUnit(dSel.value === 'all' ? null : dSel.value));
    document.getElementById('reset-btn').addEventListener('click', () => selectUnit(null));
    document.getElementById('clear-btn').addEventListener('click', () => selectUnit(null));
    document.getElementById('prev-btn').addEventListener('click', () => stepUnit(-1));
    document.getElementById('next-btn').addEventListener('click', () => stepUnit(1));

    const gSearch = document.getElementById('global-search');
    const autoList = document.getElementById('autocomplete-list');
    gSearch.addEventListener('input', () => {
      const q = gSearch.value.trim().toLowerCase();
      if (!q) { autoList.hidden = true; return; }
      const hits = allUnits.filter((u) => u.name.toLowerCase().includes(q)).slice(0, 8);
      autoList.innerHTML = hits.length
        ? hits.map((u) => `<button type="button" class="auto-opt" data-id="${u.id}"><strong>${esc(u.name)}</strong><span>P1:${DATA.unitStats[u.id].p1Schools} · P2:${DATA.unitStats[u.id].p2CoveredSchools}</span></button>`).join('')
        : '<div class="auto-opt"><span>No matching district</span></div>';
      autoList.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => { selectUnit(b.dataset.id); gSearch.value = ''; autoList.hidden = true; }));
      autoList.hidden = false;
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.search-wrap')) autoList.hidden = true; });

    // Map label toggle
    document.querySelectorAll('.lbl-btn').forEach((b) => b.addEventListener('click', () => {
      state.labelMode = b.dataset.labelMode;
      document.querySelectorAll('.lbl-btn').forEach((x) => x.classList.toggle('is-active', x === b));
      renderMap();
    }));

    // Quick table tabs
    document.querySelectorAll('.qt-tab').forEach((t) => t.addEventListener('click', () => {
      state.qtTab = t.dataset.qt;
      document.querySelectorAll('.qt-tab').forEach((x) => x.classList.toggle('is-active', x === t));
      renderQuickTable();
    }));

    // Sub-pages controls
    document.getElementById('full-dist-search').addEventListener('input', (e) => { state.distSearch = e.target.value; renderFullDistrictsTable(); });
    document.querySelectorAll('#full-districts-table th[data-sort]').forEach((th) => th.addEventListener('click', () => {
      const k = th.dataset.sort;
      state.distSortDir = state.distSortKey === k && state.distSortDir === 'desc' ? 'asc' : 'desc';
      state.distSortKey = k;
      renderFullDistrictsTable();
    }));

    document.getElementById('college-search').addEventListener('input', (e) => { state.collegeSearch = e.target.value; renderFullColleges(); });
    document.getElementById('cd-close').addEventListener('click', () => { state.selectedCollege = null; renderFullColleges(); renderCollegeDrawer(); });

    document.querySelectorAll('[data-school-phase]').forEach((b) => b.addEventListener('click', () => {
      state.schoolPhaseFilter = b.dataset.schoolPhase;
      document.querySelectorAll('[data-school-phase]').forEach((x) => x.classList.toggle('is-active', x === b));
      renderFullSchools();
    }));
    sDistSel.addEventListener('change', () => { state.schoolDistFilter = sDistSel.value; renderFullSchools(); });
    document.getElementById('schools-search').addEventListener('input', (e) => { state.schoolSearch = e.target.value; renderFullSchools(); });

    document.querySelectorAll('[data-tl-phase]').forEach((b) => b.addEventListener('click', () => {
      state.tlPhase = b.dataset.tlPhase;
      document.querySelectorAll('[data-tl-phase]').forEach((x) => x.classList.toggle('is-active', x === b));
      renderFullTimeline();
    }));

    // Downloads
    document.getElementById('top-download-btn').addEventListener('click', exportDistrictsCsv);
    document.getElementById('dist-csv-btn').addEventListener('click', exportDistrictsCsv);
    document.getElementById('dl-districts-csv').addEventListener('click', exportDistrictsCsv);
    document.getElementById('dl-p1-csv').addEventListener('click', () => {
      const lines = ['Date,District,School,Students Screened'];
      DATA.phase1Schools.forEach((s) => lines.push(`"${s.date}","${unitById[s.districtId]?.name || s.districtId}","${s.school.replace(/"/g, '""')}",${s.students}`));
      downloadCsv('tn-phase1-schools.csv', lines);
    });
    document.getElementById('dl-p2-csv').addEventListener('click', () => {
      const lines = ['Date,District,School,Students Screened,Doctors Attended,Dental College'];
      DATA.phase2Schools.forEach((s) => lines.push(`"${s.date}","${unitById[s.districtId]?.name || s.districtId}","${s.school.replace(/"/g, '""')}",${s.studentsScreened},${s.doctors},"${s.college.replace(/"/g, '""')}"`));
      downloadCsv('tn-phase2-schools.csv', lines);
    });
    document.getElementById('dl-colleges-csv').addEventListener('click', () => {
      const lines = ['S.No,Dental College,Schools Completed,Students Screened'];
      DATA.phase2Colleges.forEach((c) => lines.push(`${c.sno},"${c.name.replace(/"/g, '""')}",${c.schoolsCompleted},${c.studentsScreened}`));
      downloadCsv('tn-phase2-dental-colleges.csv', lines);
    });

    tnSvg.addEventListener('click', (e) => { if (e.target === tnSvg) selectUnit(null); });
    window.addEventListener('tn-map-palette-change', () => {
      const pal = getMapPalette();
      const badge = document.getElementById('map-mode-badge');
      if (badge) {
        badge.textContent =
          state.viewMode === 'phase1'
            ? `Phase 1 · ${pal.p1Label}`
            : state.viewMode === 'phase2'
              ? `Phase 2 · ${pal.p2Label}`
              : 'Coverage View';
      }
      renderMap();
    });
  }

  let introTimer = null;
  function playIntroSequence() {
    if (introTimer) clearTimeout(introTimer);
    document.body.classList.add('is-intro-playing');

    animateNumber(document.getElementById('hdr-total-schools'), DATA.meta.combined.totalSchoolsCovered, 620, true);
    animateNumber(document.getElementById('hdr-total-students'), DATA.meta.combined.totalStudentsScreened, 700, true);
    animateNumber(document.getElementById('hdr-universe-schools'), DATA.meta.totalDistrictSchoolsUniverse, 620, true);
    animateNumber(document.getElementById('hdr-mapped-units'), 40, 520, true);

    requestAnimationFrame(() => {
      updateDashboardPanels(true);
    });

    introTimer = setTimeout(() => {
      document.body.classList.remove('is-intro-playing');
    }, 880);
  }

  function init() {
    setupZoomPan();
    bindAll();
    renderMap();
    renderFullDistrictsTable();
    renderFullColleges();
    renderFullSchools();
    renderFullTimeline();
    playIntroSequence();
  }

  init();
})();
