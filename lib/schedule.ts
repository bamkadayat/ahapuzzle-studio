/**
 * When a post can be scheduled. Meta's minimum is 10 minutes ahead; 15 leaves
 * time for the request. Its maximum is stated as 29, 30 or 75 days in different
 * places, so the strictest is used.
 */
export const SCHEDULE_MIN_MINUTES = 15;
export const SCHEDULE_MAX_DAYS = 29;

export function scheduleWindow(now: Date): { earliest: Date; latest: Date } {
  return {
    earliest: new Date(now.getTime() + SCHEDULE_MIN_MINUTES * 60_000),
    latest: new Date(now.getTime() + SCHEDULE_MAX_DAYS * 86_400_000),
  };
}

/** Why a moment can't be used, in plain words, or null when it can. */
export function scheduleProblem(at: Date, now: Date): string | null {
  const { earliest, latest } = scheduleWindow(now);
  if (at < earliest) return `Choose a time at least ${SCHEDULE_MIN_MINUTES} minutes from now.`;
  if (at > latest) return `Choose a time within ${SCHEDULE_MAX_DAYS} days.`;
  return null;
}
