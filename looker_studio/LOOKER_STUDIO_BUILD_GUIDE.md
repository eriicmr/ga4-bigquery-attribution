# Looker Studio Dashboard Build Guide (15-Minute Zero-Expiry Setup)

## Why Google Sheets Instead of a Direct BigQuery Sandbox Table?
Google BigQuery Sandbox **automatically deletes tables after 60 days**. Connecting a public portfolio dashboard directly to Sandbox tables breaks the link for recruiters two months later, and connecting via raw custom SQL triggers slow multi-table scans on every page view.

**Production-safe portfolio architecture:**
1. Every number is computed and verified directly in BigQuery Sandbox (`sql/01`–`06`), reconciling to **$362,165.00** to the cent.
2. The verified query outputs are packaged into `GA4_BigQuery_Looker_Studio_Data.xlsx` (8 clean, header-only tabs — zero merged cells or total rows).
3. Converting that single workbook into a **Google Sheet** powers a permanent, instant-loading, free **Looker Studio** dashboard on any personal Gmail account.

---

## Step 1 — Upload Data to Google Sheets (2 Minutes)
1. Upload `looker_studio/GA4_BigQuery_Looker_Studio_Data.xlsx` to your Google Drive.
2. Open it in Google Drive → click **File → Save as Google Sheets** (this creates a native Google Sheet so Looker Studio reads all 8 tabs cleanly).
3. Verify the 8 sheet tabs exist:
   - `Daily_Trend`
   - `MTA_ROAS_Model`
   - `MTA_Long_Chart`
   - `Buyer_LTV_CAC`
   - `Raw_Tracking_Audit`
   - `Session_Channels_Fixed`
   - `Device_Funnel`
   - `Purchase_QA_Audit`

---

## Step 2 — Create Dashboard & Theme Setup (2 Minutes)
1. Go to **[lookerstudio.google.com](https://lookerstudio.google.com/)** → **Create → Report**.
2. Connect **Google Sheets** → select your saved Sheet → choose **`Daily_Trend`** first (check *"Use first row as headers"*).
3. Add the remaining tabs via **Resource → Manage added data sources → Add a data source**:
   - `MTA_ROAS_Model`, `MTA_Long_Chart`, `Buyer_LTV_CAC`, `Raw_Tracking_Audit`, `Device_Funnel`, `Purchase_QA_Audit`.
4. **Canvas & Palette (Page → Current Page Settings → Style):**
   - Canvas size: **16:9 (`1280 × 720` px)** (or `1280 × 840` px for extra breathing room).
   - Palette matching repo charts:
     - Primary Navy: `#0F2942`
     - Royal Blue: `#1D63B8`
     - Teal (Positive / First-Touch): `#0D9488`
     - Amber (Caution / CAC): `#D97706`
     - Coral Red (Bug / Waste): `#DC2626`
     - Background: `#F8FAFC` with crisp white `#FFFFFF` card backgrounds (`1px solid #E2E8F0`, `6px` border radius).

---

## Step 3 — Page 1: Executive Overview, Tracking QA & Funnel (6 Minutes)

### Header Bar (`y = 0..64`, `#0F2942` full-width banner)
- Title: **GA4 BigQuery Marketing Analytics — Tracking QA & Funnel**
- Subtitle: *Google Merchandise Store (Nov 2020 – Jan 2021) | Verified BigQuery SQL Outputs ($362,165 Total Revenue)*
- Top-right control: **Date Range Control** (default `Nov 1, 2020 – Jan 31, 2021`, linked to `Daily_Trend`).

### Row 1 — 5 KPI Scorecards
| Card | Data Source | Metric | Format | Subtitle / Note |
|---|---|---|---|---|
| 1. Total Revenue | `Daily_Trend` | `SUM(daily_revenue)` | Currency `$362,165` | 100% reconciled |
| 2. Unique Buyers | `Buyer_LTV_CAC` | `SUM(unique_buyers)` | Number `4,066` | 7.9% repeat rate |
| 3. Valid Transactions | `Purchase_QA_Audit` | `unique_valid_transactions` | Number `4,451` | vs. 5,692 raw fires |
| 4. Raw Event Overcount | `Purchase_QA_Audit` | `raw_overcount_pct` | `21.8%` (Coral `#DC2626`) | Duplicate / null fires |
| 5. True AOV | `Purchase_QA_Audit` | `true_aov` | Currency `$81.37` | vs. $63.63 naive |

### Row 2 — Left (60% width): Time Series Chart
- **Source:** `Daily_Trend`
- **Dimension:** `report_date`
- **Metrics:** `daily_revenue` (Bar, `#1D63B8`, left Y-axis) + `sessions` (Line, `#0F2942`, right Y-axis)
- **Title:** *92-Day Revenue & Sessions (Note: Nov 1–10 Transaction ID Outage & Jan 31 $0 Drop)*

### Row 2 — Right (40% width): Horizontal Bar Chart (Tracking Quality Audit)
- **Source:** `Raw_Tracking_Audit`
- **Dimension:** `channel_group`
- **Breakdown / Color:** `quality_status` (set `Impaired / Tracking Loss` = `#DC2626`, `Under-counted (Pre-gclid)` = `#D97706`, `Clean Attribution` = `#1D63B8`)
- **Metric:** `total_revenue` (sorted Descending)
- **Title:** *Raw GA4 Attribution Audit — 36.5% ($132.5K) Impaired*

### Row 3 — Full Width: Device Funnel Comparison Table
- **Source:** `Device_Funnel`
- **Dimension:** `device_category`
- **Metrics:** `view_item_sessions`, `add_to_cart_sessions`, `begin_checkout_sessions`, `purchase_sessions`, `view_to_cart_pct`, `cart_to_checkout_pct`, `checkout_to_purchase_pct`, `view_to_purchase_pct`
- Add **Heatmap** formatting to `view_to_purchase_pct` so **Mobile (`6.5%`)** visibly stands out over **Desktop (`6.1%`)**.

---

## Step 4 — Page 2: Multi-Touch Attribution, ROAS Flip & Buyer LTV:CAC (5 Minutes)

### Header Bar (`#0F2942`)
- Title: **Multi-Touch Attribution, ROAS & 90-Day Buyer LTV:CAC**
- Subtitle: *gclid Auto-Tagging & Self-Referral Remediated | Modeled 92-Day Media Spend ($27K Total, 50% GM = 2.0x Breakeven)*

### Row 1 — 4 Executive Insight Scorecards
| Card | Source | Metric / Formula | Value |
|---|---|---|---|
| 1. Paid Search Lift (FT vs. Raw) | Text / Scorecard | `$9.1K -> $32.0K` | **3.5× Recovery** (`#0D9488`) |
| 2. Paid Search First-Touch ROAS | `MTA_ROAS_Model` (filtered `Paid Search`) | `first_touch_roas` | **2.29×** (vs. 1.69× LT) |
| 3. Blended 90-Day Buyer LTV | `Buyer_LTV_CAC` | `SUM(total_revenue)/SUM(unique_buyers)` | **$89.07** |
| 4. Immediate Reallocation | `Buyer_LTV_CAC` (Social + Affiliate) | `SUM(modeled_spend)` | **$2,000** (`0.05×` ROAS) |

### Row 2 — Left (58% width): Grouped Column Chart (Attribution Comparison)
- **Source:** `MTA_Long_Chart`
- **Dimension:** `touch_channel`
- **Breakdown Dimension:** `attribution_model` (Color: `First-Touch` `#0D9488`, `Linear Multi-Touch` `#1D63B8`, `Last-Touch` `#0F2942`)
- **Metric:** `attributed_revenue` (sorted Descending)
- **Title:** *First-Touch vs. Linear vs. Last-Touch Revenue ($362.2K Reconciled)*

### Row 2 — Right (42% width): Combo / Bar Chart (Repeat-Buyer Rate)
- **Source:** `Buyer_LTV_CAC`
- **Dimension:** `acquisition_channel`
- **Metric:** `repeat_rate_pct` (sorted Descending)
- **Reference Line:** Constant value `7.9`, Label: `Store Avg: 7.9%`, Style: Dashed `#0F2942`
- **Title:** *90-Day Repeat-Buyer Rate — External Referral Leads (9.7%)*

### Row 3 — Full Width: Executive Decision Table (Channel Unit Economics)
- **Source:** `Buyer_LTV_CAC` (or `MTA_ROAS_Model`)
- **Columns:** `acquisition_channel`, `unique_buyers`, `repeat_rate_pct`, `avg_ltv_90d`, `gm_50_ltv_90d`, `modeled_spend`, `true_cac`, `ltv_cac_ratio`, `action_tag`
- Add **Conditional Formatting** on `ltv_cac_ratio`:
  - `< 1.0` → soft red background (`#FEE2E2`) to flag Social & Affiliate (`0.05×`)
  - `>= 2.0` → soft green background (`#CCFBF1`) to flag profitable channels (`Paid Search 2.29×`, `External Referral 13.51×`, `Organic 26.22×`).

---

## Step 5 — Publish & Embed Link
1. Click **Share** (top-right) → **Manage access** → change to **Unlisted (Anyone with the link can View)** → **Save**.
2. Copy the public URL (`https://lookerstudio.google.com/reporting/...`).
3. Paste it into the top banner of `README.md`, your GitHub repo **About → Website**, and your LinkedIn **Featured** section!
