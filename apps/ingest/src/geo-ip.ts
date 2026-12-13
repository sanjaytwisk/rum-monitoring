import {
  Config,
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Schema,
} from "effect";
import { Reader } from "mmdb-lib";

/** The part of a GeoIP2-compatible country record that ingest reads. */
const CountryRecord = Schema.Struct({
  country: Schema.optionalKey(
    Schema.Struct({ iso_code: Schema.optionalKey(Schema.String) }),
  ),
});
const decodeCountryRecord = Schema.decodeUnknownOption(CountryRecord);

/** The country a visitor's IP address is in, from a local GeoIP database. */
export class GeoIp extends Context.Service<
  GeoIp,
  {
    /** The ISO 3166-1 alpha-2 code, such as `NL`; nothing when unknown. */
    readonly country: (ip: string) => Option.Option<string>;
  }
>()("@rum/ingest/GeoIp") {
  /**
   * Reads the MaxMind DB file at `GEOIP_DATABASE` into memory once, at
   * start-up; see `.env.example` for where to get it. Ingest does not start
   * without it.
   */
  static readonly layer = Layer.effect(
    GeoIp,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Config.String("GEOIP_DATABASE");
      const file = yield* fs.readFile(path);
      const reader = new Reader(
        Buffer.from(file.buffer, file.byteOffset, file.byteLength),
      );

      return GeoIp.of({
        country: (ip) =>
          Option.liftThrowable(() => reader.get(ip))().pipe(
            Option.flatMap(decodeCountryRecord),
            Option.flatMap((record) =>
              Option.fromNullishOr(record.country?.iso_code),
            ),
          ),
      });
    }),
  );
}
