const DAY = 24 * 60 * 60 * 1000;

const createFormatter = (locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  try {
    return new Intl.DateTimeFormat(locale, options);
  } catch {
    // an unknown tag throws: any readable time beats none
    return new Intl.DateTimeFormat('en', options);
  }
};

const startOfDay = (time: number): number => {
  const date = new Date(time);

  date.setHours(0, 0, 0, 0);

  return date.getTime();
};

const formatRelativeDay = (locale: string, daysAgo: number): string => {
  try {
    const text = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-daysAgo, 'day');

    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  } catch {
    return '';
  }
};

const isCjk = (locale: string): boolean => /^(ja|ko|zh)/i.test(locale);

/**
 * When a copy was kept, in the interface language: "Today, 2:32 PM", "Yesterday, 9:10 AM",
 * "Dec 3, 9:10 AM" (with the year once it is not this year's). `withSeconds` tells apart copies
 * with the same name kept in the same minute.
 */
export const formatCopyTime = (
  time: number,
  { locale, now = Date.now(), withSeconds = false }: { locale: string; now?: number; withSeconds?: boolean },
): string => {
  const date = new Date(time);
  const timeText = createFormatter(locale, {
    hour: 'numeric',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
  }).format(date);
  const daysAgo = Math.round((startOfDay(now) - startOfDay(time)) / DAY);
  const separator = isCjk(locale) ? ' ' : ', ';

  if (daysAgo === 0 || daysAgo === 1) {
    const day = formatRelativeDay(locale, daysAgo);

    if (day) return `${day}${separator}${timeText}`;
  }

  const isThisYear = new Date(now).getFullYear() === date.getFullYear();
  const dateText = createFormatter(locale, {
    day: 'numeric',
    month: 'short',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(date);

  return `${dateText}${separator}${timeText}`;
};

/**
 * Time labels for one group of rows (newest first) that never read the same for two rows with the
 * same name: seconds are added where the minute ties, and an ordinal where even the second does.
 */
export const buildTimeLabels = (
  rows: Array<{ id: string; name: string; time: number }>,
  format: (time: number, withSeconds: boolean) => string,
): Map<string, string> => {
  const labels = new Map(rows.map(({ id, time }) => [id, format(time, false)]));
  const groupBy = (keyOf: (row: { id: string; name: string }) => string) => {
    const groups = new Map<string, string[]>();

    rows.forEach((row) => {
      const key = keyOf(row);

      groups.set(key, [...(groups.get(key) ?? []), row.id]);
    });

    return [...groups.values()].filter((ids) => ids.length > 1);
  };

  groupBy(({ id, name }) => `${name}\n${labels.get(id)}`)
    .flat()
    .forEach((id) => labels.set(id, format(rows.find((row) => row.id === id)!.time, true)));

  groupBy(({ id, name }) => `${name}\n${labels.get(id)}`).forEach((ids) => {
    // the oldest of the tie is the first; rows are newest first
    [...ids].reverse().forEach((id, index) => {
      if (index > 0) labels.set(id, `${labels.get(id)} (${index + 1})`);
    });
  });

  return labels;
};
