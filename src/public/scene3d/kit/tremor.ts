// A small earthquake every few minutes. The room shakes a little and people stop where they are
// and look up, then carry on; machines keep going. People's clocks pause for it, which is why
// their routines are driven by `peopleTime` and not by the scene's own time.
// No DOM and no three.js in here.
import { bump, smooth } from "./math";

export interface TremorPlan {
  /** Seconds before the first one, and between them. */
  first: number;
  every: number;
  /** How long people stand still for. */
  pause: number;
}

/** Seconds people take to come to a halt, and to get going again. */
const HALT = 0.5;

export interface Tremor {
  /** 0 to 1: how hard the room is shaking now. */
  shake: number;
  /** 0 to 1: how much people have stopped to look up. */
  alarm: number;
  /** The time on people's clocks: scene time less the pauses so far. */
  peopleTime: number;
}

export function tremorAt(t: number, plan: TremorPlan): Tremor {
  const since = t - plan.first;
  if (since < 0) return { shake: 0, alarm: 0, peopleTime: t };
  const n = Math.floor(since / plan.every);
  // Seconds into the latest one.
  const u = since - n * plan.every;
  // Their clock slows to a stop over HALT, holds, and picks up over HALT: lost time is `pause`.
  const span = plan.pause + HALT;
  let lost: number;
  if (u >= span) lost = plan.pause;
  else if (u < HALT) lost = (u * u) / (2 * HALT);
  else if (u < plan.pause) lost = u - HALT / 2;
  else {
    const r = span - u;
    lost = plan.pause - (r * r) / (2 * HALT);
  }
  const alarm = smooth(u / 0.45) * (1 - smooth((u - (plan.pause - 0.2)) / 0.9));
  const shake = bump(u, 0, Math.min(2.6, plan.pause)) ** 1.5;
  return { shake, alarm, peopleTime: t - n * plan.pause - lost };
}
