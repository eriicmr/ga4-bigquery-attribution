# Looker Studio build guide

## Hosting note: Google Sheets vs. BigQuery Sandbox

BigQuery Sandbox deletes user tables after 60 days, so direct Sandbox connections don't stay live long term. Querying raw multi-day `events_*` tables directly from Looker Studio also runs full scans on every filter change.

To avoid both issues, the 7 verified BigQuery outputs (reconciled to $362,165.00) are packaged into `GA4_BigQuery_Looker_Studio_Data.xlsx` with 8 clean tabs (header row only, no merged cells or total rows). Saving that workbook as a Google Sheet keeps Looker Studio fast and free on a personal Google account.

---

## Step 1. Upload data to Google Sheets

Upload `looker_studio/GA4_BigQuery_Looker_Studio_Data.xlsx` to Google Drive, open it, and choose `File > Save as Google Sheets`. That creates a native Google Sheet so Looker Studio reads all 8 tabs cleanly: `Daily_Trend`, `MTA_ROAS_Model`, `MTA_Long_Chart`, `Buyer_LTV_CAC`, `Raw_Tracking_Audit`, `Session_Channels_Fixed`, `Device_Funnel`, and `Purchase_QA_Audit`.

---

## Step 2. Create the report and theme

Open [lookerstudio.google.com](https://lookerstudio.google.com/), click Create > Report, and connect Google Sheets. Pick `Daily_Trend` first (keep "Use first row as headers" checked). Then go to `Resource > Manage added data sources > Add a data source` to attach `MTA_ROAS_Model`, `MTA_Long_Chart`, `Buyer_LTV_CAC`, `Raw_Tracking_Audit`, `Device_Funnel`, and `Purchase_QA_Audit`.

Set the canvas size to 16:9 (1280 x 720 px, or 1280 x 840 px if you want extra padding). Use the same palette as the repo charts: Navy `#0F2942`, Royal Blue `#1D63B8`, Teal `#0D9488`, Amber `#D97706`, Coral `#DC2626`, and a `#F8FAFC` background with white `#FFFFFF` cards (`1px solid #E2E8F0`).

---

## Step 3. Page 1 (tracking QA and funnel)

Add a full-width `#0F2942` header bar (`y = 0..64`) with a Date Range Control in the top right linked to `Daily_Trend` (default Nov 1, 2020 to Jan 31, 2021).

### Row 1: 5 KPI scorecards

| Card | Data source | Metric | Format | Note |
|---|---|---|---|---|
| Total revenue | `Daily_Trend` | `SUM(daily_revenue)` | `$362,165` | Reconciled across all 7 queries |
| Unique buyers | `Buyer_LTV_CAC` | `SUM(unique_buyers)` | `4,066` | 7.9% repeat rate |
| Valid transactions | `Purchase_QA_Audit` | `unique_valid_transactions` | `4,451` | vs. 5,692 raw fires |
| Raw event overcount | `Purchase_QA_Audit` | `raw_overcount_pct` | `21.8%` | Duplicate and null fires |
| True AOV | `Purchase_QA_Audit` | `true_aov` | `$81.37` | vs. $63.63 naive |

### Row 2: daily trend and tracking audit

Place a Time Series chart on the left (60% width) using `Daily_Trend`, with `report_date` as the dimension, `daily_revenue` as a blue bar on the left axis, and `sessions` as a navy line on the right axis.

Place a Horizontal Bar chart on the right (40% width) using `Raw_Tracking_Audit`, with `channel_group` as the dimension, `quality_status` as the breakdown color (Impaired = `#DC2626`, Pre-gclid = `#D97706`, Clean = `#1D63B8`), and `total_revenue` sorted descending.

### Row 3: device funnel table

Add a full-width table from `Device_Funnel` showing `device_category`, `view_item_sessions`, `add_to_cart_sessions`, `begin_checkout_sessions`, `purchase_sessions`, `view_to_cart_pct`, `cart_to_checkout_pct`, `checkout_to_purchase_pct`, and `view_to_purchase_pct`. Turn on heatmap shading for `view_to_purchase_pct` so Mobile (6.5%) stands out from Desktop (6.1%).

---

## Step 4. Page 2 (multi-touch attribution and LTV:CAC)

### Row 1: 4 summary cards

| Card | Data source | Metric | Value |
|---|---|---|---|
| Paid Search lift (FT vs. raw) | Text card | `$9.1K to $32.0K` | 3.5x recovery |
| Paid Search first-touch ROAS | `MTA_ROAS_Model` (filtered `Paid Search`) | `first_touch_roas` | 2.29x (vs. 1.69x LT) |
| Blended 90-day buyer LTV | `Buyer_LTV_CAC` | `SUM(total_revenue)/SUM(unique_buyers)` | $89.07 |
| Immediate reallocation | `Buyer_LTV_CAC` (Social + Affiliate) | `SUM(modeled_spend)` | $2,000 (0.05x ROAS) |

### Row 2: attribution comparison and repeat rate

On the left (58% width), add a Grouped Column chart from `MTA_Long_Chart` with `touch_channel` as the dimension, `attribution_model` as the breakdown (First-Touch `#0D9488`, Linear `#1D63B8`, Last-Touch `#0F2942`), and `attributed_revenue` sorted descending.

On the right (42% width), add a Horizontal Bar chart from `Buyer_LTV_CAC` with `acquisition_channel` as the dimension and `repeat_rate_pct` sorted descending. Add a dashed constant reference line at `7.9` labeled `Store Avg: 7.9%`.

### Row 3: channel unit economics table

Add a full-width table from `Buyer_LTV_CAC` displaying `acquisition_channel`, `unique_buyers`, `repeat_rate_pct`, `avg_ltv_90d`, `gm_50_ltv_90d`, `modeled_spend`, `true_cac`, `ltv_cac_ratio`, and `action_tag`. Add conditional formatting on `ltv_cac_ratio`: soft red (`#FEE2E2`) below `1.0`, soft teal (`#CCFBF1`) at or above `2.0`.

---

## Step 5. Share the report

Click Share > Manage access, switch access to Unlisted (anyone with the link can view), and save. You can then drop the link at the top of `README.md` if you choose to host both versions.
