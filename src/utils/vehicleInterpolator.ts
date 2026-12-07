import type { VehicleSnapshot } from "@/types/transit";
import { interpolateBearing } from "./geoDistance";

interface TrackedVehicle {
  from: VehicleSnapshot;
  to: VehicleSnapshot;
  startedAt: number;
  durationMs: number;
}

export class VehicleInterpolator {
  private readonly tracks = new Map<string, TrackedVehicle>();
  private readonly transitionDurationMs: number;

  constructor(transitionDurationMs = 2800) {
    this.transitionDurationMs = transitionDurationMs;
  }

  ingestSnapshots(nextList: readonly VehicleSnapshot[], nowMs: number = performance.now()): void {
    const incomingIds = new Set(nextList.map((v) => v.id));

    for (const key of this.tracks.keys()) {
      if (!incomingIds.has(key)) this.tracks.delete(key);
    }

    for (const next of nextList) {
      const existing = this.tracks.get(next.id);
      if (!existing) {
        this.tracks.set(next.id, {
          from: next,
          to: next,
          startedAt: nowMs,
          durationMs: this.transitionDurationMs,
        });
      } else {
        const current = this.sampleOne(existing, nowMs);
        this.tracks.set(next.id, {
          from: current,
          to: next,
          startedAt: nowMs,
          durationMs: this.transitionDurationMs,
        });
      }
    }
  }

  private sampleOne(track: TrackedVehicle, nowMs: number): VehicleSnapshot {
    const rawT = track.durationMs > 0 ? (nowMs - track.startedAt) / track.durationMs : 1;
    const t = Math.max(0, Math.min(1, rawT));

    return {
      ...track.to,
      lat: track.from.lat + (track.to.lat - track.from.lat) * t,
      lng: track.from.lng + (track.to.lng - track.from.lng) * t,
      heading: interpolateBearing(track.from.heading, track.to.heading, t),
    };
  }

  getInterpolated(nowMs: number = performance.now()): VehicleSnapshot[] {
    const out: VehicleSnapshot[] = [];
    for (const track of this.tracks.values()) {
      out.push(this.sampleOne(track, nowMs));
    }
    return out;
  }
}

