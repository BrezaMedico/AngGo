import { describe, expect, it } from "vitest";
import type { Coordinate } from "@/types/transit";
import {
  computeBearing,
  haversineMeters,
  interpolateBearing,
  polylineLengthMeters,
} from "../geoDistance";
import { samplePointAlongPolyline, slicePolyline } from "../polylineSample";
import { snapPointToPolyline } from "../polylineSnap";

describe("geo utilities", () => {
  const straightNorth: Coordinate[] = [
    [106.8, -6.22],
    [106.8, -6.21],
    [106.8, -6.2],
  ];

  it("computes bearing northbound as ~0 degrees and eastbound ~90 degrees", () => {
    expect(computeBearing([106.8, -6.22], [106.8, -6.21])).toBeCloseTo(0, 0);
    expect(computeBearing([106.8, -6.22], [106.81, -6.22])).toBeCloseTo(90, 0);
  });

  it("interpolates bearing across the 350 -> 10 wrap-around via shortest arc", () => {
    expect(interpolateBearing(350, 10, 0.5)).toBeCloseTo(0, 3);
    expect(interpolateBearing(10, 350, 0.5)).toBeCloseTo(0, 3);
  });

  it("snaps an off-route point perpendicularly onto the route polyline", () => {
    const snap = snapPointToPolyline({ lat: -6.21, lng: 106.801 }, straightNorth);
    expect(snap.lat).toBeCloseTo(-6.21, 4);
    expect(snap.lng).toBeCloseTo(106.8, 4);
    expect(snap.distanceToRouteM).toBeGreaterThan(95);
    expect(snap.distanceToRouteM).toBeLessThan(125);
    const total = polylineLengthMeters(straightNorth);
    expect(snap.distanceAlongRouteM).toBeCloseTo(total / 2, -1);
  });

  it("samples and slices a polyline cleanly", () => {
    const total = polylineLengthMeters(straightNorth);
    const mid = samplePointAlongPolyline(straightNorth, total / 2);
    expect(mid.lat).toBeCloseTo(-6.21, 4);

    const sliced = slicePolyline(straightNorth, total * 0.25, total * 0.75);
    expect(sliced.length).toBeGreaterThanOrEqual(3);
    expect(haversineMeters(sliced[0]!, sliced[sliced.length - 1]!)).toBeCloseTo(
      total * 0.5,
      -1
    );
  });
});

