/* AI Coding Subscription Pricing & Capability Compare */

const state = {
  data: null,
  preset: 'under20', // 'under20' | 'all8' | 'all9'
  benchmark: 'codingIndex', // 'codingIndex' | 'intelligenceIndex' | 'frontierCode' | 'terminal' | 'tbScience' | 'automation'
  mode: 'task',      // 'task' | 'mtok'
  labels: 'auto',    // 'auto' | 'frontier' | 'all' | 'none'
  utilization: 100,  // 10..100
  claude2x: false,
  teamAnnual: false,
  measuredOnly: false,
  selectedPlans: new Set(),
  selectedModels: new Set(),
  searchQuery: '',
  sortKey: 'effectiveScore',
  sortDir: 'desc',
  chart: null,
};

const BENCHMARKS = {
  codingIndex: {
    label: 'Coding Index',
    shortLabel: 'Coding',
    legendHtml:
      '<strong>Coding Index ↑</strong><span>FrontierCode 40%</span><span>Terminal 25%</span><span>TB-Science 15%</span><span>Automation 15%</span><span>FrontierPhysics 5%</span>',
    getScore: (e) => e.codingIndex,
  },
  intelligenceIndex: {
    label: 'AA Intelligence Index',
    shortLabel: 'AA Intel',
    legendHtml:
      '<strong>AA Intelligence Index v5.1.1 ↑</strong><span>Artificial Analysis overall composite score across reasoning, coding, math, and knowledge benchmarks</span>',
    getScore: (e) => e.intelligenceIndex,
  },
  frontierCode: {
    label: 'FrontierCode 2.0',
    shortLabel: 'FrontierCode',
    legendHtml:
      '<strong>FrontierCode 2.0 ↑</strong><span>Artificial Analysis software engineering &amp; complex code generation benchmark</span>',
    getScore: (e) => e.components?.frontierCode,
  },
  terminal: {
    label: 'Terminal-Bench 4.1 (AA)',
    shortLabel: 'Terminal',
    legendHtml:
      '<strong>Terminal-Bench 4.1 (AA) ↑</strong><span>66-task CLI &amp; agentic terminal benchmark run on Artificial Analysis harness</span>',
    getScore: (e) => e.components?.terminal,
  },
  tbScience: {
    label: 'TB-Science',
    shortLabel: 'TB-Science',
    legendHtml:
      '<strong>TB-Science ↑</strong><span>Scientific coding &amp; data analysis terminal tasks</span>',
    getScore: (e) => e.components?.tbScience,
  },
  automation: {
    label: 'AutomationBench',
    shortLabel: 'Automation',
    legendHtml:
      '<strong>AutomationBench ↑</strong><span>End-to-end workflow automation &amp; tool-use reliability benchmark</span>',
    getScore: (e) => e.components?.automation,
  },
};

const PRESET_TITLES = {
  under20: 'Subscriptions up to $20/mo',
  all8: 'Core AI coding subscriptions ($10–$200/mo)',
  all9: 'All 11 AI coding subscriptions ($5–$200/mo)',
};

function fmtUsd(val, decimals = 2) {
  if (val == null || Number.isNaN(val)) return '—';
  return '$' + val.toFixed(decimals);
}

function fmtPricePerMtok(val) {
  if (val == null) return '—';
  if (val < 0.001) return '$' + val.toFixed(5);
  if (val < 0.01) return '$' + val.toFixed(4);
  if (val < 0.1) return '$' + val.toFixed(4);
  return '$' + val.toFixed(3);
}

function fmtCostPerTask(val) {
  if (val == null) return '—';
  if (val < 0.01) return '$' + val.toFixed(4);
  if (val < 0.1) return '$' + val.toFixed(3);
  return '$' + val.toFixed(2);
}

function fmtTokens(m) {
  if (m >= 1000) return (m / 1000).toFixed(2) + 'B';
  return Math.round(m) + 'M';
}

function getEffectiveEntry(e) {
  const util = state.utilization / 100;
  const isTeamAnnual = state.teamAnnual && e.planId === 'claude-team-premium' && e.annualMonthlyFeeUsd;
  const fee = isTeamAnnual ? e.annualMonthlyFeeUsd : e.monthlyFeeUsd;
  const feeScale = fee / e.monthlyFeeUsd;
  const promoMult = state.claude2x && e.provider === 'Anthropic' ? 2 : 1;

  const effTokensM = e.monthlyTokensM * promoMult;
  const effApiValueUsd = e.monthlyApiValueUsd * promoMult;
  const effRealMtok = (e.realUsdPerMtok * feeScale) / (util * promoMult);
  const effSubCpt = (e.subCostPerTaskUsd * feeScale) / (util * promoMult);
  const tasksPerMo = fee / effSubCpt;
  const apiSavingsPct = (1 - effSubCpt / e.aaApiCostPerTaskUsd) * 100;
  const score = BENCHMARKS[state.benchmark].getScore(e);

  return {
    ...e,
    effectiveMonthlyFeeUsd: fee,
    effectiveMonthlyTokensM: effTokensM,
    effectiveMonthlyApiValueUsd: effApiValueUsd,
    effectiveRealUsdPerMtok: effRealMtok,
    effectiveSubCostPerTaskUsd: effSubCpt,
    effectiveTasksPerMo: tasksPerMo,
    effectiveScore: score,
    apiSavingsPct,
  };
}

function getActiveEntries() {
  const raw = state.data.entries.filter((e) => {
    if (!state.selectedPlans.has(e.planId)) return false;
    if (!state.selectedModels.has(e.modelFamily)) return false;
    if (state.measuredOnly && e.status !== 'measured') return false;
    // In exact friend-chart preset, avoid duplicating DeepSeek on OpenCode Go when Vercel Token Pass is active
    if (state.preset === 'under20' && !e.inFriendChart) return false;
    return true;
  });

  const computed = raw.map(getEffectiveEntry).filter((e) => e.effectiveScore != null && !Number.isNaN(e.effectiveScore));
  if (!computed.length) return [];

  const minTask = Math.min(...computed.map((e) => e.effectiveSubCostPerTaskUsd));
  const minMtok = Math.min(...computed.map((e) => e.effectiveRealUsdPerMtok));

  for (const e of computed) {
    e.relativeCost = e.effectiveSubCostPerTaskUsd / minTask;
    e.relativeMtok = e.effectiveRealUsdPerMtok / minMtok;
    e.xVal = state.mode === 'task' ? e.relativeCost : e.effectiveRealUsdPerMtok;
  }

  // Compute Pareto frontier on active (xVal, effectiveScore)
  const sorted = [...computed].sort((a, b) => a.xVal - b.xVal || b.effectiveScore - a.effectiveScore);
  let bestY = -Infinity;
  const frontierIds = new Set();
  for (const item of sorted) {
    if (item.effectiveScore > bestY + 1e-9) {
      frontierIds.add(item.id);
      bestY = item.effectiveScore;
    }
  }
  for (const e of computed) {
    e.isFrontier = frontierIds.has(e.id);
  }
  return computed;
}

// Custom Chart.js plugin to draw clean, non-overlapping point labels
const scatterLabelsPlugin = {
  id: 'scatterLabels',
  afterDatasetsDraw(chart) {
    const mode = state.labels;
    if (mode === 'none') return;

    const { ctx, chartArea } = chart;
    if (!chartArea) return;

    // Collect candidate points from point datasets (skip index 0 which is the frontier line)
    const candidates = [];
    chart.data.datasets.forEach((ds, dsIdx) => {
      if (ds.isFrontierLine) return;
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      meta.data.forEach((pt, idx) => {
        const raw = ds.data[idx];
        if (!raw || !raw.entry) return;
        const e = raw.entry;
        const show =
          mode === 'all' ||
          (mode === 'frontier' && e.isFrontier) ||
          (mode === 'auto' && (state.preset === 'under20' || e.isFrontier || chart.data.datasets.reduce((acc, d) => acc + (d.isFrontierLine ? 0 : d.data.length), 0) <= 34));
        if (!show) return;
        candidates.push({
          x: pt.x,
          y: pt.y,
          entry: e,
          priority: (e.isFrontier ? 1000 : 0) + e.effectiveScore,
        });
      });
    });

    // Prioritize frontier points & higher Coding Index
    candidates.sort((a, b) => b.priority - a.priority);

    const placed = [];
    const pad = 4;

    ctx.save();
    ctx.textBaseline = 'top';

    for (const c of candidates) {
      const title = c.entry.modelLabel;
      const sub = c.entry.planName.replace(' (9/14+)', '');

      ctx.font = '700 11.5px Inter, -apple-system, sans-serif';
      const w1 = ctx.measureText(title).width;
      ctx.font = '500 10.5px Inter, -apple-system, sans-serif';
      const w2 = ctx.measureText(sub).width;
      const boxW = Math.max(w1, w2) + 4;
      const boxH = 26;

      // Candidate offsets around the dot: right, left, top-left, top-right, bottom-right, bottom-left, further offsets
      const offsets = [
        [10, -14, 'left'],
        [-10 - boxW, -14, 'right'],
        [-10 - boxW, -32, 'right'],
        [10, -32, 'left'],
        [10, 6, 'left'],
        [-10 - boxW, 6, 'right'],
        [-boxW / 2, -36, 'center'],
        [-boxW / 2, 12, 'center'],
        [20, -28, 'left'],
        [-20 - boxW, -28, 'right'],
        [20, 14, 'left'],
        [-20 - boxW, 14, 'right'],
        [14, -48, 'left'],
        [-14 - boxW, -48, 'right'],
        [14, 26, 'left'],
        [-14 - boxW, 26, 'right'],
      ];

      let chosen = null;
      for (const [dx, dy, align] of offsets) {
        const bx = c.x + dx;
        const by = c.y + dy;
        if (bx < chartArea.left + 2 || bx + boxW > chartArea.right - 2) continue;
        if (by < chartArea.top + 2 || by + boxH > chartArea.bottom - 2) continue;

        let overlaps = false;
        for (const p of placed) {
          if (
            bx - pad < p.x + p.w &&
            bx + boxW + pad > p.x &&
            by - pad < p.y + p.h &&
            by + boxH + pad > p.y
          ) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) {
          chosen = { x: bx, y: by, w: boxW, h: boxH, align, dist: Math.hypot(dx, dy) };
          break;
        }
      }

      // Skip overlapping non-frontier labels in auto mode to keep chart crisp
      if (!chosen && mode !== 'all') continue;
      if (!chosen) {
        const bx = Math.min(Math.max(c.x + 10, chartArea.left + 4), chartArea.right - boxW - 4);
        const by = Math.min(Math.max(c.y - 14, chartArea.top + 4), chartArea.bottom - boxH - 4);
        chosen = { x: bx, y: by, w: boxW, h: boxH, align: 'left', dist: 14 };
      }

      placed.push(chosen);

      // Draw subtle leader line if label was pushed away from the dot
      const nearX = Math.max(chosen.x, Math.min(c.x, chosen.x + chosen.w));
      const nearY = Math.max(chosen.y, Math.min(c.y, chosen.y + chosen.h));
      const gap = Math.hypot(c.x - nearX, c.y - nearY);
      if (gap > 11) {
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(nearX, nearY);
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Soft halo for readability over grid lines
      const textX = chosen.align === 'right' ? chosen.x + chosen.w - 2 : chosen.x + 2;
      ctx.textAlign = chosen.align === 'right' ? 'right' : 'left';

      ctx.font = '700 11.5px Inter, -apple-system, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeText(title, textX, chosen.y);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(title, textX, chosen.y);

      ctx.font = '500 10.5px Inter, -apple-system, sans-serif';
      ctx.strokeText(sub, textX, chosen.y + 13);
      ctx.fillStyle = '#475569';
      ctx.fillText(sub, textX, chosen.y + 13);
    }

    ctx.restore();
  },
};

function renderChart(entries) {
  const canvas = document.getElementById('scatterChart');
  const frontier = entries
    .filter((e) => e.isFrontier)
    .sort((a, b) => a.xVal - b.xVal);

  // Group scatter points by plan so each plan has its distinct color & legend identity
  const byPlan = new Map();
  for (const e of entries) {
    if (!byPlan.has(e.planId)) byPlan.set(e.planId, []);
    byPlan.get(e.planId).push(e);
  }

  const datasets = [];

  if (frontier.length >= 2) {
    datasets.push({
      label: 'Pareto Frontier',
      isFrontierLine: true,
      type: 'line',
      data: frontier.map((e) => ({ x: e.xVal, y: e.effectiveScore, entry: e })),
      borderColor: '#0e7c55',
      borderWidth: 2,
      borderDash: [4, 4],
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: false,
      tension: 0,
      order: 10,
    });
  }

  for (const plan of state.data.plans) {
    const items = byPlan.get(plan.id);
    if (!items || !items.length) continue;
    datasets.push({
      label: plan.name,
      data: items.map((e) => ({ x: e.xVal, y: e.effectiveScore, entry: e })),
      backgroundColor: plan.color,
      borderColor: '#ffffff',
      borderWidth: 1.5,
      pointRadius: items.map((e) => (e.isFrontier ? 6 : 5)),
      pointHoverRadius: 8,
      pointStyle: plan.monthlyFeeUsd > 25 ? 'rectRounded' : 'circle',
      order: 1,
    });
  }

  const isTask = state.mode === 'task';
  const bm = BENCHMARKS[state.benchmark];
  const xValues = entries.map((e) => e.xVal).filter((v) => v > 0);
  const yValues = entries.map((e) => e.effectiveScore);
  const minX = xValues.length ? Math.min(...xValues) : 1;
  const maxX = xValues.length ? Math.max(...xValues) : 30;
  const minY = yValues.length ? Math.floor((Math.min(...yValues) - 3) / 5) * 5 : 20;
  const maxY = yValues.length ? Math.ceil((Math.max(...yValues) + 3) / 5) * 5 : 75;

  document.getElementById('xAxisCaption').textContent = isTask
    ? `Cost per task | Cheapest = 1× | Log scale (at ${state.utilization}% quota utilization)`
    : `Effective Real Price ($/MTok) | Log scale (at ${state.utilization}% quota utilization)`;

  document.getElementById('chartStats').textContent = `${entries.length} configs · ${frontier.length} on Pareto frontier`;

  const config = {
    type: 'scatter',
    data: { datasets },
    plugins: [scatterLabelsPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      layout: { padding: { top: 18, right: 24, bottom: 6, left: 6 } },
      scales: {
        x: {
          type: 'logarithmic',
          min: isTask ? 0.85 : Math.pow(10, Math.floor(Math.log10(minX) * 2) / 2) * 0.8,
          max: maxX * 1.28,
          grid: { color: '#eef2f6' },
          border: { color: '#cbd5e1' },
          ticks: {
            color: '#475569',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
            autoSkip: false,
            callback(value) {
              const v = Number(value);
              if (isTask) {
                const nice = [1, 2, 5, 10, 20, 50, 100];
                return nice.includes(v) ? `${v}×` : '';
              }
              const log10 = Math.log10(v);
              const mant = Math.round(Math.pow(10, log10 - Math.floor(log10)) * 10) / 10;
              if ([1, 2, 5].includes(mant)) {
                return v < 0.01 ? `$${v.toFixed(4)}` : v < 0.1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`;
              }
              return '';
            },
          },
        },
        y: {
          min: Math.max(0, minY),
          max: Math.min(100, maxY),
          grid: { color: '#eef2f6' },
          border: { display: false },
          ticks: {
            stepSize: 5,
            color: '#475569',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
          },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.96)',
          titleFont: { family: 'Inter, sans-serif', size: 13, weight: '700' },
          bodyFont: { family: 'JetBrains Mono, monospace', size: 11.5 },
          padding: 12,
          cornerRadius: 10,
          displayColors: true,
          filter: (ctx) => !ctx.dataset.isFrontierLine,
          callbacks: {
            title(items) {
              const e = items[0]?.raw?.entry;
              return e ? `${e.modelLabel} · ${e.planName}` : '';
            },
            label(ctx) {
              const e = ctx.raw.entry;
              const lines = [
                `${bm.label}: ${e.effectiveScore.toFixed(2)}  (Coding ${e.codingIndex.toFixed(1)} | AA Intel ${e.intelligenceIndex != null ? e.intelligenceIndex.toFixed(1) : '—'})`,
                `Cost/Task:    ${fmtCostPerTask(e.effectiveSubCostPerTaskUsd)} (${e.relativeCost.toFixed(2)}× cheapest)`,
                `Real $/MTok:  ${fmtPricePerMtok(e.effectiveRealUsdPerMtok)} (API list ${fmtPricePerMtok(e.apiBlendedUsdPerMtok)})`,
                `Plan Fee:     ${fmtUsd(e.effectiveMonthlyFeeUsd)}/mo · Quota: ${fmtTokens(e.effectiveMonthlyTokensM)} tok (~$${Math.round(e.effectiveMonthlyApiValueUsd)} API)`,
                `vs API List:  ${e.apiSavingsPct >= 0 ? e.apiSavingsPct.toFixed(1) + '% cheaper' : Math.abs(e.apiSavingsPct).toFixed(1) + '% pricier'} at ${state.utilization}% util`,
                `Status:       ${e.status.toUpperCase()} (${e.confidence} confidence · ${e.dataDate})`,
              ];
              if (state.claude2x && e.provider === 'Anthropic') lines.push('⚡ Includes Claude 2× promo');
              if (e.isFrontier) lines.unshift('★ On Pareto Frontier');
              return lines;
            },
          },
        },
      },
    },
  };

  if (state.chart) state.chart.destroy();
  state.chart = new Chart(canvas, config);

  // Render clean legend above chart
  const legendEl = document.getElementById('providerLegend');
  legendEl.innerHTML = '';
  for (const plan of state.data.plans) {
    if (!byPlan.has(plan.id)) continue;
    const item = document.createElement('span');
    item.className = 'legend-item';
    const shape = plan.monthlyFeeUsd > 25 ? 'border-radius:3px;' : '';
    item.innerHTML = `<span class="legend-dot" style="background:${plan.color};${shape}"></span>${plan.name}`;
    legendEl.appendChild(item);
  }
  if (frontier.length >= 2) {
    const fItem = document.createElement('span');
    fItem.className = 'legend-item';
    fItem.innerHTML = `<span class="legend-line"></span>Pareto Frontier`;
    legendEl.appendChild(fItem);
  }
}

function renderPicks(entries) {
  const grid = document.getElementById('picksGrid');
  const bm = BENCHMARKS[state.benchmark];
  const frontier = entries
    .filter((e) => e.isFrontier)
    .sort((a, b) => a.effectiveScore - b.effectiveScore);

  if (!frontier.length) {
    grid.innerHTML = '<div class="pick-card"><div class="pick-note">Select at least one plan and model to see picks.</div></div>';
    return;
  }

  const maxScore = Math.max(...entries.map((e) => e.effectiveScore), 1);
  const budget = frontier[0];
  const midrange = frontier[Math.floor((frontier.length - 1) / 2)];
  const premium = frontier[frontier.length - 1];

  const highestCost = [...entries].sort((a, b) => b.effectiveSubCostPerTaskUsd - a.effectiveSubCostPerTaskUsd)[0];

  const cards = [
    {
      tier: 'Budget pick',
      item: budget,
      compareTo: midrange,
      barPct: Math.min(100, (budget.effectiveScore / maxScore) * 100),
    },
    {
      tier: 'Midrange pick',
      item: midrange,
      compareTo: premium,
      barPct: Math.min(100, (midrange.effectiveScore / maxScore) * 100),
    },
    {
      tier: 'Top capability',
      item: premium,
      compareTo: highestCost,
      barPct: Math.min(100, (premium.effectiveScore / maxScore) * 100),
    },
  ];

  grid.innerHTML = cards
    .map(({ tier, item, compareTo, barPct }) => {
      let ratioNote = `${bm.shortLabel} ${item.effectiveScore.toFixed(1)} · ${item.relativeCost.toFixed(2)}× cheapest`;
      if (compareTo && compareTo.id !== item.id) {
        const mult = compareTo.effectiveSubCostPerTaskUsd / item.effectiveSubCostPerTaskUsd;
        if (mult >= 1.05) {
          ratioNote = `<strong>${mult.toFixed(1)}×</strong> the usage of ${compareTo.modelLabel} (${compareTo.planName.replace(' (9/14+)', '')})`;
        } else {
          ratioNote = `${bm.shortLabel} ${item.effectiveScore.toFixed(1)} · ${fmtCostPerTask(item.effectiveSubCostPerTaskUsd)}/task`;
        }
      }
      return `
        <div class="pick-card">
          <div class="pick-top">
            <span class="pick-tier">${tier}</span>
            <span class="pick-plan">${item.planName.replace(' (9/14+)', '')} · ${fmtUsd(item.effectiveMonthlyFeeUsd)}/mo</span>
          </div>
          <div class="pick-model">
            <span class="pick-bar-accent" style="background:${item.color}"></span>
            <span>${item.modelLabel}</span>
          </div>
          <div class="pick-progress">
            <div class="pick-progress-fill" style="width:${barPct.toFixed(1)}%"></div>
          </div>
          <div class="pick-note">${ratioNote}</div>
          <div class="pick-substats">
            <span>${bm.shortLabel} ${item.effectiveScore.toFixed(1)}</span>
            <span>·</span>
            <span>${fmtCostPerTask(item.effectiveSubCostPerTaskUsd)}/task</span>
            <span>·</span>
            <span>${fmtPricePerMtok(item.effectiveRealUsdPerMtok)}/M</span>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderTable(entries) {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (!q) return true;
    return (
      e.planName.toLowerCase().includes(q) ||
      e.modelLabel.toLowerCase().includes(q) ||
      e.provider.toLowerCase().includes(q) ||
      e.status.toLowerCase().includes(q)
    );
  });

  const key = state.sortKey;
  const dir = state.sortDir === 'asc' ? 1 : -1;

  filtered.sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'string') return va.localeCompare(vb) * dir;
    return ((va ?? 0) - (vb ?? 0)) * dir;
  });

  // Update sort indicators on headers
  document.querySelectorAll('#compareTable thead th').forEach((th) => {
    th.classList.remove('sorted-asc', 'sorted-desc');
    if (th.dataset.sort === key) {
      th.classList.add(state.sortDir === 'asc' ? 'sorted-asc' : 'sorted-desc');
    }
  });

  const tbody = document.getElementById('tableBody');
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:24px;">No matching configurations.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((e) => {
      const badgeClass = e.status === 'measured' ? 'badge-measured' : 'badge-estimated';
      const escTitle = e.derivation.replace(/"/g, '&quot;');
      const annualHint =
        e.planId === 'claude-team-premium'
          ? `<span class="sub-val">${state.teamAnnual ? 'annual billing' : 'monthly ($100/mo ann.)'}</span>`
          : '';
      return `
        <tr class="${e.isFrontier ? 'frontier-row' : ''}">
          <td>
            <span class="plan-cell">
              <span class="legend-dot" style="background:${e.color}"></span>
              ${e.planName}
            </span>
          </td>
          <td>
            <strong>${e.modelLabel}</strong>
            ${e.isFrontier ? '<span class="frontier-star">Frontier</span>' : ''}
          </td>
          <td class="num">${fmtUsd(e.effectiveMonthlyFeeUsd)}/mo${annualHint}</td>
          <td class="num">${fmtTokens(e.effectiveMonthlyTokensM)} tok<span class="sub-val">~$${Math.round(e.effectiveMonthlyApiValueUsd).toLocaleString()} API</span></td>
          <td class="num">${fmtPricePerMtok(e.effectiveRealUsdPerMtok)}<span class="sub-val">API ${fmtPricePerMtok(e.apiBlendedUsdPerMtok)}</span></td>
          <td class="num">${fmtCostPerTask(e.effectiveSubCostPerTaskUsd)}<span class="sub-val">API ${fmtCostPerTask(e.aaApiCostPerTaskUsd)}</span></td>
          <td class="num"><strong>${e.relativeCost.toFixed(2)}×</strong></td>
          <td class="num"><strong>${e.effectiveScore.toFixed(2)}</strong><span class="sub-val">Coding ${e.codingIndex.toFixed(1)} · Intel ${e.intelligenceIndex != null ? e.intelligenceIndex.toFixed(1) : '—'}</span></td>
          <td>
            <span class="badge ${badgeClass}" title="${escTitle}">
              ${e.status} <span class="conf-tag">(${e.confidence})</span>
            </span>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderFilterPills() {
  const planPills = document.getElementById('planPills');
  planPills.innerHTML = state.data.plans
    .map((p) => {
      const active = state.selectedPlans.has(p.id);
      const fee = state.teamAnnual && p.annualMonthlyFeeUsd ? p.annualMonthlyFeeUsd : p.monthlyFeeUsd;
      return `
        <button type="button" class="filter-pill ${active ? 'active' : ''}" data-plan="${p.id}" title="${p.tierNote}">
          <span class="dot" style="background:${p.color}"></span>
          <span>${p.name}</span>
          <span class="fee">$${fee % 1 === 0 ? fee : fee.toFixed(2)}</span>
        </button>
      `;
    })
    .join('');

  const families = [...new Set(state.data.entries.map((e) => e.modelFamily))];
  const modelPills = document.getElementById('modelPills');
  modelPills.innerHTML = families
    .map((fam) => {
      const active = state.selectedModels.has(fam);
      return `
        <button type="button" class="filter-pill ${active ? 'active' : ''}" data-model="${fam}">
          ${fam}
        </button>
      `;
    })
    .join('');
}

function applyPreset(preset) {
  state.preset = preset;
  state.selectedPlans.clear();
  for (const p of state.data.plans) {
    if (preset === 'under20' && p.under20) state.selectedPlans.add(p.id);
    if (preset === 'all8' && p.inUserEight) state.selectedPlans.add(p.id);
    if (preset === 'all9') state.selectedPlans.add(p.id);
  }
  state.selectedModels = new Set(state.data.entries.map((e) => e.modelFamily));

  document.querySelectorAll('#presetToggle .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === preset);
  });
  document.getElementById('presetSubtitle').textContent = PRESET_TITLES[preset];
  renderFilterPills();
  updateAll();
}

function updateAll() {
  const bm = BENCHMARKS[state.benchmark];
  document.getElementById('indexLegend').innerHTML = bm.legendHtml;
  document.getElementById('scoreColHeader').textContent = bm.shortLabel;
  const entries = getActiveEntries();
  renderChart(entries);
  renderPicks(entries);
  renderTable(entries);
}

function renderFooterMeta() {
  document.getElementById('generatedAt').textContent = `Snapshot generated ${state.data.meta.generatedAt}`;
}

function bindEvents() {
  document.getElementById('presetToggle').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-preset]');
    if (!btn) return;
    applyPreset(btn.dataset.preset);
  });

  document.getElementById('benchmarkSelect').addEventListener('change', (ev) => {
    state.benchmark = ev.target.value;
    updateAll();
  });

  document.getElementById('claude2xCheck').addEventListener('change', (ev) => {
    state.claude2x = ev.target.checked;
    updateAll();
  });

  document.getElementById('modeToggle').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-mode]');
    if (!btn) return;
    state.mode = btn.dataset.mode;
    document.querySelectorAll('#modeToggle .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    updateAll();
  });

  document.getElementById('labelToggle').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-labels]');
    if (!btn) return;
    state.labels = btn.dataset.labels;
    document.querySelectorAll('#labelToggle .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    updateAll();
  });

  const slider = document.getElementById('utilSlider');
  slider.addEventListener('input', () => {
    state.utilization = Number(slider.value);
    document.getElementById('utilValue').textContent = `${state.utilization}%`;
    const mult = (100 / state.utilization).toFixed(2);
    document.getElementById('utilHint').textContent =
      state.utilization === 100
        ? '100% utilization = full monthly allowance used (1.00× base effective cost)'
        : `${state.utilization}% utilization = ${mult}× effective $/MTok and $/task`;
    updateAll();
  });

  document.getElementById('teamAnnualCheck').addEventListener('change', (ev) => {
    state.teamAnnual = ev.target.checked;
    renderFilterPills();
    updateAll();
  });

  document.getElementById('measuredOnlyCheck').addEventListener('change', (ev) => {
    state.measuredOnly = ev.target.checked;
    updateAll();
  });

  document.getElementById('planPills').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-plan]');
    if (!btn) return;
    const id = btn.dataset.plan;
    if (state.selectedPlans.has(id)) state.selectedPlans.delete(id);
    else state.selectedPlans.add(id);
    // Switch preset out of strict under20 filter if user manually adds >$20 plan
    const plan = state.data.plans.find((p) => p.id === id);
    if (plan && !plan.under20 && state.selectedPlans.has(id) && state.preset === 'under20') {
      state.preset = 'custom';
      document.querySelectorAll('#presetToggle .seg-btn').forEach((b) => b.classList.remove('active'));
      document.getElementById('presetSubtitle').textContent = 'Custom plan selection';
    }
    renderFilterPills();
    updateAll();
  });

  document.getElementById('modelPills').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-model]');
    if (!btn) return;
    const fam = btn.dataset.model;
    if (state.selectedModels.has(fam)) state.selectedModels.delete(fam);
    else state.selectedModels.add(fam);
    renderFilterPills();
    updateAll();
  });

  document.getElementById('plansAllBtn').addEventListener('click', () => {
    state.preset = 'all9';
    state.selectedPlans = new Set(state.data.plans.map((p) => p.id));
    document.querySelectorAll('#presetToggle .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.preset === 'all9'));
    document.getElementById('presetSubtitle').textContent = PRESET_TITLES.all9;
    renderFilterPills();
    updateAll();
  });

  document.getElementById('plansNoneBtn').addEventListener('click', () => {
    state.selectedPlans.clear();
    renderFilterPills();
    updateAll();
  });

  document.getElementById('modelsAllBtn').addEventListener('click', () => {
    state.selectedModels = new Set(state.data.entries.map((e) => e.modelFamily));
    renderFilterPills();
    updateAll();
  });

  document.getElementById('modelsNoneBtn').addEventListener('click', () => {
    state.selectedModels.clear();
    renderFilterPills();
    updateAll();
  });

  document.getElementById('tableSearch').addEventListener('input', (ev) => {
    state.searchQuery = ev.target.value;
    renderTable(getActiveEntries());
  });

  document.querySelectorAll('#compareTable thead th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (state.sortKey === k) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortKey = k;
        state.sortDir = k === 'effectiveScore' || k === 'monthlyTokensM' ? 'desc' : 'asc';
      }
      renderTable(getActiveEntries());
    });
  });
}

async function init() {
  const res = await fetch('data.json');
  state.data = await res.json();
  renderFooterMeta();
  bindEvents();
  applyPreset('under20');
}

init().catch((err) => {
  console.error(err);
  document.getElementById('picksGrid').innerHTML =
    `<div class="pick-card"><strong>Failed to load data.json.</strong> Open via a local web server (e.g. <code>python3 -m http.server</code>) instead of <code>file://</code>.</div>`;
});
