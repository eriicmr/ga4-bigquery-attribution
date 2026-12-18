-- =============================================================================
-- 02_device_conversion_funnel.sql
-- Purpose:
--   Reconstruct an open session-level e-commerce conversion funnel segmented by
--   device category (view_item -> add_to_cart -> begin_checkout -> purchase).
--
-- Key Findings (Verified in BigQuery Sandbox):
--   - Purchase sessions sum to 4,848 (2,749 + 1,995 + 104), reconciling 100%
--     to 01_purchase_data_quality_audit.sql.
--   - Primary drop-off occurs at view_item -> add_to_cart (~80% abandonment),
--     followed by begin_checkout -> purchase (~56% checkout drop-off).
--   - Mobile outperforms Desktop at every funnel stage (6.5% vs. 6.1% overall),
--     despite Desktop generating 47% more product-view volume.
--
-- Note: Open session funnel (distinct sessions reaching each stage independently).
-- Dataset: bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*
-- =============================================================================

WITH funnel_events AS (
  SELECT
    device.category AS device_category,
    event_name,
    CONCAT(
      user_pseudo_id, '-',
      CAST((SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id') AS STRING)
    ) AS session_id
  FROM `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`
  WHERE _TABLE_SUFFIX BETWEEN '20201101' AND '20210131'
    AND event_name IN ('view_item', 'add_to_cart', 'begin_checkout', 'purchase')
),
funnel_counts AS (
  SELECT
    device_category,
    COUNT(DISTINCT CASE WHEN event_name = 'view_item'      THEN session_id END) AS view_item_sessions,
    COUNT(DISTINCT CASE WHEN event_name = 'add_to_cart'    THEN session_id END) AS add_to_cart_sessions,
    COUNT(DISTINCT CASE WHEN event_name = 'begin_checkout' THEN session_id END) AS begin_checkout_sessions,
    COUNT(DISTINCT CASE WHEN event_name = 'purchase'       THEN session_id END) AS purchase_sessions
  FROM funnel_events
  GROUP BY device_category
)
SELECT
  device_category,
  view_item_sessions,
  add_to_cart_sessions,
  begin_checkout_sessions,
  purchase_sessions,
  ROUND(100 * SAFE_DIVIDE(add_to_cart_sessions, view_item_sessions), 1) AS view_to_cart_pct,
  ROUND(100 * SAFE_DIVIDE(begin_checkout_sessions, add_to_cart_sessions), 1) AS cart_to_checkout_pct,
  ROUND(100 * SAFE_DIVIDE(purchase_sessions, begin_checkout_sessions), 1) AS checkout_to_purchase_pct,
  ROUND(100 * SAFE_DIVIDE(purchase_sessions, view_item_sessions), 1) AS view_to_purchase_pct
FROM funnel_counts
ORDER BY view_item_sessions DESC;

