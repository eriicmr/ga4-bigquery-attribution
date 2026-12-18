-- =============================================================================
-- 03_raw_channel_tracking_audit.sql
-- Purpose:
--   Audit raw GA4 top-level traffic_source (user first-touch acquisition) and
--   quantify attribution leakage caused by self-referrals, privacy deletion,
--   and unclassified source/medium metadata.
--
-- Key Findings (Verified in BigQuery Sandbox):
--   - Total revenue reconciles to $362,165.00 across 7 cleaned channel groups.
--   - 36.5% of total revenue ($132,452) sits in impaired attribution buckets:
--       * Privacy / Data Deleted: $50,461 (13.9%)
--       * Self-Referral (Bug):    $46,521 (12.8%) — shop.googlemerchandisestore.com
--         missing from GA4 Unwanted Referrals list, inflating CVR to 1.93%.
--       * Unclassified / Other:   $35,470 (9.8%)
--   - Raw Paid Search (medium = 'cpc') appears to drive only $9,056 (2.5%)
--     before accounting for Google Ads gclid auto-tagging (see Script 04).
--
-- Dataset: bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*
-- =============================================================================

WITH base_events AS (
  SELECT
    CASE
      WHEN traffic_source.source = 'shop.googlemerchandisestore.com' THEN 'Self-Referral (Bug)'
      WHEN traffic_source.medium = 'organic' THEN 'Organic Search'
      WHEN traffic_source.medium = 'cpc' THEN 'Paid Search'
      WHEN traffic_source.source = '(direct)' AND traffic_source.medium = '(none)' THEN 'Direct'
      WHEN traffic_source.medium = 'referral' THEN 'External Referral'
      WHEN traffic_source.source = '(data deleted)' OR traffic_source.medium = '(data deleted)' THEN 'Privacy / Data Deleted'
      ELSE 'Unclassified / Other'
    END AS channel_group,
    event_name,
    ecommerce.transaction_id AS transaction_id,
    ecommerce.purchase_revenue AS purchase_revenue,
    CONCAT(
      user_pseudo_id, '-',
      CAST((SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id') AS STRING)
    ) AS session_id
  FROM `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`
  WHERE _TABLE_SUFFIX BETWEEN '20201101' AND '20210131'
),
channel_summary AS (
  SELECT
    channel_group,
    COUNT(DISTINCT session_id) AS sessions,
    COUNT(DISTINCT CASE WHEN event_name = 'purchase' AND transaction_id != '(not set)' THEN transaction_id END) AS valid_transactions,
    SUM(CASE WHEN event_name = 'purchase' THEN purchase_revenue END) AS total_revenue
  FROM base_events
  GROUP BY channel_group
)
SELECT
  channel_group,
  sessions,
  valid_transactions,
  ROUND(total_revenue, 2) AS total_revenue,
  ROUND(100 * SAFE_DIVIDE(valid_transactions, sessions), 2) AS session_cvr_pct,
  ROUND(SAFE_DIVIDE(total_revenue, valid_transactions), 2) AS aov,
  ROUND(100 * SAFE_DIVIDE(total_revenue, SUM(total_revenue) OVER ()), 1) AS revenue_share_pct
FROM channel_summary
ORDER BY total_revenue DESC;

