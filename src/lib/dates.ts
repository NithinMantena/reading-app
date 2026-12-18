// Date rules shared by the desk's forms. Dates are plain calendar days (YYYY-MM-DD), so they
// compare as strings. Kept free of React and Supabase so it can be unit tested.

/** True when both dates are known and the finish is before the start (the API refuses that). */
export function finishBeforeStart(started: string | null | undefined, finished: string | null | undefined): boolean {
  return Boolean(started && finished && finished < started);
}
