export interface Interval {
  equipmentId: number;
  startsAt: string;
  endsAt: string;
}

export function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function overlaps(slots: Interval[], equipmentId: number, start: number, end: number) {
  return slots.some(
    (slot) =>
      slot.equipmentId === equipmentId && Date.parse(slot.startsAt) < end && Date.parse(slot.endsAt) > start,
  );
}

// An interval ending exactly at UTC midnight uses the previous day's qualification.
export function requiredThrough(end: number) {
  return new Date(end - 1).toISOString().slice(0, 10);
}

export function suggestedSlot(slots: Interval[], equipmentId: number, now = new Date()) {
  // Leave time for review. Suggest a one-hour opening on or after tomorrow morning.
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  const hour = 3600000;
  let start = tomorrow.getTime();
  const sorted = slots
    .filter((slot) => slot.equipmentId === equipmentId)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  for (const slot of sorted) {
    if (Date.parse(slot.startsAt) >= start + hour) break;
    if (Date.parse(slot.endsAt) > start) start = Math.ceil(Date.parse(slot.endsAt) / 60000) * 60000;
  }
  return { start: localTime(new Date(start)), end: localTime(new Date(start + hour)) };
}
