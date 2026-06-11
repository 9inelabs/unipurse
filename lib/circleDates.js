// lib/circleDates.js
// Shared date helpers for circle creation and scheduling.
//
// Model: a circle has ONE payout day (the deadline). Contributions come in
// before it; reminders fire `reminder_days` ahead. next_contribution_date
// IS the next payout deadline.

// Convert a Mon-first weekday index (0=Mon … 6=Sun) to the first calendar
// date that lands on that weekday, on or after `from`. Returns a Date.
export function firstWeekdayOnOrAfter(from, monFirstIndex) {
  const jsTarget = (monFirstIndex + 1) % 7;       // Mon-first → JS getDay (Sun=0)
  const d = new Date(from);
  d.setHours(12, 0, 0, 0);                         // noon avoids DST / timezone drift
  const delta = (jsTarget - d.getDay() + 7) % 7;   // 0 if `from` already is that weekday
  d.setDate(d.getDate() + delta);
  return d;
}

// Build the date-related fields for a circles row from the wizard draft.
// Spread the result straight into your supabase insert:
//
//   const schedule = deriveCircleSchedule(draft);
//   await supabase.from('circles').insert({ ...otherFields, ...schedule });
//
export function deriveCircleSchedule(draft, intervalDays) {
  const days = (Number.isFinite(Number(intervalDays)) && Number(intervalDays) > 0)
    ? Number(intervalDays)
    : 7;

  // Reminder lead must always be shorter than the cycle length (daily → 0, etc.).
  const reminderDays = Math.max(0, Math.min(draft.reminderOffset ?? 2, days - 1));

  const start = draft.startDate ? new Date(draft.startDate) : new Date();

  if (days >= 7) {
    // Weekly + monthly: snap to the chosen payout weekday. UNCHANGED behavior.
    const payoutIdx = draft.payoutDay ?? 4; // default Friday

    // First payout deadline = first payout-weekday on/after the start date.
    const nextPayout = firstWeekdayOnOrAfter(start, payoutIdx);

    return {
      next_contribution_date: nextPayout.toISOString(),
      payout_day: monFirstIndexToName(payoutIdx),
      reminder_days: reminderDays,
    };
  }

  // Sub-weekly cycles: first deadline = start + `days`. Match the snap path's
  // noon/ISO format exactly (no timezone drift); name the weekday it lands on.
  const next = new Date(start);
  next.setHours(12, 0, 0, 0);
  next.setDate(next.getDate() + days);

  return {
    next_contribution_date: next.toISOString(),
    payout_day: monFirstIndexToName((next.getDay() + 6) % 7),
    reminder_days: reminderDays,
  };
}

const DAY_NAMES = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];
export function monFirstIndexToName(idx) {
  return DAY_NAMES[((idx % 7) + 7) % 7] || 'Friday';
}