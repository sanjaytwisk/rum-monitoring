-- One row per Beacon for Page Views number {first} .. {first} + {count} - 1, keeping only Beacons
-- whose seq lies in [{seq_from}, {seq_to}]. Page View n starts at a time that rises with n, so each
-- INSERT is a time slice, like an ingest batch. Run with optimize_on_insert = 0 so duplicates stay.
--
-- Distributions (a judgement call, see README):
--   Sites: {site_shares} holds the cumulative share of each Site, e.g. [0.4, 0.65, 0.8, 0.92, 1] for five
--   Sites with 40 / 25 / 15 / 12 / 8 % of Page Views. Site 1 is the one the queries read.
--   Beacons per Page View: 1 (35 %), 2 (35 %), 3 (20 %), 4 (10 %); mean 2.05.
--   TTFB ~ logN(median 350 ms), FCP = TTFB + logN(800 ms), LCP = FCP + logN(450 ms),
--   INP ~ logN(110 ms) and missing on 35 % of Page Views (no interaction), CLS = 0 on 55 %, else logN(0.03).
--   Safari reports no LCP or INP on half its Page Views. Earlier Beacons carry no INP and a smaller CLS.
--   Navigation Types: 80 % navigate, 6 % reload, 4 % back_forward, 10 % non-Hard (bfcache, prerender, soft).
INSERT INTO {table:Identifier}
    (site, page_view_id, seq, start_time, hostname, path, navigation_type, browser, os, device_type,
     country, session_id, lcp, inp, cls, fcp, ttfb)
SELECT
    site, page_view_id, seq, start_time, hostname, path, navigation_type, browser, os, device_type,
    country, session_id,
    lcp,
    if(seq = beacons, inp, if(seq = 1, NULL, inp * 0.7)) AS inp,
    if(seq = beacons, cls, round(cls * seq / beacons, 4)) AS cls,
    fcp,
    ttfb
FROM
(
    SELECT
        number AS n,
        arrayFirstIndex(x -> bench_u(n, 1) < x, {site_shares:Array(Float64)}) AS site_no,
        toUUID(concat('00000000-0000-4000-8000-00000000000', toString(site_no))) AS site,
        bench_uuid(n, 2) AS page_view_id,
        fromUnixTimestamp64Milli(
            toInt64({anchor_ms:Int64} - {span_ms:Int64} + floor((n + bench_u(n, 3)) * {span_ms:Int64} / {total:UInt64})),
            'UTC') AS start_time,
        multiIf(bench_u(n, 4) < 0.35, 1, bench_u(n, 4) < 0.70, 2, bench_u(n, 4) < 0.90, 3, 4) AS beacons,

        concat(if(bench_u(n, 5) < 0.9, 'www', 'shop'), '.site', toString(site_no), '.example') AS hostname,
        concat(['/', '/p/', '/c/', '/blog/', '/search', '/cart'][toUInt8(1 + floor(pow(bench_u(n, 6), 2) * 6))],
               if(bench_u(n, 7) < 0.8, toString(toUInt32(floor(pow(bench_u(n, 8), 3) * 20000))), '')) AS path,
        multiIf(bench_u(n, 9) < 0.80, 'navigate', bench_u(n, 9) < 0.86, 'reload', bench_u(n, 9) < 0.90, 'back_forward',
                bench_u(n, 9) < 0.95, 'bfcache', bench_u(n, 9) < 0.97, 'prerender', 'soft') AS navigation_type,
        multiIf(bench_u(n, 10) < 0.60, 'mobile', bench_u(n, 10) < 0.96, 'desktop', 'tablet') AS device_type,
        multiIf(device_type = 'desktop',
                    multiIf(bench_u(n, 11) < 0.70, 'Windows', bench_u(n, 11) < 0.95, 'macOS', 'Linux'),
                bench_u(n, 11) < 0.55, 'Android', 'iOS') AS os,
        multiIf(os = 'iOS', if(bench_u(n, 12) < 0.85, 'Safari', 'Chrome'),
                os = 'macOS', if(bench_u(n, 12) < 0.45, 'Safari', 'Chrome'),
                os = 'Android', if(bench_u(n, 12) < 0.85, 'Chrome', 'Samsung Internet'),
                bench_u(n, 12) < 0.70, 'Chrome', bench_u(n, 12) < 0.88, 'Edge', 'Firefox') AS browser,
        ['NL', 'DE', 'BE', 'FR', 'GB', 'ES', 'IT', 'PL', 'SE', 'AT', 'DK', 'US', 'CH', 'IE', 'PT', 'NO', 'FI', 'CZ', 'IN', 'BR']
            [toUInt8(1 + floor(pow(bench_u(n, 13), 2.5) * 20))] AS country,
        if(bench_u(n, 14) < 0.40, bench_uuid(intDiv(n, 4), 15), NULL) AS session_id,

        round(bench_lognormal(n, 20, 350, 0.8), 1) AS ttfb,
        round(ttfb + bench_lognormal(n, 21, 800, 0.6), 1) AS fcp,
        if(browser = 'Safari' AND bench_u(n, 22) < 0.5, NULL, round(fcp + bench_lognormal(n, 23, 450, 0.9), 1)) AS lcp,
        if(lcp IS NULL OR bench_u(n, 24) < 0.35, NULL, round(bench_lognormal(n, 25, 110, 0.9), 1)) AS inp,
        if(bench_u(n, 26) < 0.55, 0, round(least(bench_lognormal(n, 27, 0.03, 1.3), 5), 4)) AS cls
    FROM numbers({first:UInt64}, {count:UInt64})
)
ARRAY JOIN range({seq_from:UInt32}, least(toUInt32(beacons), {seq_to:UInt32}) + 1) AS seq;
