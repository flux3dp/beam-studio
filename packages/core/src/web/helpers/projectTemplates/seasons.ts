import type { TemplateSeason } from './types';

/** [month, day], both 1-based, of the first and last day a season's templates are shown */
type SeasonWindow = [[number, number], [number, number]];

/**
 * When each occasion's templates appear in the in-season row: a few weeks before the date, so there
 * is time to cut and send. Windows may overlap (Lunar New Year and Valentine's Day often do).
 */
export const seasonWindows: Record<TemplateSeason, SeasonWindow> = {
  christmas: [
    [11, 15],
    [12, 31],
  ],
  halloween: [
    [9, 20],
    [10, 31],
  ],
  lunar_new_year: [
    [1, 1],
    [2, 20],
  ],
  mothers_day: [
    [4, 10],
    [5, 14],
  ],
  summer: [
    [6, 1],
    [8, 31],
  ],
  thanksgiving: [
    [11, 1],
    [11, 30],
  ],
  valentine: [
    [1, 25],
    [2, 14],
  ],
};

const dayOfYear = (month: number, day: number) => month * 100 + day;

/** The seasons whose window contains the local date */
export const getActiveSeasons = (date: Date = new Date()): TemplateSeason[] => {
  const today = dayOfYear(date.getMonth() + 1, date.getDate());

  return (Object.keys(seasonWindows) as TemplateSeason[]).filter((season) => {
    const [[fromMonth, fromDay], [toMonth, toDay]] = seasonWindows[season];

    return dayOfYear(fromMonth, fromDay) <= today && today <= dayOfYear(toMonth, toDay);
  });
};
