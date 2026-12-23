export function clampWeek(
  week: number | null | undefined,
  endWeek: number,
  startWeek = 1,
): number {
  const safeStart =
    Number.isFinite(startWeek) && startWeek >= 1
      ? Math.trunc(startWeek)
      : 1;
  const safeEnd =
    Number.isFinite(endWeek) && endWeek >= safeStart
      ? Math.trunc(endWeek)
      : safeStart;

  if (week === null || week === undefined || !Number.isFinite(week)) {
    return safeStart;
  }

  return Math.min(Math.max(Math.trunc(week), safeStart), safeEnd);
}
