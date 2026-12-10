import type {
  RasterDEMSourceSpecification,
  StyleSpecification,
} from "maplibre-gl";
import { CLASS } from "../../core/roadData";
import { LINCOLN_BOX, fromBNG } from "../../core/geo";

/** "Lincoln Dusk" ride map: dark, calm roads, with the coloured road ahead standing out. */
export const RIDE_MAP_SOURCES = {
  dem: "dem",
  shade: "shade",
  roads: "roads",
  areas: "areas",
  rivers: "rivers",
  ahead: "ahead",
  rider: "rider",
} as const;

const demSource = (): RasterDEMSourceSpecification => ({
  type: "raster-dem",
  tiles: ["lrdem://{z}/{x}/{y}"],
  tileSize: 256,
  encoding: "mapbox",
  minzoom: 9,
  maxzoom: 13,
  bounds: lincolnBounds(),
});

const EMPTY = { type: "FeatureCollection", features: [] } as const;
export const TERRAIN_EXAGGERATION = 2.5;

const C = {
  bg: "#0B0F18",
  water: "#163152",
  green: "#122A22",
  road: "#4A556C",
  roadMajor: "#66728A",
  path: "#343C4D",
  cycle: "#2EE6A8",
  rider: "#2EE6A8",
};

function lincolnBounds(): [number, number, number, number] {
  const sw = fromBNG({ e: LINCOLN_BOX.minE, n: LINCOLN_BOX.minN });
  const ne = fromBNG({ e: LINCOLN_BOX.maxE, n: LINCOLN_BOX.maxN });
  return [sw.lon - 0.01, sw.lat - 0.01, ne.lon + 0.01, ne.lat + 0.01];
}

/** Line width that grows as you zoom in. */
const width = (at14: number, at18: number) =>
  ["interpolate", ["exponential", 1.6], ["zoom"], 14, at14, 18, at18] as never;

export function rideMapStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      // MapLibre asks for separate sources for 3D ground and shading (same tiles, made on the phone).
      [RIDE_MAP_SOURCES.dem]: demSource(),
      [RIDE_MAP_SOURCES.shade]: demSource(),
      [RIDE_MAP_SOURCES.areas]: { type: "geojson", data: EMPTY },
      [RIDE_MAP_SOURCES.rivers]: { type: "geojson", data: EMPTY },
      [RIDE_MAP_SOURCES.roads]: {
        type: "geojson",
        data: EMPTY,
        tolerance: 0.5,
      },
      [RIDE_MAP_SOURCES.ahead]: { type: "geojson", data: EMPTY },
      [RIDE_MAP_SOURCES.rider]: { type: "geojson", data: EMPTY },
    },
    terrain: {
      source: RIDE_MAP_SOURCES.dem,
      exaggeration: TERRAIN_EXAGGERATION,
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": C.bg },
      },
      {
        id: "hillshade",
        type: "hillshade",
        source: RIDE_MAP_SOURCES.shade,
        paint: {
          "hillshade-shadow-color": "#000000",
          "hillshade-highlight-color": "#3A4766",
          "hillshade-accent-color": "#0B0F18",
          "hillshade-exaggeration": 0.6,
        },
      },
      {
        id: "green",
        type: "fill",
        source: RIDE_MAP_SOURCES.areas,
        filter: ["==", ["get", "k"], "green"],
        paint: { "fill-color": C.green, "fill-opacity": 0.85 },
      },
      {
        id: "water",
        type: "fill",
        source: RIDE_MAP_SOURCES.areas,
        filter: ["==", ["get", "k"], "water"],
        paint: { "fill-color": C.water },
      },
      {
        id: "rivers",
        type: "line",
        source: RIDE_MAP_SOURCES.rivers,
        paint: { "line-color": C.water, "line-width": width(4, 14) },
      },
      {
        id: "paths",
        type: "line",
        source: RIDE_MAP_SOURCES.roads,
        filter: [
          "all",
          [">=", ["get", "c"], CLASS.path],
          ["==", ["get", "r"], 0],
        ],
        layout: { "line-cap": "round" },
        paint: {
          "line-color": C.path,
          "line-width": width(1, 3),
          "line-dasharray": [2, 1.5],
        },
      },
      {
        id: "roads",
        type: "line",
        source: RIDE_MAP_SOURCES.roads,
        filter: ["<", ["get", "c"], CLASS.cycleway],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "case",
            ["<=", ["get", "c"], CLASS.mid],
            C.roadMajor,
            C.road,
          ],
          "line-width": [
            "interpolate",
            ["exponential", 1.6],
            ["zoom"],
            14,
            [
              "match",
              ["get", "c"],
              CLASS.major,
              3,
              CLASS.mid,
              2.5,
              CLASS.minor,
              1.6,
              1,
            ],
            18,
            [
              "match",
              ["get", "c"],
              CLASS.major,
              22,
              CLASS.mid,
              18,
              CLASS.minor,
              12,
              7,
            ],
          ] as never,
          "line-opacity": ["case", ["==", ["get", "r"], 1], 1, 0.45],
        },
      },
      {
        id: "cycle",
        type: "line",
        source: RIDE_MAP_SOURCES.roads,
        filter: [
          "all",
          [">=", ["get", "c"], CLASS.cycleway],
          ["==", ["get", "r"], 1],
        ],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": C.cycle,
          "line-width": width(1.5, 6),
          "line-opacity": 0.6,
        },
      },
      {
        id: "ahead-glow",
        type: "line",
        source: RIDE_MAP_SOURCES.ahead,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "colour"],
          "line-width": width(14, 40),
          "line-blur": 10,
          "line-opacity": 0.45,
        },
      },
      {
        id: "ahead",
        type: "line",
        source: RIDE_MAP_SOURCES.ahead,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "colour"], "line-width": width(6, 18) },
      },
      {
        id: "rider",
        type: "circle",
        source: RIDE_MAP_SOURCES.rider,
        paint: {
          "circle-radius": 11,
          "circle-color": C.rider,
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 3,
          "circle-pitch-alignment": "map",
        },
      },
    ],
  };
}
