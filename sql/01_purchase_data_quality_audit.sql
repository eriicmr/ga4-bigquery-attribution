-- =============================================================================
-- 01_purchase_data_quality_audit.sql
-- Purpose:
--   Audit raw GA4 purchase event integrity over the 92-day sample window
--   (2020-11-01 to 2021-01-31) before building funnel or attribution metrics.
--
-- Key Findings (Verified in BigQuery Sandbox):
--   - 5,692 raw purchase events vs. 4,848 unique purchase sessions vs.
--     4,451 unique valid transaction_ids -> 21.8% raw event overcount caused by
--     duplicate confirmation reloads and '(not set)' / null-revenue fires.
--   - Total revenue reconciles to $362,165.00 (true AOV $81.37 vs. naive $63.63).
--
-- Dataset: bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*
-- =============================================================================

WITH purchase_events AS (
  SELECT
    user_pseudo_id,
    CONCAT(
      user_pseudo_id, '-',
      CAST((SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id') AS STRING)
    ) AS session_id,
    ecommerce.transaction_id AS transaction_id,
    ecommerce.purchase_revenue AS purchase_revenue
  FROM `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`
  WHERE _TABLE_SUFFIX BETWEEN '20201101' AND '20210131'
    AND event_name = 'purchase'
)
SELECT
  COUNT(*) AS raw_purchase_events,
  COUNT(DISTINCT session_id) AS unique_purchase_sessions,
  COUNTIF(purchase_revenue > 0) AS valid_revenue_events,
  COUNT(DISTINCT CASE WHEN transaction_id != '(not set)' THEN transaction_id END) AS unique_valid_transactions,
  ROUND(SUM(purchase_revenue), 2) AS total_revenue,
  ROUND(SAFE_DIVIDE(SUM(purchase_revenue), COUNT(*)), 2) AS naive_aov,
  ROUND(
    SAFE_DIVIDE(
      SUM(purchase_revenue),
      COUNT(DISTINCT CASE WHEN transaction_id != '(not set)' THEN transaction_id END)
    ),
    2
  ) AS true_aov
FROM purchase_events;

