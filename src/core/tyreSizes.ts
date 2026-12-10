/**
 * Common 700c hybrid tyre sizes. The size is printed on the tyre's side, either as
 * "700x40c" or as the ISO/ETRTO code "40-622". Circumferences are the standard
 * bike-computer chart values, not measured on the rider's own wheel.
 */
export interface TyreSize {
  label: string;
  etrto: string;
  circumferenceM: number;
}

export const TYRE_SIZES: TyreSize[] = [
  { label: '700×35c', etrto: '35-622', circumferenceM: 2.168 },
  { label: '700×38c', etrto: '38-622', circumferenceM: 2.18 },
  { label: '700×40c', etrto: '40-622', circumferenceM: 2.2 },
  { label: '700×42c', etrto: '42-622', circumferenceM: 2.224 },
  { label: '700×45c', etrto: '45-622', circumferenceM: 2.242 },
];

export function tyreSizeFor(circumferenceM: number): TyreSize | null {
  return TYRE_SIZES.find((t) => Math.abs(t.circumferenceM - circumferenceM) < 0.0005) ?? null;
}
