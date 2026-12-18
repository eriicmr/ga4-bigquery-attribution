-- =============================================================================
-- 05_buyer_ltv_cac_retention.sql
-- Purpose:
--   Measure 90-day customer-level unit economics by First-Touch acquisition
--   channel: unique buyers, repeat-buyer rate, average 90-day LTV, True
--   Customer CAC (Spend / Unique Buyers), and 90-day LTV:CAC ratio.
--
-- Key Findings (Verified in BigQuery Sandbox):
--   - 4,066 unique revenue-generating buyers across $362,165.00 total revenue
--     (322 repeat buyers = 7.9% repeat rate; $89.07 blended 90-day LTV).
--   - Paid Search delivers $88.40 avg 90-day LTV (higher than Organic's $87.06)
--     at $38.67 True Customer CAC (vs. $35.81 per-order CPA due to 6.9% repeat).
--   - External Referral leads retention at 9.7% repeat-buyer rate ($6.56 CAC).
--   - Social / YouTube ($1,500 -> 3 buyers, $75 rev) and Affiliate ($500 -> 1
--     buyer, $23 rev) yield 0.05x LTV:CAC and 0% repeat: immediate $2,000
--     reallocation or UTM instrumentation audit target.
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
    SUM(CASE WHEN event_name = 'purchase' THEN purchase_revenue ELSE 0 END) AS session_revenue
  FROM raw_events
  GROUP BY user_pseudo_id, session_id
),
user_sessions_labeled AS (
  SELECT
    user_pseudo_id,
    FIRST_VALUE(session_channel) OVER (
      PARTITION BY user_pseudo_id
      ORDER BY session_start_ts ASC, session_id ASC
    ) AS acquisition_channel,
    session_revenue
  FROM session_level
),
buyer_ltv AS (
  SELECT
    user_pseudo_id,
    MAX(acquisition_channel) AS acquisition_channel,
    COUNTIF(session_revenue > 0) AS buying_sessions,
    SUM(session_revenue) AS ltv_90d
  FROM user_sessions_labeled
  GROUP BY user_pseudo_id
  HAVING SUM(session_revenue) > 0
),
channel_ltv AS (
  SELECT
    acquisition_channel,
    COUNT(*) AS unique_buyers,
    COUNTIF(buying_sessions >= 2) AS repeat_buyers,
    ROUND(AVG(ltv_90d), 2) AS avg_ltv_90d,
    ROUND(SUM(ltv_90d), 2) AS total_revenue
  FROM buyer_ltv
  GROUP BY acquisition_channel
),
modeled_spend AS (
  -- Disclosed 92-day benchmark spend assumptions (public GA4 omits ad cost)
  SELECT 'Paid Search' AS channel_name, 14000.0 AS modeled_spend UNION ALL
  SELECT 'Organic Search', 6000.0 UNION ALL
  SELECT 'External Referral', 5000.0 UNION ALL
  SELECT 'Social / YouTube', 1500.0 UNION ALL
  SELECT 'Affiliate / Partner', 500.0 UNION ALL
  SELECT 'Direct', 0.0
)
SELECT
  c.acquisition_channel,
  c.unique_buyers,
  c.repeat_buyers,
  ROUND(100 * SAFE_DIVIDE(c.repeat_buyers, c.unique_buyers), 1) AS repeat_rate_pct,
  c.avg_ltv_90d,
  c.total_revenue,
  s.modeled_spend,
  ROUND(SAFE_DIVIDE(s.modeled_spend, c.unique_buyers), 2) AS true_cac,
  ROUND(SAFE_DIVIDE(c.total_revenue, s.modeled_spend), 2) AS ltv_cac_ratio
FROM channel_ltv AS c
LEFT JOIN modeled_spend AS s
  ON c.acquisition_channel = s.channel_name
ORDER BY c.total_revenue DESC;

