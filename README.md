# GA4 + BigQuery marketing analytics: tracking audit, multi-touch attribution, and LTV:CAC

BigQuery SQL, GA4 event data, gclid and self-referral cleanup, multi-touch attribution, and 90-day LTV:CAC.

[Open the interactive dashboard (eriicmr.github.io/ga4-bigquery-attribution)](https://eriicmr.github.io/ga4-bigquery-attribution/)

This project audits 92 days of Google Analytics 4 event data from Google's public BigQuery dataset (`bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`, Nov 1, 2020 through Jan 31, 2021). It covers 360,129 stitched sessions, 4,066 unique buyers, and $362,165.00 in total revenue. Every one of the 7 SQL scripts reconciles back to that exact revenue total.

---

## Summary of findings

Raw GA4 numbers didn't match reality once I unpacked the event stream in BigQuery.

| Issue | SQL audit finding | Reporting impact |
|---|---|---|
| Purchase overcounting | 5,692 raw `purchase` events vs. 4,451 unique valid `transaction_id`s (+21.8%). | Pulls naive AOV down to $63.63 against a true AOV of $81.37 and inflates order volume. |
| Daily tracking outages | From Nov 1 to Nov 10, $28,788 in sales logged on only 9 valid transaction IDs. Jan 31 dropped to $0. | Breaks daily conversion rate tracking and week-over-week anomaly checks. |
| Self-referrals and missing source data | 36.5% ($132,452) of raw `traffic_source` revenue sat in broken buckets, including 12.8% ($46,521) credited to self-referral `shop.googlemerchandisestore.com`. | Pulls credit away from acquisition channels and inflates referral CVR to 1.93%. |
| Missing `gclid` and last-touch bias | Paid Search grows 3.5x: $9,056 (raw `cpc`), $23,650 (`gclid` last-touch), and $31,999 (first-touch, +35.3% over last-touch). | Against $14,000 in modeled spend (2.0x breakeven), last-touch (1.69x) looks unprofitable while first-touch (2.29x) clears breakeven. |

### Recommended actions

1. Fix GA4 and GTM tracking before changing budgets. Add `shop.googlemerchandisestore.com` and `googlemerchandisestore.com` to GA4's unwanted referrals list, deduplicate `/ordercompleted.html` fires by `transaction_id`, and run a daily SQL check whenever `(not set)` transaction IDs pass 2%.
2. Keep Paid Search active and track assisted conversions. Paid Search buyers average $88.40 in 90-day LTV (slightly higher than Organic Search at $87.06), with 2.29x first-touch ROAS and $38.67 customer CAC against $44.20 gross-margin LTV. Pausing Paid Search off last-touch ROAS would cut the repeat Direct purchases it feeds.
3. Reallocate $2,000 out of Social and Affiliate. Social/YouTube ($1,500 spend, 3 buyers, $75 revenue) and Affiliate ($500 spend, 1 buyer, $23 revenue) both return 0.05x with 0% repeat purchases. Pause both until UTMs are checked, then move that budget into External Referral (9.7% repeat rate, 13.5x to 14.3x ROAS) or converting Search keywords.
4. Focus CRO testing on product pages and desktop checkout. About 80.3% of product-viewing sessions leave without adding an item to cart. Mobile (6.5%) also converts better than Desktop (6.1%) at every step, even though Desktop brings 47% more product views.

---

## 1. Data quality audit and 92-day revenue trend

![GA4 tracking audit and 92-day revenue trend](outputs/charts/01_tracking_audit_and_daily_trend.png)

Daily revenue in [`sql/06_daily_performance_trend.sql`](sql/06_daily_performance_trend.sql) totals $362,165.00 across November ($144,260), December ($160,555), and January ($57,350). Sales peaked on Cyber Monday (Nov 30 at $11,990) and the pre-Christmas shipping cutoff (Dec 16 at $11,509). In January, traffic dipped 11.3% from December (118.6K vs. 133.7K sessions), yet revenue fell 64.3% ($57.4K vs. $160.6K) once holiday buying ended.

The daily table also explains why the purchase audit found almost 800 more revenue events than valid transaction IDs. From Nov 1 to Nov 10, the store logged $28,788 in sales across just 9 valid `transaction_id`s before a Nov 11 tagging update restored normal ID logging (29 to 156 valid IDs per day). On top of that, raw top-level `traffic_source` sent 12.8% ($46,521) of revenue to self-referrals (`shop.googlemerchandisestore.com`), 13.9% ($50,461) to `(data deleted)`, and 9.8% ($35,470) to `<Other>`.

---

## 2. Device conversion funnel

![Device conversion funnel](outputs/charts/02_device_conversion_funnel.png)

[`sql/02_device_conversion_funnel.sql`](sql/02_device_conversion_funnel.sql) builds an open session funnel totaling 4,848 purchase sessions, which matches `sql/01_purchase_data_quality_audit.sql` to the single session.

| Device | View item | Add to cart | Begin checkout | Purchase | View to cart | Cart to checkout | Checkout to purchase | Overall CVR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop | 44,819 | 8,790 | 6,392 | 2,749 | 19.6% | 72.7% | 43.0% | 6.1% |
| Mobile | 30,501 | 6,077 | 4,474 | 1,995 | 19.9% | 73.6% | 44.6% | 6.5% |
| Tablet | 1,700 | 321 | 240 | 104 | 18.9% | 74.8% | 43.3% | 6.1% |

Four in five product-viewing sessions (80.3%) drop before Add to Cart. Another 56.3% leave between checkout start and purchase. Mobile beats Desktop at every step (6.5% vs. 6.1% overall). Lifting Desktop's rate to match Mobile across its 44,819 views adds roughly 180 purchase sessions, or about $14.6K at $81.37 AOV.

---

## 3. Session remediation (`gclid`) and multi-touch attribution

![Multi-touch attribution and Paid Search ROAS flip](outputs/charts/03_mta_attribution_and_roas_flip.png)

Built in [`sql/03b_session_level_channel_remediation.sql`](sql/03b_session_level_channel_remediation.sql) and [`sql/04_multi_touch_attribution_roas.sql`](sql/04_multi_touch_attribution_roas.sql).

Standard `event_params` `source` and `medium` tags missed most Google Ads clicks (1,535 daily `gclid` events vs. 17 tagged `medium = 'cpc'`). Rebuilding session channels from `event_params`, checking `gclid` via `EXISTS`, stripping both internal domains (`shop.googlemerchandisestore.com` and `googlemerchandisestore.com`), and joining each purchase session to all earlier sessions (`t.session_start_ts <= c.session_start_ts`) gives clean multi-touch paths. All three attribution models reconcile to $362,165.00 without join fan-out.

| Channel | Modeled 92d spend* | First-touch rev | Linear rev | Last-touch rev | FT vs. LT delta | FT ROAS | LT ROAS | FT CPA |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Organic Search | $6,000 | $157,321 | $131,382 | $122,166 | +$35,155 (+28.8%) | 26.22x | 20.36x | $3.05 |
| Direct | $0 | $105,207 | $137,279 | $144,717 | -$39,510 (-27.3%) | — | — | $0.00 |
| External Referral | $5,000 | $67,540 | $67,504 | $71,387 | -$3,847 (-5.4%) | 13.51x | 14.28x | $5.90 |
| Paid Search | $14,000 | $31,999 | $25,864 | $23,650 | +$8,349 (+35.3%) | 2.29x | 1.69x | $35.81 |
| Social / YouTube | $1,500 | $75 | $77 | $78 | -$3 (-3.8%) | 0.05x | 0.05x | $500.00 |
| Affiliate / Partner | $500 | $23 | $59 | $167 | -$144 (-86.2%) | 0.05x | 0.33x | $500.00 |
| Total reconciled | $27,000 | $362,165 | $362,165 | $362,165 | $0 | 13.41x MER | 13.41x MER | — |

*\*Spend assumption: Google's public GA4 dataset doesn't include ad spend. The `modeled_spend` CTE applies 92-day benchmark budgets ($14,000 Paid Search at ~$0.21 CPC across 67,509 sessions, $6,000 SEO, $5,000 Referral partnerships, $1,500 Social, and $500 Affiliate) with a 50% merchandise gross margin (2.0x breakeven ROAS) to test how attribution models change budget calls.*

---

## 4. 90-day buyer LTV, retention, and customer CAC

![90-day buyer LTV, true customer CAC, and repeat-buyer rate](outputs/charts/04_ltv_cac_and_retention.png)

[`sql/05_buyer_ltv_cac_retention.sql`](sql/05_buyer_ltv_cac_retention.sql) uses `FIRST_VALUE() OVER (PARTITION BY user_pseudo_id ORDER BY ...)` and `HAVING SUM(session_revenue) > 0` to separate per-order CPA ($35.81) from customer CAC ($38.67). That $2.86 gap comes from Paid Search's 6.9% repeat-buyer rate.

| Acquisition channel | Unique buyers | Repeat buyers | Repeat rate | Avg 90d LTV | 50% GM LTV | True CAC | 90d LTV:CAC | Next step |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Organic Search | 1,807 | 130 | 7.2% | $87.06 | $43.53 | $3.32 | 26.22x | Scale SEO and content |
| Direct | 1,131 | 93 | 8.2% | $93.02 | $46.51 | $0.00 | — | Retain and isolate brand demand |
| External Referral | 762 | 74 | 9.7% | $88.64 | $44.32 | $6.56 | 13.51x | Expand partner placements |
| Paid Search | 362 | 25 | 6.9% | $88.40 | $44.20 | $38.67 | 2.29x | Keep and optimize assisted keywords |
| Social / YouTube | 3 | 0 | 0.0% | $25.00 | $12.50 | $500.00 | 0.05x | Pause and audit UTMs ($1.5K) |
| Affiliate / Partner | 1 | 0 | 0.0% | $23.00 | $11.50 | $500.00 | 0.05x | Pause and audit UTMs ($0.5K) |
| Store total / avg | 4,066 | 322 | 7.9% | $89.07 | $44.54 | — | — | Reallocate $2,000 waste |

---

## SQL scripts and reproducibility

Every script in [`sql/`](sql/) runs directly in Google BigQuery Sandbox against `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`.

| Script | Question answered | SQL concepts used | Output CSV |
|---|---|---|---|
| [`01_purchase_data_quality_audit.sql`](sql/01_purchase_data_quality_audit.sql) | How much do raw purchase events overcount orders? | Scalar `UNNEST`, composite `session_id`, `COUNTIF`, `SAFE_DIVIDE` | [`01_purchase_data_quality_audit.csv`](data/01_purchase_data_quality_audit.csv) |
| [`02_device_conversion_funnel.sql`](sql/02_device_conversion_funnel.sql) | Where do sessions drop off by device? | Multi-CTE conditional `COUNT(DISTINCT CASE WHEN ...)`, step CVR | [`02_device_conversion_funnel.csv`](data/02_device_conversion_funnel.csv) |
| [`03_raw_channel_tracking_audit.sql`](sql/03_raw_channel_tracking_audit.sql) | How much raw `traffic_source` revenue is impaired? | Ordered `CASE WHEN` rules, `SUM() OVER ()` share of revenue | [`03_raw_channel_tracking_audit.csv`](data/03_raw_channel_tracking_audit.csv) |
| [`03b_session_level_channel_remediation.sql`](sql/03b_session_level_channel_remediation.sql) | How do channel totals change after fixing `gclid` and self-referrals? | `EXISTS(SELECT 1 FROM UNNEST(...))`, `LOGICAL_OR`, `COALESCE` | [`03b_session_level_remediated_channels.csv`](data/03b_session_level_remediated_channels.csv) |
| [`04_multi_touch_attribution_roas.sql`](sql/04_multi_touch_attribution_roas.sql) | How do First-Touch, Linear, and Last-Touch change Paid ROAS? | Pre-purchase self-`JOIN` (`<=`), `ROW_NUMBER()`, `COUNT() OVER`, `LEFT JOIN` | [`04_multi_touch_attribution_roas.csv`](data/04_multi_touch_attribution_roas.csv) |
| [`05_buyer_ltv_cac_retention.sql`](sql/05_buyer_ltv_cac_retention.sql) | Which channels bring repeat buyers and positive LTV:CAC? | `FIRST_VALUE() OVER`, `GROUP BY ... HAVING`, Customer CAC vs. CPA | [`05_buyer_ltv_cac_retention.csv`](data/05_buyer_ltv_cac_retention.csv) |
| [`06_daily_performance_trend.sql`](sql/06_daily_performance_trend.sql) | Are daily sales and transaction IDs consistent across the 92 days? | `PARSE_DATE('%Y%m%d', event_date)`, daily anomaly check | [`06_daily_performance_trend.csv`](data/06_daily_performance_trend.csv) |

### Repository layout
```text
ga4-bigquery-attribution/
├── docs/                  # Interactive 3-tab BI dashboard (HTML, CSS, JS, JSON)
├── sql/                   # 7 BigQuery Standard SQL scripts
├── data/                  # 7 BigQuery CSV exports ($362,165 reconciled)
├── scripts/               # Python scripts for charts, Excel export, and dashboard JSON
├── outputs/charts/        # 4 PNG charts (220 DPI)
├── looker_studio/         # Optional 8-tab Sheets workbook and Looker Studio spec
└── README.md
```

---

## Methodological notes and limitations

The device funnel (`02`) is an open session funnel. It counts distinct sessions reaching each step independently and still includes the ~397 sessions with `(not set)` `transaction_id` found in `01`. A strict closed funnel requiring sequential timestamps would produce slightly lower conversion rates.

Attribution paths (`04`) and buyer LTV (`05`) only see visits inside the Nov 2020 through Jan 2021 export window. Buyers first acquired in October or earlier show up as Direct on their first November session, so the first-touch lifts for Paid Search (+35.3%) and Organic Search (+28.8%) are conservative.

Because the public GA4 export excludes ad spend, spend benchmarks live in the `modeled_spend` CTE. Swapping that CTE for a live Google Ads or Meta Ads cost table makes the same SQL work in production without structural changes. Finally, BigQuery Sandbox deletes user tables after 60 days, so the dashboard reads from `docs/data.js`, exported from the verified CSVs via `scripts/export_dashboard_data.py`.

---

Eric Moraes | Marketing Data Analyst & BI Analyst | [LinkedIn](https://www.linkedin.com/in/eric--moraes/) | [GitHub](https://github.com/eriicmr)
