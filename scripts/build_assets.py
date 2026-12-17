"""
build_assets.py
Generates verified BigQuery summary CSVs, the upload-ready multi-tab
Looker Studio workbook (GA4_BigQuery_Looker_Studio_Data.xlsx), and
4 publication-grade 220-DPI executive PNG charts from Eric Moraes's
verified BigQuery Sandbox query outputs against:
  bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*
  (2020-11-01 to 2021-01-31; Total Revenue = $362,165.00).
"""

from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from matplotlib.ticker import FuncFormatter
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CHART_DIR = ROOT / "outputs" / "charts"
LOOKER_DIR = ROOT / "looker_studio"

plt.rcParams["text.parse_math"] = False
plt.rcParams["font.family"] = "DejaVu Sans"
plt.rcParams["axes.edgecolor"] = "#CBD5E1"
plt.rcParams["axes.linewidth"] = 0.8

NAVY = "#0F2942"
BLUE = "#1D63B8"
TEAL = "#0D9488"
AMBER = "#D97706"
CORAL = "#DC2626"
SLATE = "#64748B"
LIGHT_BG = "#F8FAFC"
GRID = "#E2E8F0"


def build_verified_dataframes():
    df_qa = pd.DataFrame([{
        "raw_purchase_events": 5692,
        "unique_purchase_sessions": 4848,
        "valid_revenue_events": 5242,
        "unique_valid_transactions": 4451,
        "total_revenue": 362165.0,
        "naive_aov": 63.63,
        "true_aov": 81.37,
        "raw_overcount_pct": 21.8,
    }])

    df_funnel = pd.DataFrame([
        {
            "device_category": "Desktop",
            "view_item_sessions": 44819,
            "add_to_cart_sessions": 8790,
            "begin_checkout_sessions": 6392,
            "purchase_sessions": 2749,
            "view_to_cart_pct": 19.6,
            "cart_to_checkout_pct": 72.7,
            "checkout_to_purchase_pct": 43.0,
            "view_to_purchase_pct": 6.1,
        },
        {
            "device_category": "Mobile",
            "view_item_sessions": 30501,
            "add_to_cart_sessions": 6077,
            "begin_checkout_sessions": 4474,
            "purchase_sessions": 1995,
            "view_to_cart_pct": 19.9,
            "cart_to_checkout_pct": 73.6,
            "checkout_to_purchase_pct": 44.6,
            "view_to_purchase_pct": 6.5,
        },
        {
            "device_category": "Tablet",
            "view_item_sessions": 1700,
            "add_to_cart_sessions": 321,
            "begin_checkout_sessions": 240,
            "purchase_sessions": 104,
            "view_to_cart_pct": 18.9,
            "cart_to_checkout_pct": 74.8,
            "checkout_to_purchase_pct": 43.3,
            "view_to_purchase_pct": 6.1,
        },
    ])

    df_raw_ch = pd.DataFrame([
        {"channel_group": "Organic Search",         "sessions": 122841, "valid_transactions": 1245, "total_revenue": 104007.0, "session_cvr_pct": 1.01, "aov": 83.54, "revenue_share_pct": 28.7, "quality_status": "Clean Attribution"},
        {"channel_group": "Direct",                 "sessions": 83459,  "valid_transactions": 969,  "total_revenue": 79650.0,  "session_cvr_pct": 1.16, "aov": 82.20, "revenue_share_pct": 22.0, "quality_status": "Clean Attribution"},
        {"channel_group": "Privacy / Data Deleted", "sessions": 22629,  "valid_transactions": 653,  "total_revenue": 50461.0,  "session_cvr_pct": 2.89, "aov": 77.28, "revenue_share_pct": 13.9, "quality_status": "Impaired / Tracking Loss"},
        {"channel_group": "Self-Referral (Bug)",    "sessions": 28849,  "valid_transactions": 557,  "total_revenue": 46521.0,  "session_cvr_pct": 1.93, "aov": 83.52, "revenue_share_pct": 12.8, "quality_status": "Impaired / Tracking Loss"},
        {"channel_group": "External Referral",      "sessions": 34675,  "valid_transactions": 435,  "total_revenue": 37000.0,  "session_cvr_pct": 1.25, "aov": 85.06, "revenue_share_pct": 10.2, "quality_status": "Clean Attribution"},
        {"channel_group": "Unclassified / Other",   "sessions": 52058,  "valid_transactions": 471,  "total_revenue": 35470.0,  "session_cvr_pct": 0.90, "aov": 75.31, "revenue_share_pct": 9.8,  "quality_status": "Impaired / Tracking Loss"},
        {"channel_group": "Paid Search",            "sessions": 15618,  "valid_transactions": 132,  "total_revenue": 9056.0,   "session_cvr_pct": 0.85, "aov": 68.61, "revenue_share_pct": 2.5,  "quality_status": "Under-counted (Pre-gclid)"},
    ])

    df_sess_ch = pd.DataFrame([
        {"session_channel": "Direct",              "sessions": 174768, "unique_users": 132154, "valid_transactions": 1695, "total_revenue": 144717.0, "session_cvr_pct": 0.97, "sessions_per_user": 1.32},
        {"session_channel": "Organic Search",      "sessions": 89949,  "unique_users": 78758,  "valid_transactions": 1583, "total_revenue": 122166.0, "session_cvr_pct": 1.76, "sessions_per_user": 1.14},
        {"session_channel": "External Referral",   "sessions": 25440,  "unique_users": 21880,  "valid_transactions": 868,  "total_revenue": 71387.0,  "session_cvr_pct": 3.41, "sessions_per_user": 1.16},
        {"session_channel": "Paid Search",         "sessions": 67509,  "unique_users": 65121,  "valid_transactions": 315,  "total_revenue": 23650.0,  "session_cvr_pct": 0.47, "sessions_per_user": 1.04},
        {"session_channel": "Affiliate / Partner", "sessions": 1333,   "unique_users": 1043,   "valid_transactions": 2,    "total_revenue": 167.0,    "session_cvr_pct": 0.15, "sessions_per_user": 1.28},
        {"session_channel": "Social / YouTube",    "sessions": 1130,   "unique_users": 1043,   "valid_transactions": 3,    "total_revenue": 78.0,     "session_cvr_pct": 0.27, "sessions_per_user": 1.08},
    ])

    df_mta = pd.DataFrame([
        {"touch_channel": "Direct",              "modeled_spend": 0.0,     "converting_touches": 5344, "first_touch_orders": 1238, "first_touch_rev": 105207.0, "last_touch_rev": 144717.0, "linear_rev": 137279.13, "first_touch_roas": np.nan, "last_touch_roas": np.nan, "linear_roas": np.nan, "first_touch_cpa": 0.00},
        {"touch_channel": "Organic Search",      "modeled_spend": 6000.0,  "converting_touches": 3448, "first_touch_orders": 1965, "first_touch_rev": 157321.0, "last_touch_rev": 122166.0, "linear_rev": 131382.33, "first_touch_roas": 26.22,  "last_touch_roas": 20.36,  "linear_roas": 21.90,  "first_touch_cpa": 3.05},
        {"touch_channel": "External Referral",   "modeled_spend": 5000.0,  "converting_touches": 1879, "first_touch_orders": 848,  "first_touch_rev": 67540.0,  "last_touch_rev": 71387.0,  "linear_rev": 67503.57,  "first_touch_roas": 13.51,  "last_touch_roas": 14.28,  "linear_roas": 13.50,  "first_touch_cpa": 5.90},
        {"touch_channel": "Paid Search",         "modeled_spend": 14000.0, "converting_touches": 618,  "first_touch_orders": 391,  "first_touch_rev": 31999.0,  "last_touch_rev": 23650.0,  "linear_rev": 25864.47,  "first_touch_roas": 2.29,   "last_touch_roas": 1.69,   "linear_roas": 1.85,   "first_touch_cpa": 35.81},
        {"touch_channel": "Social / YouTube",    "modeled_spend": 1500.0,  "converting_touches": 4,    "first_touch_orders": 3,    "first_touch_rev": 75.0,     "last_touch_rev": 78.0,     "linear_rev": 76.50,     "first_touch_roas": 0.05,   "last_touch_roas": 0.05,   "linear_roas": 0.05,   "first_touch_cpa": 500.00},
        {"touch_channel": "Affiliate / Partner", "modeled_spend": 500.0,   "converting_touches": 2,    "first_touch_orders": 1,    "first_touch_rev": 23.0,     "last_touch_rev": 167.0,    "linear_rev": 59.00,     "first_touch_roas": 0.05,   "last_touch_roas": 0.33,   "linear_roas": 0.12,   "first_touch_cpa": 500.00},
    ])
    df_mta["first_vs_last_delta"] = (df_mta["first_touch_rev"] - df_mta["last_touch_rev"]).round(2)
    df_mta["first_vs_last_pct"] = ((df_mta["first_touch_rev"] / df_mta["last_touch_rev"] - 1.0) * 100).round(1)

    df_ltv = pd.DataFrame([
        {"acquisition_channel": "Organic Search",      "unique_buyers": 1807, "repeat_buyers": 130, "repeat_rate_pct": 7.2, "avg_ltv_90d": 87.06, "total_revenue": 157321.0, "modeled_spend": 6000.0,  "true_cac": 3.32,   "ltv_cac_ratio": 26.22, "action_tag": "Scale SEO & Content"},
        {"acquisition_channel": "Direct",              "unique_buyers": 1131, "repeat_buyers": 93,  "repeat_rate_pct": 8.2, "avg_ltv_90d": 93.02, "total_revenue": 105207.0, "modeled_spend": 0.0,     "true_cac": 0.00,   "ltv_cac_ratio": np.nan, "action_tag": "Retain & Separate Brand"},
        {"acquisition_channel": "External Referral",   "unique_buyers": 762,  "repeat_buyers": 74,  "repeat_rate_pct": 9.7, "avg_ltv_90d": 88.64, "total_revenue": 67540.0,  "modeled_spend": 5000.0,  "true_cac": 6.56,   "ltv_cac_ratio": 13.51, "action_tag": "Expand High-Intent Partners"},
        {"acquisition_channel": "Paid Search",         "unique_buyers": 362,  "repeat_buyers": 25,  "repeat_rate_pct": 6.9, "avg_ltv_90d": 88.40, "total_revenue": 31999.0,  "modeled_spend": 14000.0, "true_cac": 38.67,  "ltv_cac_ratio": 2.29,  "action_tag": "Keep & Optimize Assisted Keywords"},
        {"acquisition_channel": "Social / YouTube",    "unique_buyers": 3,    "repeat_buyers": 0,   "repeat_rate_pct": 0.0, "avg_ltv_90d": 25.00, "total_revenue": 75.0,     "modeled_spend": 1500.0,  "true_cac": 500.00, "ltv_cac_ratio": 0.05,  "action_tag": "Pause / Audit UTMs ($1.5K)"},
        {"acquisition_channel": "Affiliate / Partner", "unique_buyers": 1,    "repeat_buyers": 0,   "repeat_rate_pct": 0.0, "avg_ltv_90d": 23.00, "total_revenue": 23.0,     "modeled_spend": 500.0,   "true_cac": 500.00, "ltv_cac_ratio": 0.05,  "action_tag": "Pause / Audit UTMs ($0.5K)"},
    ])
    df_ltv["gm_50_ltv_90d"] = (df_ltv["avg_ltv_90d"] * 0.50).round(2)

    df_daily = pd.read_csv(DATA_DIR / "06_daily_performance_trend.csv")
    df_daily["report_date"] = pd.to_datetime(df_daily["report_date"])
    df_daily["month"] = df_daily["report_date"].dt.strftime("%Y-%m")
    df_daily["session_cvr_pct"] = (100.0 * df_daily["valid_transactions"] / df_daily["sessions"]).round(2)
    df_daily["tracking_flag"] = np.where(
        df_daily["report_date"] <= "2020-11-10",
        "Transaction ID Outage (Nov 1-10)",
        np.where(
            df_daily["report_date"] == "2021-01-31",
            "Revenue Drop / Incomplete Day (Jan 31)",
            "Normal Tracking",
        ),
    )

    # Hard reconciliation assertions
    assert abs(df_qa["total_revenue"].iloc[0] - 362165.0) < 0.01
    assert df_funnel["purchase_sessions"].sum() == 4848
    assert abs(df_raw_ch["total_revenue"].sum() - 362165.0) < 0.01
    assert abs(df_sess_ch["total_revenue"].sum() - 362165.0) < 0.01
    assert abs(df_mta["first_touch_rev"].sum() - 362165.0) < 0.01
    assert abs(df_mta["last_touch_rev"].sum() - 362165.0) < 0.01
    assert abs(df_mta["linear_rev"].sum() - 362165.0) < 0.01
    assert abs(df_ltv["total_revenue"].sum() - 362165.0) < 0.01
    assert abs(df_daily["daily_revenue"].sum() - 362165.0) < 0.01

    return df_qa, df_funnel, df_raw_ch, df_sess_ch, df_mta, df_ltv, df_daily


def save_csvs(df_qa, df_funnel, df_raw_ch, df_sess_ch, df_mta, df_ltv):
    df_qa.to_csv(DATA_DIR / "01_purchase_data_quality_audit.csv", index=False)
    df_funnel.to_csv(DATA_DIR / "02_device_conversion_funnel.csv", index=False)
    df_raw_ch.to_csv(DATA_DIR / "03_raw_channel_tracking_audit.csv", index=False)
    df_sess_ch.to_csv(DATA_DIR / "03b_session_level_remediated_channels.csv", index=False)
    df_mta.to_csv(DATA_DIR / "04_multi_touch_attribution_roas.csv", index=False)
    df_ltv.to_csv(DATA_DIR / "05_buyer_ltv_cac_retention.csv", index=False)


def build_looker_workbook(df_qa, df_funnel, df_raw_ch, df_sess_ch, df_mta, df_ltv, df_daily):
    out_path = LOOKER_DIR / "GA4_BigQuery_Looker_Studio_Data.xlsx"
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # Also build long-format helper tab for Looker Studio grouped bar charts
    df_mta_long = pd.melt(
        df_mta[["touch_channel", "first_touch_rev", "linear_rev", "last_touch_rev"]],
        id_vars=["touch_channel"],
        var_name="attribution_model",
        value_name="attributed_revenue",
    )
    model_map = {
        "first_touch_rev": "First-Touch",
        "linear_rev": "Linear Multi-Touch",
        "last_touch_rev": "Last-Touch",
    }
    df_mta_long["attribution_model"] = df_mta_long["attribution_model"].map(model_map)

    df_daily_out = df_daily.copy()
    df_daily_out["report_date"] = df_daily_out["report_date"].dt.date

    sheets = [
        ("Daily_Trend", df_daily_out),
        ("MTA_ROAS_Model", df_mta),
        ("MTA_Long_Chart", df_mta_long),
        ("Buyer_LTV_CAC", df_ltv),
        ("Raw_Tracking_Audit", df_raw_ch),
        ("Session_Channels_Fixed", df_sess_ch),
        ("Device_Funnel", df_funnel),
        ("Purchase_QA_Audit", df_qa),
    ]

    hdr_fill = PatternFill(start_color="0F2942", end_color="0F2942", fill_type="solid")
    hdr_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    body_font = Font(name="Calibri", size=10, color="1E293B")
    alt_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    thin = Side(style="thin", color="CBD5E1")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for sheet_name, df in sheets:
        ws = wb.create_sheet(title=sheet_name)
        ws.views.sheetView[0].showGridLines = True
        headers = list(df.columns)
        for c_idx, h in enumerate(headers, start=1):
            cell = ws.cell(row=1, column=c_idx, value=h)
            cell.fill = hdr_fill
            cell.font = hdr_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = border

        for r_idx, row in enumerate(df.itertuples(index=False), start=2):
            for c_idx, val in enumerate(row, start=1):
                if pd.isna(val):
                    val = None
                cell = ws.cell(row=r_idx, column=c_idx, value=val)
                cell.font = body_font
                cell.border = border
                if r_idx % 2 == 1:
                    cell.fill = alt_fill
                col_name = headers[c_idx - 1]
                if col_name == "report_date":
                    cell.number_format = "yyyy-mm-dd"
                elif any(k in col_name for k in ["revenue", "rev", "spend", "aov", "ltv", "cac", "cpa", "delta"]):
                    if not col_name.endswith("_pct") and not col_name.endswith("_ratio"):
                        cell.number_format = "$#,##0.00"
                elif col_name.endswith("_roas") or col_name.endswith("_ratio"):
                    cell.number_format = "0.00"
                elif col_name.endswith("_pct"):
                    cell.number_format = "0.00"
                elif isinstance(val, (int, np.integer)):
                    cell.number_format = "#,##0"

        ws.freeze_panes = "A2"
        for c_idx, h in enumerate(headers, start=1):
            col_vals = [len(str(h))] + [len(str(v)) for v in df.iloc[:, c_idx - 1].dropna().head(50)]
            ws.column_dimensions[get_column_letter(c_idx)].width = min(max(col_vals) + 4, 34)

    wb.save(out_path)
    return out_path


def chart_01_tracking_audit_and_trend(df_daily, df_raw_ch):
    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(15.5, 5.8), gridspec_kw={"width_ratios": [1.55, 1.0]}
    )
    fig.patch.set_facecolor("white")

    # Left panel: Daily Revenue + 7-day rolling avg + instrumentation anomaly zones
    d = df_daily.sort_values("report_date").copy()
    d["rev_7d"] = d["daily_revenue"].rolling(7, min_periods=1).mean()

    ax1.axvspan(pd.Timestamp("2020-11-01"), pd.Timestamp("2020-11-10"), color="#FEE2E2", alpha=0.75, zorder=1)
    ax1.bar(d["report_date"], d["daily_revenue"], color="#BFDBFE", width=0.82, zorder=2, label="Daily Revenue")
    ax1.plot(d["report_date"], d["rev_7d"], color=NAVY, linewidth=2.3, zorder=4, label="7-Day Moving Avg")

    # Highlight Cyber Monday, Dec 16, Jan 31
    ax1.bar(pd.Timestamp("2020-11-30"), 11990, color=TEAL, width=0.85, zorder=3)
    ax1.bar(pd.Timestamp("2020-12-16"), 11509, color=BLUE, width=0.85, zorder=3)

    ax1.annotate(
        "Transaction ID Outage\nNov 1-10: $28.8K rev\n(only 9 valid IDs!)",
        xy=(pd.Timestamp("2020-11-05"), 4800),
        xytext=(pd.Timestamp("2020-11-02"), 9800),
        fontsize=8.3, fontweight="bold", color="#991B1B",
        bbox=dict(boxstyle="round,pad=0.35", fc="#FEF2F2", ec=CORAL, lw=0.9),
        arrowprops=dict(arrowstyle="->", color=CORAL, lw=1.1),
        zorder=5,
    )
    ax1.annotate(
        "Cyber Monday\n$11,990",
        xy=(pd.Timestamp("2020-11-30"), 11990),
        xytext=(pd.Timestamp("2020-11-21"), 13000),
        fontsize=8.5, fontweight="bold", color=TEAL,
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.1),
        zorder=5,
    )
    ax1.annotate(
        "Shipping Cutoff\nDec 16: $11,509",
        xy=(pd.Timestamp("2020-12-16"), 11509),
        xytext=(pd.Timestamp("2020-12-22"), 12600),
        fontsize=8.5, fontweight="bold", color=BLUE,
        arrowprops=dict(arrowstyle="->", color=BLUE, lw=1.1),
        zorder=5,
    )
    ax1.annotate(
        "Jan -64.3% vs Dec;\nJan 31 drops to $0",
        xy=(pd.Timestamp("2021-01-31"), 200),
        xytext=(pd.Timestamp("2021-01-09"), 8200),
        fontsize=8.3, fontweight="bold", color=AMBER,
        bbox=dict(boxstyle="round,pad=0.32", fc="#FFFBEB", ec=AMBER, lw=0.9),
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=1.1),
        zorder=5,
    )

    ax1.set_title("92-Day Revenue Trend & GA4 Instrumentation Outages", fontsize=12, fontweight="bold", color=NAVY, pad=12, loc="left")
    ax1.set_ylim(0, 14800)
    ax1.yaxis.set_major_formatter(FuncFormatter(lambda x, _: f"${x/1000:.0f}K" if x > 0 else "$0"))
    ax1.xaxis.set_major_locator(mdates.DayLocator(bymonthday=[1, 15]))
    ax1.xaxis.set_major_formatter(mdates.DateFormatter("%b %d"))
    ax1.tick_params(axis="x", labelsize=8.5, colors="#334155")
    ax1.tick_params(axis="y", labelsize=8.5, colors="#334155")
    ax1.grid(axis="y", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper right", frameon=True, facecolor="white", edgecolor=GRID, fontsize=8.5)

    # Right panel: Raw GA4 Attribution Quality Audit (36.5% Impaired)
    rc = df_raw_ch.sort_values("total_revenue", ascending=True).copy()
    colors = []
    for st in rc["quality_status"]:
        if "Impaired" in st:
            colors.append(CORAL)
        elif "Pre-gclid" in st:
            colors.append(AMBER)
        else:
            colors.append(BLUE)

    bars = ax2.barh(rc["channel_group"], rc["total_revenue"], color=colors, height=0.62, zorder=3)
    for bar, rev, share in zip(bars, rc["total_revenue"], rc["revenue_share_pct"]):
        ax2.text(
            rev + 2200, bar.get_y() + bar.get_height() / 2,
            f"${rev/1000:.1f}K ({share:.1f}%)",
            va="center", ha="left", fontsize=8.5, fontweight="bold", color="#1E293B"
        )

    ax2.set_title("Raw GA4 Traffic Source Audit (Before Remediation)", fontsize=12, fontweight="bold", color=NAVY, pad=12, loc="left")
    ax2.set_xlim(0, 142000)
    ax2.xaxis.set_major_formatter(FuncFormatter(lambda x, _: f"${x/1000:.0f}K"))
    ax2.tick_params(axis="both", labelsize=8.8, colors="#334155")
    ax2.grid(axis="x", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    # Callout box inside right panel
    ax2.text(
        0.97, 0.10,
        "Red = 36.5% ($132.5K) Impaired\n(12.8% Self-Referral Bug +\n13.9% Data Deleted + 9.8% Other)\nAmber = Paid pre-gclid ($9.1K)",
        transform=ax2.transAxes, ha="right", va="bottom",
        fontsize=8.1, color="#7F1D1D",
        bbox=dict(boxstyle="round,pad=0.4", fc="#FEF2F2", ec="#FCA5A5", lw=0.9),
    )

    fig.suptitle(
        "GA4 BigQuery Data Quality Audit — $362,165 Total Revenue (Nov 2020 – Jan 2021)",
        fontsize=14, fontweight="bold", color=NAVY, y=0.99
    )
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(CHART_DIR / "01_tracking_audit_and_daily_trend.png", dpi=220, facecolor="white")
    plt.close(fig)


def chart_02_device_funnel(df_funnel):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.5, 5.4), gridspec_kw={"width_ratios": [1.15, 1.0]})
    fig.patch.set_facecolor("white")

    # Left panel: Overall Open Funnel Volume & Drop-off
    stages = ["View Item", "Add to Cart", "Begin Checkout", "Purchase"]
    totals = [
        df_funnel["view_item_sessions"].sum(),
        df_funnel["add_to_cart_sessions"].sum(),
        df_funnel["begin_checkout_sessions"].sum(),
        df_funnel["purchase_sessions"].sum(),
    ]
    step_conv = [100.0, 100 * totals[1] / totals[0], 100 * totals[2] / totals[1], 100 * totals[3] / totals[2]]
    bar_colors = [NAVY, BLUE, TEAL, "#059669"]

    y = np.arange(len(stages))[::-1]
    bars = ax1.barh(y, totals, color=bar_colors, height=0.55, zorder=3)
    ax1.set_yticks(y)
    ax1.set_yticklabels(stages, fontsize=10, fontweight="bold", color=NAVY)
    ax1.set_xlim(0, 118000)
    ax1.xaxis.set_major_formatter(FuncFormatter(lambda x, _: f"{x/1000:.0f}K"))
    ax1.grid(axis="x", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)

    for idx, (bar, val, pct) in enumerate(zip(bars, totals, step_conv)):
        if idx == 0:
            lbl = f"{val:,} sessions (100%)"
        else:
            drop = 100 - pct
            lbl = f"{val:,} ({pct:.1f}% step CVR | -{drop:.1f}% drop)"
        ax1.text(val + 1600, bar.get_y() + bar.get_height() / 2, lbl, va="center", ha="left", fontsize=8.8, fontweight="bold", color="#1E293B")

    ax1.set_title("Storewide Open Session Funnel (4,848 Purchase Sessions)", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")

    # Right panel: Step-by-Step Conversion Rate by Device (Mobile beats Desktop!)
    metrics = ["View -> Cart", "Cart -> Checkout", "Checkout -> Purchase", "End-to-End\n(View -> Purchase)"]
    x = np.arange(len(metrics))
    w = 0.25

    desk = df_funnel[df_funnel["device_category"] == "Desktop"].iloc[0]
    mob = df_funnel[df_funnel["device_category"] == "Mobile"].iloc[0]
    tab = df_funnel[df_funnel["device_category"] == "Tablet"].iloc[0]

    d_vals = [desk["view_to_cart_pct"], desk["cart_to_checkout_pct"], desk["checkout_to_purchase_pct"], desk["view_to_purchase_pct"]]
    m_vals = [mob["view_to_cart_pct"], mob["cart_to_checkout_pct"], mob["checkout_to_purchase_pct"], mob["view_to_purchase_pct"]]
    t_vals = [tab["view_to_cart_pct"], tab["cart_to_checkout_pct"], tab["checkout_to_purchase_pct"], tab["view_to_purchase_pct"]]

    b1 = ax2.bar(x - w, d_vals, width=w, color=NAVY, label="Desktop (44.8K views)", zorder=3)
    b2 = ax2.bar(x,     m_vals, width=w, color=TEAL, label="Mobile (30.5K views)", zorder=3)
    b3 = ax2.bar(x + w, t_vals, width=w, color="#94A3B8", label="Tablet (1.7K views)", zorder=3)

    for grp in [b1, b2, b3]:
        for bar in grp:
            h = bar.get_height()
            ax2.text(bar.get_x() + bar.get_width() / 2, h + 1.3, f"{h:.1f}%", ha="center", va="bottom", fontsize=7.6, fontweight="bold", color="#1E293B")

    ax2.set_xticks(x)
    ax2.set_xticklabels(metrics, fontsize=8.8, color="#1E293B")
    ax2.set_ylim(0, 88)
    ax2.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:.0f}%"))
    ax2.grid(axis="y", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.legend(loc="upper right", frameon=True, facecolor="white", edgecolor=GRID, fontsize=8.3)
    ax2.set_title("Conversion Rate by Device — Mobile Outperforms Desktop", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")

    fig.suptitle(
        "E-Commerce Conversion Funnel — 80% Product-to-Cart Drop-off & Mobile Conversion Lead",
        fontsize=13.5, fontweight="bold", color=NAVY, y=0.99
    )
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(CHART_DIR / "02_device_conversion_funnel.png", dpi=220, facecolor="white")
    plt.close(fig)


def chart_03_mta_and_roas_flip(df_mta):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(15.4, 5.9), gridspec_kw={"width_ratios": [1.35, 1.0]})
    fig.patch.set_facecolor("white")

    # Left panel: First-Touch vs Linear vs Last-Touch for top 4 channels
    top4 = df_mta[df_mta["touch_channel"].isin(["Organic Search", "Direct", "External Referral", "Paid Search"])].copy()
    order = ["Organic Search", "Direct", "External Referral", "Paid Search"]
    top4["touch_channel"] = pd.Categorical(top4["touch_channel"], categories=order, ordered=True)
    top4 = top4.sort_values("touch_channel")

    x = np.arange(len(top4))
    w = 0.26
    b_ft = ax1.bar(x - w, top4["first_touch_rev"], width=w, color=TEAL, label="First-Touch (Discovery)", zorder=3)
    b_ln = ax1.bar(x,     top4["linear_rev"],      width=w, color=BLUE, label="Linear (Multi-Touch)", zorder=3)
    b_lt = ax1.bar(x + w, top4["last_touch_rev"],  width=w, color=NAVY, label="Last-Touch (Closer)", zorder=3)

    for grp in [b_ft, b_ln, b_lt]:
        for bar in grp:
            h = bar.get_height()
            ax1.text(bar.get_x() + bar.get_width() / 2, h + 3000, f"${h/1000:.1f}K", ha="center", va="bottom", fontsize=7.5, fontweight="bold", color="#1E293B")

    deltas = ["+$35.2K (+28.8%)\nUndervalued", "-$39.5K (-27.3%)\nOvercredited", "-$3.8K (-5.4%)\nCloser Channel", "+$8.3K (+35.3%)\nUndervalued"]
    badge_colors = [TEAL, CORAL, SLATE, TEAL]
    tops = [173000, 161000, 88000, 48000]
    for xi, txt, col, ytop in zip(x, deltas, badge_colors, tops):
        ax1.text(xi, ytop, txt, ha="center", va="bottom", fontsize=8.0, fontweight="bold", color=col,
                 bbox=dict(boxstyle="round,pad=0.25", fc="white", ec=col, lw=0.85))

    ax1.set_xticks(x)
    ax1.set_xticklabels(order, fontsize=9.5, fontweight="bold", color=NAVY)
    ax1.set_ylim(0, 202000)
    ax1.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"${v/1000:.0f}K"))
    ax1.grid(axis="y", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper right", frameon=True, facecolor="white", edgecolor=GRID, fontsize=8.6)
    ax1.set_title("First-Touch vs. Linear vs. Last-Touch Revenue ($362.2K Total)", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")

    # Right panel: The Paid Search ROAS Decision Flip ($14K modeled spend, 2.0x breakeven)
    stages = ["Raw GA4\n(Pre-gclid)", "gclid Fixed\nLast-Touch", "gclid Fixed\nLinear MTA", "gclid Fixed\nFirst-Touch"]
    roas_vals = [0.65, 1.69, 1.85, 2.29]
    rev_lbls = ["$9.1K rev", "$23.7K rev", "$25.9K rev", "$32.0K rev"]
    r_colors = [CORAL, AMBER, BLUE, TEAL]

    xr = np.arange(len(stages))
    rbars = ax2.bar(xr, roas_vals, width=0.52, color=r_colors, zorder=3)
    ax2.axhline(2.0, color=CORAL, linestyle="--", linewidth=1.6, zorder=4)
    ax2.text(
        -0.36, 2.13,
        "2.00x Breakeven ROAS (50% Gross Margin)",
        fontsize=8.3, fontweight="bold", color=CORAL, ha="left", va="bottom",
        bbox=dict(boxstyle="round,pad=0.22", fc="#FEF2F2", ec="#FCA5A5", lw=0.8),
        zorder=6,
    )

    for idx, (bar, rval, rtxt) in enumerate(zip(rbars, roas_vals, rev_lbls)):
        if idx == 2:
            # Place Linear MTA label cleanly inside top of bar so it never touches the 2.0x dashed line
            ax2.text(
                bar.get_x() + bar.get_width() / 2, rval - 0.14,
                f"{rval:.2f}x\n({rtxt})", ha="center", va="top",
                fontsize=7.6, fontweight="bold", color="white", zorder=5
            )
        else:
            ax2.text(
                bar.get_x() + bar.get_width() / 2, rval + 0.06,
                f"{rval:.2f}x\n({rtxt})", ha="center", va="bottom",
                fontsize=8.5, fontweight="bold", color="#1E293B", zorder=5
            )

    ax2.set_xticks(xr)
    ax2.set_xticklabels(stages, fontsize=8.8, fontweight="bold", color=NAVY)
    ax2.set_ylim(0, 2.95)
    ax2.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:.1f}x"))
    ax2.grid(axis="y", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.set_title("Paid Search ROAS Flip ($14K Modeled Spend)", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")

    fig.suptitle(
        "Multi-Touch Attribution Impact — Fixing gclid & First-Touch Saves Paid Search from Wrongful Cuts",
        fontsize=13.5, fontweight="bold", color=NAVY, y=0.99
    )
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(CHART_DIR / "03_mta_attribution_and_roas_flip.png", dpi=220, facecolor="white")
    plt.close(fig)


def chart_04_ltv_cac_retention(df_ltv):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(15.2, 5.7), gridspec_kw={"width_ratios": [1.15, 1.0]})
    fig.patch.set_facecolor("white")

    # Left panel: 90-Day Buyer LTV vs True Customer CAC (Core channels)
    active = df_ltv[df_ltv["acquisition_channel"].isin(["Direct", "External Referral", "Paid Search", "Organic Search"])].copy()
    order = ["Direct", "External Referral", "Paid Search", "Organic Search"]
    active["acquisition_channel"] = pd.Categorical(active["acquisition_channel"], categories=order, ordered=True)
    active = active.sort_values("acquisition_channel")

    x = np.arange(len(active))
    w = 0.27
    b_ltv = ax1.bar(x - w, active["avg_ltv_90d"],   width=w, color=BLUE, label="Avg 90-Day Buyer LTV", zorder=3)
    b_gm  = ax1.bar(x,     active["gm_50_ltv_90d"], width=w, color=TEAL, label="50% Gross-Margin LTV", zorder=3)
    b_cac = ax1.bar(x + w, active["true_cac"],      width=w, color=AMBER, label="True Customer CAC", zorder=3)

    for grp in [b_ltv, b_gm, b_cac]:
        for bar in grp:
            h = bar.get_height()
            lbl = "$0" if h == 0 else f"${h:.2f}"
            ax1.text(bar.get_x() + bar.get_width() / 2, h + 2.0, lbl, ha="center", va="bottom", fontsize=7.9, fontweight="bold", color="#1E293B")

    ax1.set_xticks(x)
    ax1.set_xticklabels(order, fontsize=9.3, fontweight="bold", color=NAVY)
    ax1.set_ylim(0, 142)
    ax1.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"${v:.0f}"))
    ax1.grid(axis="y", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper right", frameon=True, facecolor="white", edgecolor=GRID, fontsize=8.4)
    ax1.set_title("90-Day Buyer LTV vs. True Customer CAC (Core Channels)", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")

    ax1.text(
        0.02, 0.97,
        "Excluded from scale (Waste — 0.05x return):\n• Social/YouTube: $25 LTV vs $500 CAC  |  Affiliate: $23 LTV vs $500 CAC\n→ Pause / audit UTMs and reallocate $2,000 immediately",
        transform=ax1.transAxes, ha="left", va="top",
        fontsize=7.9, color="#7F1D1D",
        bbox=dict(boxstyle="round,pad=0.35", fc="#FEF2F2", ec="#FCA5A5", lw=0.9),
    )

    # Right panel: Repeat-Buyer Rate by Acquisition Channel
    rep = df_ltv.sort_values("repeat_rate_pct", ascending=True).copy()
    r_cols = [CORAL if v == 0 else (TEAL if v >= 9.0 else BLUE) for v in rep["repeat_rate_pct"]]
    bars = ax2.barh(rep["acquisition_channel"], rep["repeat_rate_pct"], color=r_cols, height=0.58, zorder=3)
    ax2.axvline(7.9, color=NAVY, linestyle="--", linewidth=1.3, zorder=2)
    ax2.text(
        8.12, 0.22, "Store Avg:\n7.9% (322 / 4,066)",
        fontsize=8.3, fontweight="bold", color=NAVY, va="bottom",
        bbox=dict(boxstyle="round,pad=0.22", fc="white", ec=GRID, lw=0.7),
        zorder=5,
    )

    for bar, pct, rb, ub in zip(bars, rep["repeat_rate_pct"], rep["repeat_buyers"], rep["unique_buyers"]):
        ax2.text(
            pct + 0.25, bar.get_y() + bar.get_height() / 2,
            f"{pct:.1f}% ({rb:,}/{ub:,})",
            va="center", ha="left", fontsize=8.5, fontweight="bold", color="#1E293B",
            bbox=dict(boxstyle="square,pad=0.12", fc="white", ec="none", alpha=0.88),
            zorder=5,
        )

    ax2.set_xlim(0, 14.0)
    ax2.xaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:.0f}%"))
    ax2.tick_params(axis="both", labelsize=9.0, colors="#334155")
    ax2.grid(axis="x", color=GRID, linestyle="--", linewidth=0.7, zorder=0)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.set_title("90-Day Repeat-Buyer Rate by Acquisition Channel", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")

    fig.suptitle(
        "Customer Unit Economics — Paid Search Matches Organic LTV ($88.40) While External Referral Leads Retention",
        fontsize=13.2, fontweight="bold", color=NAVY, y=0.99
    )
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(CHART_DIR / "04_ltv_cac_and_retention.png", dpi=220, facecolor="white")
    plt.close(fig)


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CHART_DIR.mkdir(parents=True, exist_ok=True)
    LOOKER_DIR.mkdir(parents=True, exist_ok=True)

    dfs = build_verified_dataframes()
    df_qa, df_funnel, df_raw_ch, df_sess_ch, df_mta, df_ltv, df_daily = dfs

    save_csvs(df_qa, df_funnel, df_raw_ch, df_sess_ch, df_mta, df_ltv)
    wb_path = build_looker_workbook(*dfs)

    chart_01_tracking_audit_and_trend(df_daily, df_raw_ch)
    chart_02_device_funnel(df_funnel)
    chart_03_mta_and_roas_flip(df_mta)
    chart_04_ltv_cac_retention(df_ltv)

    print("SUCCESS: All verified CSVs, Looker Studio workbook, and 4 PNG charts generated.")
    print("Workbook:", wb_path)


if __name__ == "__main__":
    main()
