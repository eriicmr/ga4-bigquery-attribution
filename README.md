# GA4 + BigQuery Marketing Analytics: Tracking Audit, Multi-Touch Attribution & LTV:CAC

**BigQuery SQL • GA4 Event-Level Modeling • `gclid` & Self-Referral Remediation • Multi-Touch Attribution • 90-Day LTV:CAC • Interactive BI**

> **Live Interactive BI Dashboard:** **[Launch Dashboard → https://eriicmr.github.io/ga4-bigquery-attribution/](https://eriicmr.github.io/ga4-bigquery-attribution/)** *(Zero login wall — includes interactive Period/Model/Device slicers, live Paid Search ROAS Decision Flip, and Gross-Margin / $2K Budget Reallocation Simulator)*
> **Dataset:** Google Analytics 4 Public E-Commerce Export (`bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`, 92 days: `2020-11-01` – `2021-01-31`, **360,129 stitched sessions**, **4,066 unique buyers**, **$362,165.00** total revenue — 100% reconciled across all 7 SQL scripts).

---

## Executive Summary — Why Raw GA4 Reports Mislead Budget Decisions

Before making a single spend decision on GA4 data, an analyst must verify **instrumentation integrity**. Auditing the raw BigQuery event stream uncovered **four high-impact tracking defects** that severely distorted channel ROAS and executive KPIs:

| Audit Finding | Quantified Impact | Commercial Risk If Ignored |
|---|---|---|
| **1. Purchase Event Overcounting** | **5,692** raw `purchase` fires vs. **4,451** unique valid `transaction_id`s (**+21.8% overcount**) | Understates AOV (**$63.63** naive vs. **$81.37** true) and inflates conversion volume. |
| **2. Instrumentation Outages** | **Nov 1–10:** **$28,788** revenue logged across only **9** valid IDs; **Jan 31:** drops to **$0** | Corrupts daily conversion rate reporting and WoW/MoM trend alerting. |
| **3. Attribution Leakage & Self-Referrals** | **36.5% ($132,452)** of raw `traffic_source` revenue impaired — including **12.8% ($46,521)** hijacked by self-referral `shop.googlemerchandisestore.com` | Steals credit from real acquisition channels at a distorted `1.93%` CVR. |
| **4. Missing `gclid` + Last-Touch Bias** | Paid Search jumps **3.5×**: **$9,056** (raw `cpc`) → **$23,650** (`gclid` Last-Touch) → **$31,999** (**First-Touch, +35.3% over Last-Touch**) | Under **$14,000** modeled spend (`2.0×` breakeven), Last-Touch (`1.69×`) falsely kills a profitable (`2.29×`) acquisition engine. |

**Bottom-Line Budget Recommendation:**
1. **Fix GA4/GTM instrumentation first:** Add both `shop.googlemerchandisestore.com` and `googlemerchandisestore.com` to GA4 *Unwanted Referrals*, deduplicate `/ordercompleted.html` fires by `transaction_id`, and enforce automated daily revenue/ID anomaly checks.
2. **Protect Paid Search from wrongful Last-Touch cuts:** Paid Search delivers **$88.40** 90-day buyer LTV (*higher* than Organic Search's **$87.06**) and **2.29×** First-Touch ROAS (`$38.67` true CAC vs. `$44.20` 50% gross-margin LTV). Shift bidding optimization toward upper-funnel assisted value rather than same-session ROAS.
3. **Reallocate $2,000 immediately from Social & Affiliate:** Social/YouTube (`$1,500` → 3 buyers, `$75` rev, `0.05×`) and Affiliate (`$500` → 1 buyer, `$23` rev, `0.05×`) produce `0%` repeat purchases — pause or audit broken UTMs and reallocate toward **External Referral** (`9.7%` repeat rate, `13.5×`–`14.3×` ROAS) and high-intent Search.
4. **Target Product-Page CRO (`-80.3%` drop-off) & Desktop parity:** `view_item → add_to_cart` is the largest funnel leak across all devices, while **Mobile (`6.5%`) outperforms Desktop (`6.1%`)** at every single checkout step despite Desktop driving 47% more product views.

---

## 1. Data Quality Audit & 92-Day Revenue Trend

![GA4 Tracking Audit and 92-Day Revenue Trend](outputs/charts/01_tracking_audit_and_daily_trend.png)

- **Daily Revenue Reconciliation (`sql/06_daily_performance_trend.sql`):** All 92 days sum to **$362,165.00** (`Nov 2020`: `$144,260`, `Dec 2020`: `$160,555`, `Jan 2021`: `$57,350`).
- **Seasonal Dynamics:** Peak revenue hit on **Cyber Monday (`2020-11-30`: `$11,990`)** and the **Pre-Christmas Shipping Cutoff (`2020-12-16`: `$11,509`)**. In January 2021, sessions fell only `-11.3%` vs. December (`118.6K` vs. `133.7K`), yet revenue collapsed **`-64.3%`** (`$57.4K` vs. `$160.6K`) due to post-holiday conversion decay.
- **Hidden Instrumentation Bugs Caught in SQL:**
  - `2020-11-01` to `2020-11-10` generated **$28,788** in revenue with only **9 valid `transaction_id`s** before a Nov 11 tagging fix normalized ID logging.
  - Raw top-level `traffic_source` misattributed **12.8% ($46,521)** to self-referrals (`shop.googlemerchandisestore.com`), **13.9% ($50,461)** to `(data deleted)`, and **9.8% ($35,470)** to `<Other>`.

---

## 2. E-Commerce Device Conversion Funnel

![Device Conversion Funnel](outputs/charts/02_device_conversion_funnel.png)

*SQL Script: [`sql/02_device_conversion_funnel.sql`](sql/02_device_conversion_funnel.sql) — Open session-level funnel (`4,848` total purchase sessions, reconciling 100% to `sql/01_purchase_data_quality_audit.sql`).*

| Device | View Item | Add to Cart | Begin Checkout | Purchase | View → Cart | Cart → Checkout | Checkout → Purchase | End-to-End CVR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Desktop** | 44,819 | 8,790 | 6,392 | 2,749 | 19.6% | 72.7% | 43.0% | 6.1% |
| **Mobile** | 30,501 | 6,077 | 4,474 | 1,995 | **19.9%** | **73.6%** | **44.6%** | **6.5%** |
| **Tablet** | 1,700 | 321 | 240 | 104 | 18.9% | 74.8% | 43.3% | 6.1% |

- **Primary Leak (`-80.3%`):** 4 out of 5 product-viewing sessions leave without adding an item to cart; a secondary **`-56.3%`** drop occurs between checkout start and purchase completion.
- **Counter-Intuitive Device Pattern:** Contrary to common desktop-first assumptions, **Mobile converts higher than Desktop at every funnel step (`6.5%` vs. `6.1%`)**. Auditing Desktop PDP pricing clarity, shipping visibility, and checkout UX unlocks high-volume upside across Desktop's `44.8K` views.

---

## 3. Session Remediation (`gclid`) & Multi-Touch Attribution

![Multi-Touch Attribution and Paid Search ROAS Flip](outputs/charts/03_mta_attribution_and_roas_flip.png)

*SQL Scripts: [`sql/03b_session_level_channel_remediation.sql`](sql/03b_session_level_channel_remediation.sql) and [`sql/04_multi_touch_attribution_roas.sql`](sql/04_multi_touch_attribution_roas.sql).*

By parsing `event_params` at the session level, checking Google Ads auto-tagging (`EXISTS(SELECT 1 FROM UNNEST(event_params) WHERE key = 'gclid')`), stripping both self-referral domains (`shop.googlemerchandisestore.com`, `googlemerchandisestore.com`), and joining every converting session to its prior touchpoints (`t.session_start_ts <= c.session_start_ts`), **all three attribution models reconcile identically to `$362,165.00`** with zero join fan-out:

| Channel | Modeled 92d Spend* | First-Touch Rev | Linear Rev | Last-Touch Rev | FT vs. LT Delta | FT ROAS | LT ROAS | FT CPA |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Organic Search** | $6,000 | **$157,321** | $131,382 | $122,166 | **+$35,155 (+28.8%)** | 26.22× | 20.36× | $3.05 |
| **Direct** | $0 | $105,207 | $137,279 | **$144,717** | **-$39,510 (-27.3%)** | — | — | $0.00 |
| **External Referral** | $5,000 | $67,540 | $67,504 | $71,387 | -$3,847 (-5.4%) | 13.51× | 14.28× | $5.90 |
| **Paid Search** | $14,000 | **$31,999** | $25,864 | $23,650 | **+$8,349 (+35.3%)** | **2.29×** | **1.69×** | $35.81 |
| **Social / YouTube** | $1,500 | $75 | $77 | $78 | -$3 (-3.8%) | 0.05× | 0.05× | $500.00 |
| **Affiliate / Partner** | $500 | $23 | $59 | $167 | -$144 (-86.2%) | 0.05× | 0.33× | $500.00 |
| **Total Reconciled** | **$27,000** | **$362,165** | **$362,165** | **$362,165** | **$0** | **13.41× MER** | **13.41× MER** | — |

*\*Transparent Assumption: Public GA4 BigQuery exports exclude ad-platform cost tables. Modeled 92-day channel budgets (`$14,000` Paid Search ≈ `$0.21` blended CPC across `67,509` clicks, `$6,000` SEO retainer, `$5,000` partner/referral program, `$1,500` Social, `$500` Affiliate) are explicitly isolated in the `modeled_spend` CTE to demonstrate ROAS/CPA sensitivity across attribution models assuming a 50% merch gross margin (`2.0×` breakeven ROAS).*

---

## 4. 90-Day Buyer LTV, Retention & True Customer CAC

![90-Day Buyer LTV, True Customer CAC, and Repeat-Buyer Rate](outputs/charts/04_ltv_cac_and_retention.png)

*SQL Script: [`sql/05_buyer_ltv_cac_retention.sql`](sql/05_buyer_ltv_cac_retention.sql) — Uses `FIRST_VALUE() OVER (PARTITION BY user_pseudo_id ORDER BY ...)` and `HAVING SUM(session_revenue) > 0` to distinguish per-order **CPA** (`$35.81`) from **True Customer CAC** (`$38.67`).*

| Acquisition Channel | Unique Buyers | Repeat Buyers | Repeat Rate | Avg 90d LTV | 50% GM LTV | True CAC | 90d LTV:CAC | Strategic Action |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Organic Search** | 1,807 | 130 | 7.2% | $87.06 | $43.53 | $3.32 | 26.22× | Scale SEO & content |
| **Direct** | 1,131 | 93 | 8.2% | **$93.02** | $46.51 | $0.00 | — | Retain & isolate brand demand |
| **External Referral** | 762 | 74 | **9.7%** | $88.64 | $44.32 | $6.56 | 13.51× | Expand partner placements |
| **Paid Search** | 362 | 25 | 6.9% | **$88.40** | **$44.20** | $38.67 | **2.29×** | Keep & optimize assisted terms |
| **Social / YouTube** | 3 | 0 | 0.0% | $25.00 | $12.50 | $500.00 | 0.05× | Pause / audit UTMs ($1.5K) |
| **Affiliate / Partner** | 1 | 0 | 0.0% | $23.00 | $11.50 | $500.00 | 0.05× | Pause / audit UTMs ($0.5K) |
| **Store Total / Avg** | **4,066** | **322** | **7.9%** | **$89.07** | **$44.54** | — | — | **$2,000 immediate reallocation** |

---

## SQL Pipeline Architecture & Reproducibility

Every `.sql` file in [`sql/`](sql/) runs directly in **Google BigQuery Sandbox** (free, no billing card required) against `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`:

| Script | Business Question | Key BigQuery SQL Techniques | Verified Output |
|---|---|---|---|
| [`01_purchase_data_quality_audit.sql`](sql/01_purchase_data_quality_audit.sql) | How inflated are raw GA4 purchase counts? | Scalar `UNNEST`, composite `session_id`, `COUNTIF`, `SAFE_DIVIDE` | [`01_purchase_data_quality_audit.csv`](data/01_purchase_data_quality_audit.csv) |
| [`02_device_conversion_funnel.sql`](sql/02_device_conversion_funnel.sql) | Where do shoppers abandon by device? | Multi-CTE conditional `COUNT(DISTINCT CASE WHEN ...)`, step conversion rates | [`02_device_conversion_funnel.csv`](data/02_device_conversion_funnel.csv) |
| [`03_raw_channel_tracking_audit.sql`](sql/03_raw_channel_tracking_audit.sql) | How much raw attribution is broken? | Priority `CASE WHEN` taxonomy, `SUM() OVER ()` revenue share window | [`03_raw_channel_tracking_audit.csv`](data/03_raw_channel_tracking_audit.csv) |
| [`03b_session_level_channel_remediation.sql`](sql/03b_session_level_channel_remediation.sql) | What happens after fixing `gclid` & self-referrals? | `EXISTS(SELECT 1 FROM UNNEST(...))`, `LOGICAL_OR`, `COALESCE` | [`03b_session_level_remediated_channels.csv`](data/03b_session_level_remediated_channels.csv) |
| [`04_multi_touch_attribution_roas.sql`](sql/04_multi_touch_attribution_roas.sql) | How does First vs. Last vs. Linear flip Paid ROAS? | Self-`JOIN` pre-purchase paths (`<=`), `ROW_NUMBER()`, `COUNT() OVER`, `LEFT JOIN` | [`04_multi_touch_attribution_roas.csv`](data/04_multi_touch_attribution_roas.csv) |
| [`05_buyer_ltv_cac_retention.sql`](sql/05_buyer_ltv_cac_retention.sql) | Which channel acquires highest-LTV repeat buyers? | `FIRST_VALUE() OVER`, `GROUP BY ... HAVING`, True CAC vs. CPA | [`05_buyer_ltv_cac_retention.csv`](data/05_buyer_ltv_cac_retention.csv) |
| [`06_daily_performance_trend.sql`](sql/06_daily_performance_trend.sql) | Are daily sales & IDs clean across Q4/Jan? | `PARSE_DATE('%Y%m%d', event_date)`, anomaly detection | [`06_daily_performance_trend.csv`](data/06_daily_performance_trend.csv) |

### Repository Structure
```text
ga4-bigquery-attribution/
├── docs/                  # Live 3-tab interactive GitHub Pages BI dashboard (HTML/CSS/JS + verified JSON)
├── sql/                   # 7 reproducible BigQuery Standard SQL scripts
├── data/                  # 7 verified BigQuery summary CSV exports ($362,165 reconciled)
├── scripts/               # Reproducible Python chart, workbook & dashboard JSON exporters
├── outputs/charts/        # 4 publication-grade 220-DPI executive PNG figures
├── looker_studio/         # Optional upload-ready 8-tab Google Sheets workbook + Looker Studio blueprint
└── README.md
```

---

## Methodological Notes & Limitations

- **Open vs. Closed Funnel (`02`):** The device funnel is an *open session funnel* (counts distinct sessions reaching each step independently) and includes the ~397 sessions with `(not set)` `transaction_id` identified in `01`. A strict closed funnel requiring chronological timestamp ordering would yield slightly lower step-through rates.
- **Lookback Window (`04`, `05`):** Attribution paths and buyer LTV cover the full 92-day sample export (`2020-11-01` – `2021-01-31`); buyers whose initial discovery occurred before Nov 1 appear as `Direct` on their first observed visit (left-censoring), which conservatively understates Paid/Organic first-touch assist.
- **Modeled Media Spend (`04`, `05`):** Public GA4 tables omit ad spend. Spend figures are clearly labeled modeled benchmarks to demonstrate decision sensitivity; replacing the `modeled_spend` CTE with a live Google Ads / Meta Ads cost export table turns the exact same SQL into production reporting with zero structural changes.
- **Zero-Expiry BI Hosting (`docs/`):** Because BigQuery Sandbox auto-expires user tables after 60 days, the live executive dashboard is published via GitHub Pages directly from the verified BigQuery exports (`scripts/export_dashboard_data.py` → `docs/data.js`) with zero login wall and instant load speed, while all 7 `.sql` scripts remain 100% reproducible in BigQuery Sandbox.

---

**Author:** Eric Moraes — Marketing Data Analyst | BI Analyst ([LinkedIn](https://www.linkedin.com/in/eric--moraes/) • [GitHub](https://github.com/eriicmr))
