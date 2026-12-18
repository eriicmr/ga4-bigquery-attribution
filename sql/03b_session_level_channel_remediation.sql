-- =============================================================================
-- 03b_session_level_channel_remediation.sql
-- Purpose:
--   Remediate GA4 session-level channel classification directly from
--   event_params by:
--     1. Capturing Google Ads auto-tagging (gclid presence via EXISTS).
--     2. Stripping both internal self-referral domains
--        (shop.googlemerchandisestore.com and googlemerchandisestore.com).
--
-- Key Findings (Verified in BigQuery Sandbox):
--   - Total revenue reconciles to $362,165.00 across 360,129 stitched sessions.
--   - Paid Search volume expands 4.3x (15,618 -> 67,509 sessions) and same-
--     session revenue expands 2.6x ($9,056 -> $23,650) once gclid is captured.
--   - External Referral rises to 3.41% session CVR (2x Organic, 7x Paid) after
--     removing self-referral distortion.
--
-- Dataset: bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*
-- =============================================================================

WITH raw_events AS (
  SELECT
    user_pseudo_id,
    CONCAT(
      user_pseudo_id, '-',
      CAST((SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id') AS STRING)
    ) AS session_id,
    event_timestamp,
    event_name,
    ecommerce.transaction_id AS transaction_id,
    ecommerce.purchase_revenue AS purchase_revenue,
    (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'source') AS ep_source,
    (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'medium') AS ep_medium,
    EXISTS(SELECT 1 FROM UNNEST(event_params) WHERE key = 'gclid') AS has_gclid
  FROM `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`
  WHERE _TABLE_SUFFIX BETWEEN '20201101' AND '20210131'
),
session_level AS (
  SELECT
    user_pseudo_id,
    session_id,
    MIN(event_timestamp) AS session_start_ts,
    CASE
      WHEN LOGICAL_OR(has_gclid OR ep_medium = 'cpc') THEN 'Paid Search'
      WHEN LOGICAL_OR(ep_medium = 'organic') THEN 'Organic Search'
      WHEN LOGICAL_OR(ep_source LIKE '%facebook%' OR ep_source LIKE '%youtube%' OR ep_medium = 'social') THEN 'Social / YouTube'
      WHEN LOGICAL_OR(ep_medium = 'affiliate') THEN 'Affiliate / Partner'
      WHEN LOGICAL_OR(
        ep_medium = 'referral'
        AND COALESCE(ep_source, '') NOT IN ('shop.googlemerchandisestore.com', 'googlemerchandisestore.com')
      ) THEN 'External Referral'
      ELSE 'Direct'
    END AS session_channel,
    COUNT(DISTINCT CASE WHEN event_name = 'purchase' AND transaction_id != '(not set)' THEN transaction_id END) AS valid_transactions,
    SUM(CASE WHEN event_name = 'purchase' THEN purchase_revenue ELSE 0 END) AS session_revenue
  FROM raw_events
  GROUP BY user_pseudo_id, session_id
)
SELECT
  session_channel,
  COUNT(*) AS sessions,
  COUNT(DISTINCT user_pseudo_id) AS unique_users,
  SUM(valid_transactions) AS valid_transactions,
  ROUND(SUM(session_revenue), 2) AS total_revenue,
  ROUND(100 * SAFE_DIVIDE(SUM(valid_transactions), COUNT(*)), 2) AS session_cvr_pct
FROM session_level
GROUP BY session_channel
ORDER BY total_revenue DESC;

