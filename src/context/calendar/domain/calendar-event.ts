import { v5 as uuidV5 } from 'uuid';
import { isCivilDate } from '../../shared/domain/civil-date';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';

export const CALENDAR_REMINDER_DAYS = [0, 1, 7] as const;
export const CALENDAR_TIME_ZONE = 'America/Bogota';
type ReminderDays = (typeof CALENDAR_REMINDER_DAYS)[number];

export type CalendarEventInput = {
  name: string;
  notes?: string;
  animalIds?: string[];
  allDay: boolean;
  startsAt?: string;
  endsAt?: string;
  startDate?: string;
  endDate?: string;
  timeZone?: string;
  reminder?: { enabled: boolean; daysBefore: ReminderDays[] };
};

export type CalendarEventFields = {
  name: string;
  notes: string;
  allDay: boolean;
  startsAt: string;
  endsAt: string;
  startDate?: string;
  endDate?: string;
  timeZone: string;
  reminder: NonNullable<CalendarEventInput['reminder']>;
};

const hour = 3_600_000;
const day = hour * 24;

function localClock(timeZone: string) {
  try {
    if (!/^[A-Za-z][A-Za-z_0-9+\-/]*$/.test(timeZone)) throw new RangeError();
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new InvalidArgumentError('timeZone must be an IANA time zone');
  }
}

function localDateTime(clock: Intl.DateTimeFormat, at: number) {
  const parts = new Map(
    clock.formatToParts(at).map(({ type, value }) => [type, value]),
  );
  return `${parts.get('year')!.padStart(4, '0')}-${parts.get('month')}-${parts.get('day')}T${parts.get('hour')}:${parts.get('minute')}:${parts.get('second')}`;
}

function atLocalHour(clock: Intl.DateTimeFormat, date: string, hours: string) {
  const target = `${date}T${hours}:00:00`;
  const wall = Date.parse(target + 'Z');
  const candidates = [
    ...new Set(
      [-day, 0, day].map((offset) => {
        const sample = wall + offset;
        return wall - (Date.parse(localDateTime(clock, sample) + 'Z') - sample);
      }),
    ),
  ].sort((a, b) => a - b);
  // Prefer the earlier instant in a fold. Advance by the gap when the hour is skipped.
  const instant = candidates.find((at) => localDateTime(clock, at) >= target);
  if (instant === undefined)
    throw new InvalidArgumentError('Invalid local date');
  return new Date(instant).toISOString();
}

function instant(value?: string) {
  if (
    !value ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?Z$/.test(
      value,
    ) ||
    !isCivilDate(value.slice(0, 10))
  )
    throw new InvalidArgumentError(
      'Use UTC ISO 8601 instants for startsAt and endsAt',
    );
  return new Date(value).toISOString();
}

export function calendarRange(from: string, to: string, timeZone: string) {
  if (!isCivilDate(from) || !isCivilDate(to) || to <= from)
    throw new InvalidArgumentError('Use civil dates in increasing order');
  const clock = localClock(timeZone);
  return {
    from,
    to,
    since: atLocalHour(clock, from, '00'),
    until: atLocalHour(clock, to, '00'),
  };
}

export function calendarFields(input: CalendarEventInput): CalendarEventFields {
  const name = input.name.trim();
  if (!name) throw new InvalidArgumentError('The event name is required');
  const clock = localClock(input.timeZone ?? CALENDAR_TIME_ZONE);
  const timeZone = clock.resolvedOptions().timeZone;
  let startsAt: string;
  let endsAt: string;
  if (input.allDay) {
    if (
      input.startsAt !== undefined ||
      input.endsAt !== undefined ||
      !isCivilDate(input.startDate) ||
      !isCivilDate(input.endDate) ||
      input.endDate <= input.startDate
    )
      throw new InvalidArgumentError(
        'All-day events require startDate and exclusive endDate',
      );
    startsAt = atLocalHour(clock, input.startDate, '00');
    endsAt = atLocalHour(clock, input.endDate, '00');
  } else {
    if (input.startDate !== undefined || input.endDate !== undefined)
      throw new InvalidArgumentError(
        'Timed events require startsAt and endsAt',
      );
    startsAt = instant(input.startsAt);
    endsAt = instant(input.endsAt);
  }
  if (endsAt <= startsAt)
    throw new InvalidArgumentError('The event must end after it starts');
  const enabled = input.reminder?.enabled ?? false;
  const daysBefore = [...new Set(input.reminder?.daysBefore ?? [])].sort(
    (a, b) => b - a,
  );
  if (
    (enabled && !daysBefore.length) ||
    daysBefore.some((days) => !CALENDAR_REMINDER_DAYS.includes(days))
  )
    throw new InvalidArgumentError('Choose from the supported reminder days');
  return {
    name,
    notes: input.notes ?? '',
    allDay: input.allDay,
    startsAt,
    endsAt,
    timeZone,
    ...(input.allDay && { startDate: input.startDate, endDate: input.endDate }),
    reminder: { enabled, daysBefore },
  };
}

export type CalendarReminderJob = {
  id: string;
  daysBefore: ReminderDays;
  at: string;
  expiresAt: string;
};

export function calendarReminderJobs(
  eventId: string,
  event: CalendarEventFields,
): CalendarReminderJob[] {
  if (!event.reminder.enabled) return [];
  const clock = localClock(event.timeZone);
  const start =
    event.startDate ??
    localDateTime(clock, Date.parse(event.startsAt)).slice(0, 10);
  const midnight = Date.parse(start + 'T00:00:00.000Z');
  return event.reminder.daysBefore.map((daysBefore) => {
    const localDay = new Date(midnight - daysBefore * day)
      .toISOString()
      .slice(0, 10);
    const tomorrow = new Date(midnight + (1 - daysBefore) * day)
      .toISOString()
      .slice(0, 10);
    const morning = atLocalHour(clock, localDay, '09');
    const at =
      daysBefore === 0 && !event.allDay && event.startsAt < morning
        ? event.startsAt
        : morning;
    const dayEnd = atLocalHour(clock, tomorrow, '00');
    return {
      id: uuidV5(
        JSON.stringify([
          'calendar-reminder',
          eventId,
          event.startsAt,
          at,
          daysBefore,
        ]),
        uuidV5.URL,
      ),
      daysBefore,
      at,
      expiresAt: event.endsAt < dayEnd ? event.endsAt : dayEnd,
    };
  });
}
