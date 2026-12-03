-- Variant for comparison only (a proposed ADR change, not the accepted model):
-- the planned table plus monthly partitions, so FINAL never merges across partitions
-- and the 13-month TTL drops whole parts instead of rewriting them.
CREATE TABLE IF NOT EXISTS page_view_monthly
(
    site            UUID,
    start_date      Date DEFAULT toDate(start_time),
    page_view_id    UUID,
    seq             UInt32,
    start_time      DateTime64(3, 'UTC'),

    hostname        LowCardinality(String),
    path            String,
    navigation_type LowCardinality(String),
    browser         LowCardinality(String),
    os              LowCardinality(String),
    device_type     LowCardinality(String),
    country         LowCardinality(String),
    session_id      Nullable(UUID),

    lcp             Nullable(Float64),
    inp             Nullable(Float64),
    cls             Nullable(Float64),
    fcp             Nullable(Float64),
    ttfb            Nullable(Float64)
)
ENGINE = ReplacingMergeTree(seq)
PARTITION BY toYYYYMM(start_date)
ORDER BY (site, start_date, page_view_id)
TTL toDateTime(start_time) + INTERVAL 13 MONTH
SETTINGS ttl_only_drop_parts = 1;
