-- =============================================================================
-- 06_daily_performance_trend.sql
-- Purpose:
--   Extract a 92-day daily time series (2020-11-01 through 2021-01-31) with
--   native DATE parsing for Looker Studio trend visuals and instrumentation QA.
--
-- Key Findings (Verified in BigQuery Sandbox):
--   - Daily revenue sums to exactly $362,165.00 across 92 days.
--   - Instrumentation Outage Discovered (Nov 1–10, 2020): $28,788.00 in sales
--     logged across only 9 valid transaction_ids before a Nov 11 tracking fix.
--   - Peak Holiday Revenue: Cyber Monday (2020-11-30, $11,990) and Pre-Christmas
--     shipping cutoff (2020-12-16, $11,509); Peak Traffic on 2020-12-08 (7,588).
--   - Post-Holiday Slump: Jan 2021 revenue fell -64.3% vs. Dec ($57.4K vs $160.6K)
--     while sessions declined only -11.3%, plus a final-day $0 tracking drop on
--     2021-01-31 (2,849 sessions, 1 transaction_id, $0 revenue).
--
-- Dataset: bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*
-- =============================================================================

WITH base_events AS (
  SELECT
    PARSE_DATE('%Y%m%d', event_date) AS report_date,
    CONCAT(
      user_pseudo_id, '-',
      CAST((SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id') AS STRING)
    ) AS session_id,
    event_name,
    ecommerce.transaction_id AS transaction_id,
    ecommerce.purchase_revenue AS purchase_revenue
  FROM `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`
  WHERE _TABLE_SUFFIX BETWEEN '20201101' AND '20210131'
)
SELECT
  report_date,
  COUNT(DISTINCT session_id) AS sessions,
  COUNT(DISTINCT CASE WHEN event_name = 'purchase' AND transaction_id != '(not set)' THEN transaction_id END) AS valid_transactions,
  ROUND(SUM(CASE WHEN event_name = 'purchase' THEN COALESCE(purchase_revenue, 0) ELSE 0 END), 2) AS daily_revenue
FROM base_events
GROUP BY report_date
ORDER BY report_date ASC;

