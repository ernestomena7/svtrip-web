// What counts as a usable coordinate (feature 007, T012).
//
// Lifted out of `CoordinatePicker.tsx`, where these two predicates had been
// living inside a React component file since feature 001. They are pure
// functions over numbers with no UI opinion, and three surfaces now need them:
// the mobile client's map picker, the desktop app's, and any server-side
// validation of a saved location.
//
// They stay in `shared/` rather than `core/` for the same reason `score.ts` and
// `placeImage.ts` do — nothing here touches React or a browser API, so the BFF
// can import them without dragging a browser SDK into its dependency graph.
//
// `Number.isFinite` is the load-bearing part: `Number('')` is 0 and
// `Number('abc')` is NaN, and a blank field must not read as a valid equator.

/** A latitude within the real range, and actually a number. */
export function isValidLat(v: number): boolean {
  return Number.isFinite(v) && v >= -90 && v <= 90;
}

/** A longitude within the real range, and actually a number. */
export function isValidLng(v: number): boolean {
  return Number.isFinite(v) && v >= -180 && v <= 180;
}

/**
 * The same two checks, for a FORM FIELD rather than a number.
 *
 * `isValidLat`/`isValidLng` take a number and cannot defend against absence:
 * `Number('')` is 0, and 0 is a perfectly valid latitude. So a listing form
 * that fed them `Number(lat)` accepted an untouched map and saved the business
 * at 0,0 — in the Gulf of Guinea — where every distance, "near you" and map
 * surface then read that position as real.
 *
 * That was live on BOTH surfaces. The header above already warned that "a blank
 * field must not read as a valid equator"; the warning could not be acted on
 * from inside a function that only ever sees a number, which is why the guard
 * belongs here, beside it, rather than repeated at each call site.
 */
export function isLatInput(v: string): boolean {
  return v.trim() !== '' && isValidLat(Number(v));
}

/** The longitude half of {@link isLatInput}. */
export function isLngInput(v: string): boolean {
  return v.trim() !== '' && isValidLng(Number(v));
}

/**
 * Where a map opens before a business has a location of its own: Colonia Escalón, San Salvador — the
 * geocoder's own point for it (2026-11-28), and where most of the first merchants are. One constant for
 * every picker and form, so the four places that used to carry their own copy cannot drift apart.
 */
export const DEFAULT_MAP_CENTER = { lat: 13.7048, lng: -89.2415 } as const;

/**
 * The point a location picker should show for what a form currently holds.
 *
 * `own` is true only when BOTH fields hold a real number. A blank, half-filled or non-numeric field is not
 * a location: it opens on the default centre. The desktop picker used `isValidLat(Number(lat))` here, and
 * `Number('')` is 0 — so a new business opened on 0,0, the Gulf of Guinea, with a marker in the sea. The
 * header of this file warned about exactly that; this is the one place the warning is now enforced for maps.
 */
export function mapPoint(lat: string, lng: string): { lat: number; lng: number; own: boolean } {
  if (isLatInput(lat) && isLngInput(lng)) return { lat: Number(lat), lng: Number(lng), own: true };
  return { ...DEFAULT_MAP_CENTER, own: false };
}
