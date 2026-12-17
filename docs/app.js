/* ============================================================================
   app.js — Interactive GA4 + BigQuery Executive BI Dashboard
   Reads verified BigQuery exports from window.GA4_BI_DATA (docs/data.js).
   ============================================================================ */

(function () {
  "use strict";

  const DATA = window.GA4_BI_DATA;
  if (!DATA) {
    console.error("GA4_BI_DATA payload missing.");
    return;
  }

  const COLORS = {
    navy: "#0f2942",
    blue: "#1d63b8",
    blueSoft: "#93c5fd",
    teal: "#0d9488",
    amber: "#d97706",
    coral: "#dc2626",
    slate: "#64748b",
    slateSoft: "#94a3b8",
    grid: "#e2e8f0",
  };

  const state = {
    activeTab: "qa",
    month: "ALL",
    model: "first_touch",
    device: "ALL",
    trendOverlay: "ma7",
    marginPct: 50,
    paidSpend: 14000,
    reallocAmount: 2000,
    reallocTarget: "External Referral",
    haircut: 0.5,
  };

  const charts = {};

  // Formatting helpers
  const fmtUSD = (v, decimals = 0) =>
    v === null || v === undefined || Number.isNaN(v)
      ? "—"
      : "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  const fmtInt = (v) =>
    v === null || v === undefined ? "—" : Math.round(Number(v)).toLocaleString("en-US");

  const fmtPct = (v, decimals = 1) =>
    v === null || v === undefined ? "—" : Number(v).toFixed(decimals) + "%";

  const fmtX = (v) =>
    v === null || v === undefined || Number.isNaN(v) ? "—" : Number(v).toFixed(2) + "×";

  // Custom lightweight reference-line plugin for Chart.js 4 (zero external plugin dependency)
  const refLinePlugin = {
    id: "customRefLine",
    beforeDatasetsDraw(chart) {
      const opts = chart.options.plugins && chart.options.plugins.customRefLine;
      if (!opts || !opts.enabled) return;

      const { ctx, chartArea, scales } = chart;
      ctx.save();

      if (opts.axis === "y" && scales.y) {
        const yPx = scales.y.getPixelForValue(opts.value);
        if (yPx >= chartArea.top && yPx <= chartArea.bottom) {
          ctx.beginPath();
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = opts.color || COLORS.coral;
          ctx.lineWidth = 1.8;
          ctx.moveTo(chartArea.left, yPx);
          ctx.lineTo(chartArea.right, yPx);
          ctx.stroke();

          if (opts.label) {
            ctx.setLineDash([]);
            ctx.font = "700 11px Inter, sans-serif";
            const tw = ctx.measureText(opts.label).width;
            const boxX = chartArea.left + 8;
            const boxY = Math.max(chartArea.top + 4, yPx - 24);
            ctx.fillStyle = "rgba(254, 242, 242, 0.96)";
            ctx.strokeStyle = "#fca5a5";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(boxX, boxY, tw + 14, 20, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = opts.color || COLORS.coral;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(opts.label, boxX + 7, boxY + 10);
          }
        }
      }

      if (opts.axis === "x" && scales.x) {
        const xPx = scales.x.getPixelForValue(opts.value);
        if (xPx >= chartArea.left && xPx <= chartArea.right) {
          ctx.beginPath();
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = opts.color || COLORS.navy;
          ctx.lineWidth = 1.6;
          ctx.moveTo(xPx, chartArea.top);
          ctx.lineTo(xPx, chartArea.bottom);
          ctx.stroke();

          if (opts.label) {
            ctx.setLineDash([]);
            ctx.font = "700 11px Inter, sans-serif";
            const tw = ctx.measureText(opts.label).width;
            const boxX = Math.min(xPx + 6, chartArea.right - tw - 16);
            const boxY = chartArea.bottom - 28;
            ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
            ctx.strokeStyle = COLORS.grid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(boxX, boxY, tw + 12, 20, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = opts.color || COLORS.navy;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(opts.label, boxX + 6, boxY + 10);
          }
        }
      }

      ctx.restore();
    },
  };

  Chart.register(refLinePlugin);
  Chart.defaults.font.family = "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
  Chart.defaults.color = "#475569";

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      charts[key] = null;
    }
  }

  function updateFilterSummary() {
    const mLabels = {
      ALL: "All 92 Days",
      "2020-11": "Nov 2020",
      "2020-12": "Dec 2020",
      "2021-01": "Jan 2021",
    };
    const modLabels = {
      first_touch: "First-Touch",
      linear: "Linear MTA",
      last_touch: "Last-Touch",
    };
    const devLabel = state.device === "ALL" ? "All Devices" : state.device;
    document.getElementById("active-filter-summary").textContent =
      `${mLabels[state.month]} | ${modLabels[state.model]} | ${devLabel}`;
  }

  /* ==========================================================================
     TAB 1: TRACKING QA & DAILY TREND
     ========================================================================== */
  function renderTabQA() {
    const rows =
      state.month === "ALL"
        ? DATA.daily_trend
        : DATA.daily_trend.filter((d) => d.month === state.month);

    const revSum = rows.reduce((s, r) => s + r.daily_revenue, 0);
    const sessSum = rows.reduce((s, r) => s + r.sessions, 0);
    const txnSum = rows.reduce((s, r) => s + r.valid_transactions, 0);

    // KPI Cards
    document.getElementById("qa-kpi-rev").textContent = fmtUSD(revSum, 0);
    if (state.month === "ALL") {
      document.getElementById("qa-kpi-rev-sub").textContent = "100% reconciled across all 7 SQL scripts";
      document.getElementById("qa-kpi-sess").textContent = fmtInt(DATA.meta.stitched_sessions_total);
      document.getElementById("qa-kpi-sess-sub").textContent = "Stitched 92-day sessions (4,066 unique buyers)";
      document.getElementById("qa-kpi-txns").textContent = fmtInt(DATA.qa_audit.unique_valid_transactions);
      document.getElementById("qa-kpi-txns-sub").textContent = "vs. 5,692 raw fires (+21.8% event overcount)";
      document.getElementById("qa-kpi-aov").textContent = fmtUSD(DATA.qa_audit.true_aov, 2);
      document.getElementById("qa-kpi-aov-sub").textContent = "+$17.74 vs. $63.63 naive raw-event AOV";
    } else {
      const share = (100 * revSum) / DATA.meta.reconciled_revenue;
      document.getElementById("qa-kpi-rev-sub").textContent = `${share.toFixed(1)}% of 92-day total ($362,165)`;
      document.getElementById("qa-kpi-sess").textContent = fmtInt(sessSum);
      document.getElementById("qa-kpi-sess-sub").textContent = `Avg ${fmtInt(sessSum / rows.length)} sessions / day`;
      document.getElementById("qa-kpi-txns").textContent = fmtInt(txnSum);
      if (state.month === "2020-11") {
        document.getElementById("qa-kpi-txns-sub").textContent = "Understated: Nov 1–10 outage logged only 9 valid IDs";
        document.getElementById("qa-kpi-aov").textContent = fmtUSD(revSum / Math.max(txnSum, 1), 2);
        document.getElementById("qa-kpi-aov-sub").textContent = "Inflated by Nov 1–10 missing IDs ($28.8K)";
      } else if (state.month === "2020-12") {
        document.getElementById("qa-kpi-txns-sub").textContent = "Peak day: 156 valid IDs on Dec 11";
        document.getElementById("qa-kpi-aov").textContent = fmtUSD(revSum / Math.max(txnSum, 1), 2);
        document.getElementById("qa-kpi-aov-sub").textContent = "Clean tracking — holiday peak month";
      } else {
        document.getElementById("qa-kpi-txns-sub").textContent = "-60.6% txns vs. Dec (+ Jan 31 $0 drop)";
        document.getElementById("qa-kpi-aov").textContent = fmtUSD(revSum / Math.max(txnSum, 1), 2);
        document.getElementById("qa-kpi-aov-sub").textContent = "Post-holiday AOV contraction (-9.3% vs. Dec)";
      }
    }

    const titleMap = {
      ALL: "92-Day Daily Revenue Trend & GA4 Instrumentation Outages",
      "2020-11": "November 2020 — Transaction ID Outage (Nov 1–10) & Cyber Monday Peak",
      "2020-12": "December 2020 — Holiday Surge & Pre-Christmas Shipping Cutoff",
      "2021-01": "January 2021 — Post-Holiday Revenue Slump (-64.3%) & Jan 31 $0 Drop",
    };
    document.getElementById("trend-chart-title").textContent = titleMap[state.month];

    // Chart 1A: Daily Trend
    const labels = rows.map((r) => {
      const dt = new Date(r.report_date + "T00:00:00");
      return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    });
    const barColors = rows.map((r) => {
      if (r.flag === "id_outage" || r.flag === "zero_drop") return "rgba(220, 38, 38, 0.78)";
      if (r.flag === "cyber_monday") return COLORS.teal;
      if (r.flag === "shipping_cutoff") return COLORS.blue;
      return "rgba(147, 197, 253, 0.85)";
    });

    const datasets = [
      {
        type: "bar",
        label: "Daily Revenue ($)",
        data: rows.map((r) => r.daily_revenue),
        backgroundColor: barColors,
        borderRadius: 2,
        yAxisID: "y",
        order: 2,
      },
    ];

    const scales = {
      x: {
        grid: { display: false },
        ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12, font: { size: 11 } },
      },
      y: {
        beginAtZero: true,
        suggestedMax: 13200,
        grid: { color: COLORS.grid },
        ticks: {
          font: { size: 11 },
          callback: (v) => "$" + (v >= 1000 ? (v / 1000).toFixed(0) + "K" : v),
        },
      },
    };

    if (state.trendOverlay === "ma7") {
      datasets.push({
        type: "line",
        label: "7-Day Moving Avg ($)",
        data: rows.map((r) => r.rev_7d_avg),
        borderColor: COLORS.navy,
        backgroundColor: COLORS.navy,
        borderWidth: 2.4,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.25,
        yAxisID: "y",
        order: 1,
      });
    } else {
      datasets.push({
        type: "line",
        label: "Daily Sessions",
        data: rows.map((r) => r.sessions),
        borderColor: COLORS.navy,
        backgroundColor: COLORS.navy,
        borderWidth: 2.2,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.2,
        yAxisID: "y1",
        order: 1,
      });
      scales.y1 = {
        position: "right",
        beginAtZero: true,
        grid: { drawOnChartArea: false },
        ticks: {
          font: { size: 11 },
          callback: (v) => (v / 1000).toFixed(1) + "K",
        },
      };
    }

    destroyChart("dailyTrend");
    charts.dailyTrend = new Chart(document.getElementById("chart-daily-trend"), {
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterBody(items) {
                const idx = items[0].dataIndex;
                const row = rows[idx];
                const extra = [
                  `Valid Txns: ${fmtInt(row.valid_transactions)}`,
                  `Sessions: ${fmtInt(row.sessions)}`,
                ];
                if (row.flag === "id_outage") extra.push("⚠ Nov 1–10 Transaction ID Outage");
                if (row.flag === "cyber_monday") extra.push("★ Cyber Monday Peak ($11,990)");
                if (row.flag === "shipping_cutoff") extra.push("★ Pre-Christmas Cutoff ($11,509)");
                if (row.flag === "zero_drop") extra.push("⚠ Final-Day $0 Tracking Drop");
                return extra;
              },
            },
          },
        },
        scales,
      },
    });

    // Chart 1B: Raw GA4 Attribution Audit
    if (!charts.rawAudit) {
      const rc = [...DATA.raw_channels].sort((a, b) => b.total_revenue - a.total_revenue);
      const rcColors = rc.map((r) => {
        if (r.quality_status.includes("Impaired")) return COLORS.coral;
        if (r.quality_status.includes("Pre-gclid")) return COLORS.amber;
        return COLORS.blue;
      });
      charts.rawAudit = new Chart(document.getElementById("chart-raw-audit"), {
        type: "bar",
        data: {
          labels: rc.map((r) => r.channel_group),
          datasets: [
            {
              label: "Raw Attributed Revenue ($)",
              data: rc.map((r) => r.total_revenue),
              backgroundColor: rcColors,
              borderRadius: 4,
              barThickness: 22,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label(ctx) {
                  const row = rc[ctx.dataIndex];
                  return ` ${fmtUSD(row.total_revenue)} (${row.revenue_share_pct}% share | ${row.session_cvr_pct}% CVR) — ${row.quality_status}`;
                },
              },
            },
          },
          scales: {
            x: {
              beginAtZero: true,
              suggestedMax: 118000,
              grid: { color: COLORS.grid },
              ticks: { callback: (v) => "$" + (v / 1000).toFixed(0) + "K" },
            },
            y: { grid: { display: false }, ticks: { font: { weight: "600", size: 11 } } },
          },
        },
      });
    }

    // Chart 1C: Before vs After Remediation
    if (!charts.remediationLift) {
      const rawPaid = DATA.raw_channels.find((c) => c.channel_group === "Paid Search");
      const fixPaid = DATA.session_channels.find((c) => c.session_channel === "Paid Search");
      const rawRef = DATA.raw_channels.find((c) => c.channel_group === "External Referral");
      const fixRef = DATA.session_channels.find((c) => c.session_channel === "External Referral");
      const rawOrg = DATA.raw_channels.find((c) => c.channel_group === "Organic Search");
      const fixOrg = DATA.session_channels.find((c) => c.session_channel === "Organic Search");

      charts.remediationLift = new Chart(document.getElementById("chart-remediation-lift"), {
        type: "bar",
        data: {
          labels: ["Organic Search", "External Referral", "Paid Search (gclid)"],
          datasets: [
            {
              label: "Raw GA4 (Before Fix)",
              data: [rawOrg.total_revenue, rawRef.total_revenue, rawPaid.total_revenue],
              backgroundColor: COLORS.slateSoft,
              borderRadius: 4,
            },
            {
              label: "Session Remediated (After Fix)",
              data: [fixOrg.total_revenue, fixRef.total_revenue, fixPaid.total_revenue],
              backgroundColor: COLORS.teal,
              borderRadius: 4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: {
              callbacks: {
                label(ctx) {
                  return ` ${ctx.dataset.label}: ${fmtUSD(ctx.parsed.y)}`;
                },
              },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { font: { weight: "600", size: 11 } } },
            y: {
              beginAtZero: true,
              suggestedMax: 138000,
              grid: { color: COLORS.grid },
              ticks: { callback: (v) => "$" + (v / 1000).toFixed(0) + "K" },
            },
          },
        },
      });
    }
  }

  /* ==========================================================================
     TAB 2: MULTI-TOUCH ATTRIBUTION & ROAS SIMULATOR
     ========================================================================== */
  function getDynamicMtaRows() {
    return DATA.mta_roas.map((r) => {
      const spend = r.touch_channel === "Paid Search" ? state.paidSpend : r.modeled_spend;
      return {
        ...r,
        sim_spend: spend,
        sim_ft_roas: spend > 0 ? r.first_touch_rev / spend : null,
        sim_lt_roas: spend > 0 ? r.last_touch_rev / spend : null,
        sim_lin_roas: spend > 0 ? r.linear_rev / spend : null,
        sim_ft_cpa: r.first_touch_orders > 0 ? spend / r.first_touch_orders : 0,
      };
    });
  }

  function renderTabMTA() {
    const rows = getDynamicMtaRows();
    const paid = rows.find((r) => r.touch_channel === "Paid Search");
    const breakeven = 1 / (state.marginPct / 100);

    const modelRevKey =
      state.model === "first_touch"
        ? "first_touch_rev"
        : state.model === "linear"
        ? "linear_rev"
        : "last_touch_rev";
    const modelRoasKey =
      state.model === "first_touch"
        ? "sim_ft_roas"
        : state.model === "linear"
        ? "sim_lin_roas"
        : "sim_lt_roas";
    const modelLabel =
      state.model === "first_touch"
        ? "First-Touch"
        : state.model === "linear"
        ? "Linear MTA"
        : "Last-Touch";

    // Top 4 KPIs
    document.getElementById("mta-kpi-total-sub").textContent = `${modelLabel} total — zero join fan-out`;
    document.getElementById("mta-kpi-paid-rev").textContent = fmtUSD(paid[modelRevKey], 0);
    const multVsRaw = paid[modelRevKey] / DATA.meta.raw_paid_rev;
    document.getElementById("mta-kpi-paid-rev-sub").textContent = `${multVsRaw.toFixed(1)}× vs. raw GA4 ($9,056)`;

    const activePaidRoas = paid[modelRoasKey];
    const roasEl = document.getElementById("mta-kpi-paid-roas");
    roasEl.textContent = fmtX(activePaidRoas);
    roasEl.className = "kpi-value " + (activePaidRoas >= breakeven ? "positive" : "negative");
    document.getElementById("mta-kpi-paid-roas-sub").textContent =
      activePaidRoas >= breakeven
        ? `PROFITABLE (+${(activePaidRoas - breakeven).toFixed(2)}× above ${breakeven.toFixed(2)}× breakeven)`
        : `BELOW BREAKEVEN (${(activePaidRoas - breakeven).toFixed(2)}× vs. ${breakeven.toFixed(2)}× target)`;

    // Chart 2A: Grouped MTA Revenue (Top 4 channels)
    const order = ["Organic Search", "Direct", "External Referral", "Paid Search"];
    const top4 = order.map((ch) => rows.find((r) => r.touch_channel === ch));

    const alphaFor = (m) => (state.model === m ? 1.0 : 0.42);
    destroyChart("mtaCompare");
    charts.mtaCompare = new Chart(document.getElementById("chart-mta-compare"), {
      type: "bar",
      data: {
        labels: order,
        datasets: [
          {
            label: "First-Touch (Discovery)",
            data: top4.map((r) => r.first_touch_rev),
            backgroundColor: `rgba(13, 148, 136, ${alphaFor("first_touch")})`,
            borderRadius: 4,
          },
          {
            label: "Linear (Multi-Touch)",
            data: top4.map((r) => r.linear_rev),
            backgroundColor: `rgba(29, 99, 184, ${alphaFor("linear")})`,
            borderRadius: 4,
          },
          {
            label: "Last-Touch (Closer)",
            data: top4.map((r) => r.last_touch_rev),
            backgroundColor: `rgba(15, 41, 66, ${alphaFor("last_touch")})`,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label(ctx) {
                return ` ${ctx.dataset.label}: ${fmtUSD(ctx.parsed.y, 0)}`;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { weight: "600", size: 11 } } },
          y: {
            beginAtZero: true,
            suggestedMax: 175000,
            grid: { color: COLORS.grid },
            ticks: { callback: (v) => "$" + (v / 1000).toFixed(0) + "K" },
          },
        },
      },
    });

    // Chart 2B: Paid Search ROAS Decision Flip with live Breakeven Reference Line
    const rawPaidRoas = DATA.meta.raw_paid_rev / state.paidSpend;
    const roasSeries = [rawPaidRoas, paid.sim_lt_roas, paid.sim_lin_roas, paid.sim_ft_roas];
    const barCols = roasSeries.map((v, i) => {
      if (i === 0) return COLORS.coral;
      return v >= breakeven ? COLORS.teal : COLORS.amber;
    });
    const maxRoas = Math.max(...roasSeries, breakeven) * 1.24;

    destroyChart("roasFlip");
    charts.roasFlip = new Chart(document.getElementById("chart-roas-flip"), {
      type: "bar",
      data: {
        labels: ["Raw GA4\n(Pre-gclid)", "gclid Fixed\nLast-Touch", "gclid Fixed\nLinear MTA", "gclid Fixed\nFirst-Touch"],
        datasets: [
          {
            label: "Paid Search ROAS",
            data: roasSeries.map((v) => Number(v.toFixed(2))),
            backgroundColor: barCols,
            borderRadius: 5,
            barPercentage: 0.62,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          customRefLine: {
            enabled: true,
            axis: "y",
            value: breakeven,
            color: COLORS.coral,
            label: `${breakeven.toFixed(2)}× Breakeven (${state.marginPct}% Margin)`,
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const revs = [DATA.meta.raw_paid_rev, paid.last_touch_rev, paid.linear_rev, paid.first_touch_rev];
                return ` ${ctx.parsed.y.toFixed(2)}× ROAS (${fmtUSD(revs[ctx.dataIndex], 0)} on ${fmtUSD(state.paidSpend, 0)} spend)`;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { weight: "600", size: 11 } } },
          y: {
            beginAtZero: true,
            suggestedMax: maxRoas,
            grid: { color: COLORS.grid },
            ticks: { callback: (v) => v.toFixed(1) + "×" },
          },
        },
      },
    });

    // Simulator Outputs
    const cpc = state.paidSpend / 67509;
    document.getElementById("sim-margin-val").textContent = `${state.marginPct}% (${breakeven.toFixed(2)}× Breakeven)`;
    document.getElementById("sim-paid-spend-val").textContent = `${fmtUSD(state.paidSpend)} ($${cpc.toFixed(2)} CPC)`;
    document.getElementById("sim-realloc-val").textContent =
      `${fmtUSD(state.reallocAmount)} (${Math.round((state.reallocAmount / 2000) * 100)}% of waste)`;

    const ftRoasEl = document.getElementById("sim-out-ft-roas");
    ftRoasEl.textContent = fmtX(paid.sim_ft_roas);
    ftRoasEl.className = "sim-metric-val " + (paid.sim_ft_roas >= breakeven ? "positive" : "negative");

    const ltRoasEl = document.getElementById("sim-out-lt-roas");
    ltRoasEl.textContent = fmtX(paid.sim_lt_roas);
    ltRoasEl.className = "sim-metric-val " + (paid.sim_lt_roas >= breakeven ? "positive" : "negative");

    const paidBuyers = DATA.buyer_ltv.find((b) => b.acquisition_channel === "Paid Search");
    const simTrueCac = state.paidSpend / paidBuyers.unique_buyers;
    const simGmLtv = paidBuyers.avg_ltv_90d * (state.marginPct / 100);
    const cacEl = document.getElementById("sim-out-cac");
    cacEl.textContent = `${fmtUSD(simTrueCac, 2)} / ${fmtUSD(simGmLtv, 2)}`;
    cacEl.className = "sim-metric-val " + (simGmLtv >= simTrueCac ? "positive" : "negative");

    // Reallocation incremental model (transparent marginal diminishing-return haircut)
    const targetAvgRoas =
      state.reallocTarget === "External Referral"
        ? 13.51
        : state.reallocTarget === "Organic Search"
        ? 26.22
        : paid.sim_ft_roas;
    const marginalRoas = targetAvgRoas * state.haircut;
    const retiredRev = 98 * (state.reallocAmount / 2000);
    const grossAddedRev = state.reallocAmount * marginalRoas;
    const netAddedRev = Math.max(0, grossAddedRev - retiredRev);
    const netProfitLift = netAddedRev * (state.marginPct / 100);

    document.getElementById("sim-out-lift").textContent = "+" + fmtUSD(netProfitLift, 0);

    const paidStatus =
      paid.sim_ft_roas >= breakeven && paid.sim_lt_roas < breakeven
        ? `<strong>Classic Attribution Trap Active:</strong> Last-Touch (${fmtX(paid.sim_lt_roas)}) falls below ${breakeven.toFixed(2)}× breakeven and falsely triggers a budget cut, while First-Touch (${fmtX(paid.sim_ft_roas)}) proves Paid Search is profitable.`
        : paid.sim_lt_roas >= breakeven
        ? `<strong>Profitable Across All Models:</strong> At ${fmtUSD(state.paidSpend)} spend and ${state.marginPct}% margin, Paid Search clears ${breakeven.toFixed(2)}× breakeven on both Last-Touch and First-Touch.`
        : `<strong>Tight Margin Warning:</strong> At ${fmtUSD(state.paidSpend)} spend and ${state.marginPct}% margin, even First-Touch (${fmtX(paid.sim_ft_roas)}) sits below ${breakeven.toFixed(2)}× — prune non-converting keywords before scaling.`;

    document.getElementById("sim-verdict-text").innerHTML =
      `${paidStatus}<br/><br/><strong>Reallocation Impact:</strong> Shifting <strong>${fmtUSD(state.reallocAmount)}</strong> out of 0.05× Social/Affiliate into <strong>${state.reallocTarget}</strong> at a conservative <strong>${Math.round(state.haircut * 100)}% marginal efficiency (${marginalRoas.toFixed(2)}×)</strong> projects <strong>+${fmtUSD(netAddedRev, 0)}</strong> net 90-day revenue (<strong>+${fmtUSD(netProfitLift, 0)}</strong> gross profit).`;

    document.getElementById("roas-flip-note").innerHTML =
      `<strong>Decision Call (${state.marginPct}% Margin = ${breakeven.toFixed(2)}× Breakeven):</strong> First-Touch ROAS is <strong>${fmtX(paid.sim_ft_roas)}</strong> vs. Last-Touch <strong>${fmtX(paid.sim_lt_roas)}</strong> on <strong>${fmtUSD(state.paidSpend)}</strong> spend.`;

    // Highlight active column in MTA table
    document.querySelectorAll("#table-mta th[data-col]").forEach((th) => {
      const col = th.getAttribute("data-col");
      th.classList.toggle("active-col", col === state.model || col === "active_roas");
    });

    const sortedRows = [...rows].sort((a, b) => b[modelRevKey] - a[modelRevKey]);
    const totalSpend = sortedRows.reduce((s, r) => s + r.sim_spend, 0);
    const totalTouches = sortedRows.reduce((s, r) => s + r.converting_touches, 0);
    const mer = DATA.meta.reconciled_revenue / totalSpend;

    const tbody = document.getElementById("tbody-mta");
    tbody.innerHTML =
      sortedRows
        .map((r) => {
          const shiftTag =
            r.first_vs_last_delta > 0
              ? `<span class="tag tag-teal">+${fmtUSD(r.first_vs_last_delta)} (+${r.first_vs_last_pct}%)</span>`
              : r.first_vs_last_delta < -5000
              ? `<span class="tag tag-coral">${fmtUSD(r.first_vs_last_delta)} (${r.first_vs_last_pct}%)</span>`
              : `<span class="tag tag-slate">${fmtUSD(r.first_vs_last_delta)} (${r.first_vs_last_pct}%)</span>`;

          const activeRoas = r[modelRoasKey];
          const roasHtml =
            activeRoas === null
              ? "—"
              : activeRoas >= breakeven
              ? `<span class="tag tag-teal">${fmtX(activeRoas)}</span>`
              : activeRoas >= 1.0
              ? `<span class="tag tag-amber">${fmtX(activeRoas)}</span>`
              : `<span class="tag tag-coral">${fmtX(activeRoas)}</span>`;

          return `
            <tr>
              <td><strong>${r.touch_channel}</strong></td>
              <td class="num">${fmtUSD(r.sim_spend)}</td>
              <td class="num">${fmtInt(r.converting_touches)}</td>
              <td class="num ${state.model === "first_touch" ? "active-col" : ""}">${fmtUSD(r.first_touch_rev, 0)}</td>
              <td class="num ${state.model === "linear" ? "active-col" : ""}">${fmtUSD(r.linear_rev, 0)}</td>
              <td class="num ${state.model === "last_touch" ? "active-col" : ""}">${fmtUSD(r.last_touch_rev, 0)}</td>
              <td class="num">${shiftTag}</td>
              <td class="num active-col">${roasHtml}</td>
              <td class="num">${r.sim_spend > 0 ? fmtUSD(r.sim_ft_cpa, 2) : "$0.00"}</td>
            </tr>
          `;
        })
        .join("") +
      `
        <tr class="total-row">
          <td>Total Reconciled</td>
          <td class="num">${fmtUSD(totalSpend)}</td>
          <td class="num">${fmtInt(totalTouches)}</td>
          <td class="num">$362,165</td>
          <td class="num">$362,165</td>
          <td class="num">$362,165</td>
          <td class="num">$0</td>
          <td class="num">${mer.toFixed(2)}× MER</td>
          <td class="num">—</td>
        </tr>
      `;
  }

  /* ==========================================================================
     TAB 3: CONVERSION FUNNEL & 90-DAY LTV:CAC
     ========================================================================== */
  function renderTabLTV() {
    // Device Funnel aggregation
    let fView, fCart, fChk, fPur;
    if (state.device === "ALL") {
      fView = DATA.device_funnel.reduce((s, r) => s + r.view_item_sessions, 0);
      fCart = DATA.device_funnel.reduce((s, r) => s + r.add_to_cart_sessions, 0);
      fChk = DATA.device_funnel.reduce((s, r) => s + r.begin_checkout_sessions, 0);
      fPur = DATA.device_funnel.reduce((s, r) => s + r.purchase_sessions, 0);
    } else {
      const row = DATA.device_funnel.find((r) => r.device_category === state.device);
      fView = row.view_item_sessions;
      fCart = row.add_to_cart_sessions;
      fChk = row.begin_checkout_sessions;
      fPur = row.purchase_sessions;
    }

    const v2c = (100 * fCart) / fView;
    const c2chk = (100 * fChk) / fCart;
    const chk2p = (100 * fPur) / fChk;
    const v2p = (100 * fPur) / fView;

    const devLabel = state.device === "ALL" ? "All Devices" : state.device;
    document.getElementById("ltv-kpi-views-lbl").textContent = `Product Views (${devLabel})`;
    document.getElementById("ltv-kpi-views").textContent = fmtInt(fView);
    document.getElementById("ltv-kpi-views-sub").textContent = `${fmtInt(fPur)} purchase sessions reached`;

    document.getElementById("ltv-kpi-cvr").textContent = fmtPct(v2p, 1);
    document.getElementById("ltv-kpi-cvr-sub").textContent =
      `View→Cart ${v2c.toFixed(1)}% • Checkout→Buy ${chk2p.toFixed(1)}%`;

    document.getElementById("funnel-chart-title").textContent = `Open Session Conversion Funnel — ${devLabel}`;
    document.getElementById("funnel-insight-note").innerHTML =
      `<strong>${devLabel} Funnel Leaks:</strong> <strong>-${(100 - v2c).toFixed(1)}%</strong> abandon between Product View and Cart, and <strong>-${(100 - chk2p).toFixed(1)}%</strong> drop between Checkout Start and Purchase.`;

    // Chart 3A: Funnel Horizontal Bars
    destroyChart("funnelBar");
    charts.funnelBar = new Chart(document.getElementById("chart-funnel-bar"), {
      type: "bar",
      data: {
        labels: ["View Item", "Add to Cart", "Begin Checkout", "Purchase"],
        datasets: [
          {
            label: `${devLabel} Sessions`,
            data: [fView, fCart, fChk, fPur],
            backgroundColor: [COLORS.navy, COLORS.blue, COLORS.teal, "#059669"],
            borderRadius: 5,
            barThickness: 28,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label(ctx) {
                const stepPcts = [100, v2c, c2chk, chk2p];
                const idx = ctx.dataIndex;
                return idx === 0
                  ? ` ${fmtInt(ctx.parsed.x)} sessions (100% baseline)`
                  : ` ${fmtInt(ctx.parsed.x)} sessions (${stepPcts[idx].toFixed(1)}% step CVR | -${(100 - stepPcts[idx]).toFixed(1)}% drop)`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: COLORS.grid },
            ticks: { callback: (v) => (v >= 1000 ? (v / 1000).toFixed(0) + "K" : v) },
          },
          y: { grid: { display: false }, ticks: { font: { weight: "700", size: 11 } } },
        },
      },
    });

    // Chart 3B: Device Conversion Comparison (static reference)
    if (!charts.deviceCvr) {
      const desk = DATA.device_funnel.find((r) => r.device_category === "Desktop");
      const mob = DATA.device_funnel.find((r) => r.device_category === "Mobile");
      const tab = DATA.device_funnel.find((r) => r.device_category === "Tablet");
      charts.deviceCvr = new Chart(document.getElementById("chart-device-cvr"), {
        type: "bar",
        data: {
          labels: ["View → Cart", "Cart → Checkout", "Checkout → Buy", "End-to-End"],
          datasets: [
            {
              label: "Desktop (44.8K views)",
              data: [desk.view_to_cart_pct, desk.cart_to_checkout_pct, desk.checkout_to_purchase_pct, desk.view_to_purchase_pct],
              backgroundColor: COLORS.navy,
              borderRadius: 3,
            },
            {
              label: "Mobile (30.5K views)",
              data: [mob.view_to_cart_pct, mob.cart_to_checkout_pct, mob.checkout_to_purchase_pct, mob.view_to_purchase_pct],
              backgroundColor: COLORS.teal,
              borderRadius: 3,
            },
            {
              label: "Tablet (1.7K views)",
              data: [tab.view_to_cart_pct, tab.cart_to_checkout_pct, tab.checkout_to_purchase_pct, tab.view_to_purchase_pct],
              backgroundColor: COLORS.slateSoft,
              borderRadius: 3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: { callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)}%` } },
          },
          scales: {
            x: { grid: { display: false }, ticks: { font: { weight: "600", size: 11 } } },
            y: {
              beginAtZero: true,
              suggestedMax: 85,
              grid: { color: COLORS.grid },
              ticks: { callback: (v) => v + "%" },
            },
          },
        },
      });
    }

    // Chart 3C: 90-Day LTV vs Dynamic Gross-Margin LTV vs Dynamic True CAC
    const coreOrder = ["Direct", "External Referral", "Paid Search", "Organic Search"];
    const core = coreOrder.map((ch) => {
      const r = DATA.buyer_ltv.find((b) => b.acquisition_channel === ch);
      const spend = ch === "Paid Search" ? state.paidSpend : r.modeled_spend;
      return {
        ...r,
        sim_spend: spend,
        sim_cac: r.unique_buyers > 0 ? spend / r.unique_buyers : 0,
        sim_gm_ltv: r.avg_ltv_90d * (state.marginPct / 100),
      };
    });

    document.getElementById("th-gm-ltv").textContent = `${state.marginPct}% GM LTV`;
    document.getElementById("ltv-cac-subtitle").textContent =
      `Core 4 channels at ${state.marginPct}% margin & ${fmtUSD(state.paidSpend)} Paid spend (Social/Affiliate excluded at $500 CAC)`;

    destroyChart("ltvCac");
    charts.ltvCac = new Chart(document.getElementById("chart-ltv-cac"), {
      type: "bar",
      data: {
        labels: coreOrder,
        datasets: [
          {
            label: "Avg 90d Buyer LTV",
            data: core.map((r) => r.avg_ltv_90d),
            backgroundColor: COLORS.blue,
            borderRadius: 4,
          },
          {
            label: `${state.marginPct}% Gross-Margin LTV`,
            data: core.map((r) => Number(r.sim_gm_ltv.toFixed(2))),
            backgroundColor: COLORS.teal,
            borderRadius: 4,
          },
          {
            label: "True Customer CAC",
            data: core.map((r) => Number(r.sim_cac.toFixed(2))),
            backgroundColor: COLORS.amber,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } },
          tooltip: { callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${fmtUSD(ctx.parsed.y, 2)}` } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { weight: "600", size: 11 } } },
          y: {
            beginAtZero: true,
            suggestedMax: 108,
            grid: { color: COLORS.grid },
            ticks: { callback: (v) => "$" + v },
          },
        },
      },
    });

    // Chart 3D: Repeat-Buyer Rate Leaderboard
    if (!charts.repeatRate) {
      const rep = [...DATA.buyer_ltv].sort((a, b) => b.repeat_rate_pct - a.repeat_rate_pct);
      const repColors = rep.map((r) =>
        r.repeat_rate_pct === 0 ? COLORS.coral : r.repeat_rate_pct >= 9.0 ? COLORS.teal : COLORS.blue
      );
      charts.repeatRate = new Chart(document.getElementById("chart-repeat-rate"), {
        type: "bar",
        data: {
          labels: rep.map((r) => r.acquisition_channel),
          datasets: [
            {
              label: "90-Day Repeat-Buyer Rate (%)",
              data: rep.map((r) => r.repeat_rate_pct),
              backgroundColor: repColors,
              borderRadius: 4,
              barThickness: 22,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            customRefLine: {
              enabled: true,
              axis: "x",
              value: DATA.meta.store_repeat_rate_pct,
              color: COLORS.navy,
              label: `Store Avg: ${DATA.meta.store_repeat_rate_pct}%`,
            },
            tooltip: {
              callbacks: {
                label(ctx) {
                  const row = rep[ctx.dataIndex];
                  return ` ${row.repeat_rate_pct}% (${fmtInt(row.repeat_buyers)} of ${fmtInt(row.unique_buyers)} buyers)`;
                },
              },
            },
          },
          scales: {
            x: {
              beginAtZero: true,
              suggestedMax: 12,
              grid: { color: COLORS.grid },
              ticks: { callback: (v) => v + "%" },
            },
            y: { grid: { display: false }, ticks: { font: { weight: "600", size: 11 } } },
          },
        },
      });
    }

    // Channel Unit Economics Table
    const breakeven = 1 / (state.marginPct / 100);
    const tbodyLtv = document.getElementById("tbody-ltv");
    tbodyLtv.innerHTML =
      DATA.buyer_ltv
        .map((r) => {
          const spend = r.acquisition_channel === "Paid Search" ? state.paidSpend : r.modeled_spend;
          const cac = r.unique_buyers > 0 ? spend / r.unique_buyers : 0;
          const gmLtv = r.avg_ltv_90d * (state.marginPct / 100);
          const ratio = spend > 0 ? r.total_revenue / spend : null;

          let actionBadge = `<span class="tag tag-teal">${r.action_tag}</span>`;
          if (r.action_tag.includes("Pause")) actionBadge = `<span class="tag tag-coral">${r.action_tag}</span>`;
          else if (r.action_tag.includes("Keep")) actionBadge = `<span class="tag tag-blue">${r.action_tag}</span>`;
          else if (r.action_tag.includes("Retain")) actionBadge = `<span class="tag tag-slate">${r.action_tag}</span>`;

          const ratioHtml =
            ratio === null
              ? "—"
              : ratio >= breakeven
              ? `<span class="tag tag-teal">${fmtX(ratio)}</span>`
              : `<span class="tag tag-coral">${fmtX(ratio)}</span>`;

          return `
            <tr>
              <td><strong>${r.acquisition_channel}</strong></td>
              <td class="num">${fmtInt(r.unique_buyers)}</td>
              <td class="num">${fmtInt(r.repeat_buyers)}</td>
              <td class="num">${fmtPct(r.repeat_rate_pct, 1)}</td>
              <td class="num">${fmtUSD(r.avg_ltv_90d, 2)}</td>
              <td class="num">${fmtUSD(gmLtv, 2)}</td>
              <td class="num">${fmtUSD(spend)}</td>
              <td class="num">${fmtUSD(cac, 2)}</td>
              <td class="num">${ratioHtml}</td>
              <td>${actionBadge}</td>
            </tr>
          `;
        })
        .join("") +
      `
        <tr class="total-row">
          <td>Store Total / Blended Avg</td>
          <td class="num">${fmtInt(DATA.meta.unique_buyers_total)}</td>
          <td class="num">${fmtInt(DATA.meta.repeat_buyers_total)}</td>
          <td class="num">${fmtPct(DATA.meta.store_repeat_rate_pct, 1)}</td>
          <td class="num">${fmtUSD(DATA.meta.blended_ltv_90d, 2)}</td>
          <td class="num">${fmtUSD(DATA.meta.blended_ltv_90d * (state.marginPct / 100), 2)}</td>
          <td class="num">${fmtUSD(DATA.meta.modeled_spend_total - 14000 + state.paidSpend)}</td>
          <td class="num">—</td>
          <td class="num">—</td>
          <td><span class="tag tag-teal">Reallocate $2,000 waste</span></td>
        </tr>
      `;
  }

  /* ==========================================================================
     TAB NAVIGATION & EVENT BINDINGS
     ========================================================================== */
  function renderActiveTab() {
    updateFilterSummary();
    if (state.activeTab === "qa") renderTabQA();
    if (state.activeTab === "mta") renderTabMTA();
    if (state.activeTab === "ltv") renderTabLTV();
  }

  function switchTab(tabKey) {
    state.activeTab = tabKey;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const isAct = btn.getAttribute("data-tab") === tabKey;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === "panel-" + tabKey);
    });
    renderActiveTab();
  }

  function bindEvents() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
    });

    document.getElementById("filter-month").addEventListener("change", (e) => {
      state.month = e.target.value;
      if (state.activeTab !== "qa") switchTab("qa");
      else renderActiveTab();
    });

    document.getElementById("filter-model").addEventListener("change", (e) => {
      state.model = e.target.value;
      if (state.activeTab !== "mta") switchTab("mta");
      else renderActiveTab();
    });

    document.getElementById("filter-device").addEventListener("change", (e) => {
      state.device = e.target.value;
      if (state.activeTab !== "ltv") switchTab("ltv");
      else renderActiveTab();
    });

    document.getElementById("btn-reset").addEventListener("click", () => {
      state.month = "ALL";
      state.model = "first_touch";
      state.device = "ALL";
      state.trendOverlay = "ma7";
      state.marginPct = 50;
      state.paidSpend = 14000;
      state.reallocAmount = 2000;
      state.reallocTarget = "External Referral";
      state.haircut = 0.5;

      document.getElementById("filter-month").value = "ALL";
      document.getElementById("filter-model").value = "first_touch";
      document.getElementById("filter-device").value = "ALL";
      document.getElementById("sim-margin").value = "50";
      document.getElementById("sim-paid-spend").value = "14000";
      document.getElementById("sim-realloc").value = "2000";
      document.getElementById("sim-target").value = "External Referral";
      document.getElementById("sim-haircut").value = "0.5";
      document.getElementById("toggle-ma7").classList.add("active");
      document.getElementById("toggle-sessions").classList.remove("active");
      renderActiveTab();
    });

    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.trendOverlay = btn.getAttribute("data-overlay");
        document.querySelectorAll(".seg-btn").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        renderTabQA();
      });
    });

    document.getElementById("sim-margin").addEventListener("input", (e) => {
      state.marginPct = Number(e.target.value);
      renderTabMTA();
    });

    document.getElementById("sim-paid-spend").addEventListener("input", (e) => {
      state.paidSpend = Number(e.target.value);
      renderTabMTA();
    });

    document.getElementById("sim-realloc").addEventListener("input", (e) => {
      state.reallocAmount = Number(e.target.value);
      renderTabMTA();
    });

    document.getElementById("sim-target").addEventListener("change", (e) => {
      state.reallocTarget = e.target.value;
      renderTabMTA();
    });

    document.getElementById("sim-haircut").addEventListener("change", (e) => {
      state.haircut = Number(e.target.value);
      renderTabMTA();
    });
  }

  bindEvents();
  renderActiveTab();
})();
