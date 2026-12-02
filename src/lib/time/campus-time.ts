// Campus time. Day boundaries ("Today", "This week") and the times on cards use it, so the server
// and every browser agree no matter where the viewer's computer is.
export const CAMPUS_TIME_ZONE = "America/New_York";

const PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const TIME = new Intl.DateTimeFormat("en-US", { timeZone: CAMPUS_TIME_ZONE, hour: "numeric", minute: "2-digit" });
const WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: CAMPUS_TIME_ZONE, weekday: "short" });
const WEEKDAY_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
});

type CampusParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function campusParts(date: Date): CampusParts {
  const p = Object.fromEntries(PARTS.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

// How far campus wall-clock time is from UTC at this instant (negative west of UTC).
function offsetMs(date: Date): number {
  const p = campusParts(date);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// The instant campus clocks show 00:00 on this date. Date.UTC rolls day overflow into the month.
function campusMidnight(year: number, month: number, day: number): Date {
  const guess = Date.UTC(year, month - 1, day);
  const first = guess - offsetMs(new Date(guess));
  // A second pass corrects the guess when a DST switch sits between it and the real midnight.
  return new Date(guess - offsetMs(new Date(first)));
}

/** The end (exclusive) of the campus day `daysAhead` days after today: 0 = end of today. */
export function campusDayEnd(now: Date, daysAhead: number): Date {
  const p = campusParts(now);
  return campusMidnight(p.year, p.month, p.day + daysAhead + 1);
}

// Intl puts a narrow no-break space before AM/PM; cards and tests use a plain space.
const plain = (text: string) => text.replace(/ /g, " ");

/** "Today, 4:00 PM", "Fri, 6:30 PM" within the next 6 days, else "Sat, Dec 12, 6:30 PM". */
export function formatStartTime(start: Date, now: Date): string {
  const time = plain(TIME.format(start));
  if (start < campusDayEnd(now, 0)) return `Today, ${time}`;
  if (start < campusDayEnd(now, 6)) return `${WEEKDAY.format(start)}, ${time}`;
  return `${WEEKDAY_DATE.format(start)}, ${time}`;
}
