-- Deterministic pseudo-random helpers, so a rerun generates exactly the same Page Views.
-- bench_u: a uniform number in (0, 1) for Page View number n and stream k.
CREATE FUNCTION IF NOT EXISTS bench_u AS (n, k) -> (cityHash64(n, k) % 1000003 + 0.5) / 1000003;
-- bench_lognormal: a log-normal draw with the given median and sigma (Box-Muller on two uniforms).
CREATE FUNCTION IF NOT EXISTS bench_lognormal AS (n, k, median, sigma) ->
    median * exp(sigma * sqrt(-2 * log(bench_u(n, k))) * cos(2 * pi() * bench_u(n, k + 1000)));
-- bench_uuid: a stable UUID from n and stream k.
CREATE FUNCTION IF NOT EXISTS bench_uuid AS (n, k) ->
    reinterpret(bitOr(bitShiftLeft(toUInt128(cityHash64(n, k)), 64), toUInt128(cityHash64(n, k + 1))), 'UUID');
