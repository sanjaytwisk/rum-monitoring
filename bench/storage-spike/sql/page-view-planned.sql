-- The Page View table as planned in ADR 0004, 0005 and 0006, with the M1 columns from spec #23.
-- One row per Beacon; ReplacingMergeTree(seq) keeps the newest Beacon of each Page View.
-- No PARTITION BY: neither ADR names one, so this is the model exactly as written.
CREATE TABLE IF NOT EXISTS page_view
(
    site            UUID,
    start_date      Date DEFAULT toDate(start_time),      -- UTC date of the Collector's start time (ADR 0004)
    page_view_id    UUID,
    seq             UInt32,
    start_time      DateTime64(3, 'UTC'),

    hostname        LowCardinality(String),
    path            String,
    navigation_type LowCardinality(String),               -- navigate | reload | back_forward | bfcache | prerender | soft
    browser         LowCardinality(String),
    os              LowCardinality(String),
    device_type     LowCardinality(String),
    country         LowCardinality(String),
    session_id      Nullable(UUID),                       -- only with consent (ADR 0006)

    lcp             Nullable(Float64),                    -- ms
    inp             Nullable(Float64),                    -- ms
    cls             Nullable(Float64),                    -- unitless
    fcp             Nullable(Float64),                    -- ms
    ttfb            Nullable(Float64)                     -- ms
)
ENGINE = ReplacingMergeTree(seq)
ORDER BY (site, start_date, page_view_id)
TTL toDateTime(start_time) + INTERVAL 13 MONTH;
