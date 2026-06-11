// lib/cycleMath.js
//
// Single source of truth for how long a circle's round is and when each
// round falls. Every screen that needs cycle dates should import from HERE
// instead of re-deriving days from the "frequency" / "cadence" keyword.
//
// Canonical model:
//   - circle.interval_days is the round length in days (1 = daily, 7 = weekly, 30 = monthly, etc.)
//   - circle.next_contribution_date is the CURRENT round's deadline. disburse_round advances it
//     by interval_days each time a round completes, so it always reflects the live, upcoming
//     deadline (its round number = circle.current_round).
//   - Any other round N's deadline = next_contribution_date + (N - current_round) * interval_days.

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_INTERVAL = 7; // safety fallback only; every circle should have interval_days post-migration

// Round length in days for a circle. Falls back to weekly if the field is
// somehow missing or invalid (shouldn't happen now that the column is NOT NULL).
export function intervalDays(circle) {
  const n = Number(circle?.interval_days);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_INTERVAL;
}

// Add a whole number of days to a Date and return a NEW Date (no mutation).
export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// The anchor = round 1's deadline. Prefers next_contribution_date, then
// start_date, then today (so it never returns an invalid date).
function anchorDate(circle) {
  const raw = circle?.next_contribution_date || circle?.start_date;
  const d = raw ? new Date(raw) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

// Deadline for an absolute, 1-indexed round number, relative to the circle's current round
// (whose deadline is next_contribution_date).
//   roundDeadline(circle, circle.current_round) === next_contribution_date
export function roundDeadline(circle, roundNumber) {
  const currentRound = Math.max(1, Number(circle?.current_round) || 1);
  const offset = (roundNumber - currentRound) * intervalDays(circle);
  return addDays(anchorDate(circle), offset);
}

// Same as roundDeadline but returns epoch milliseconds — handy for the
// PayoutSchedule screen, which currently works in milliseconds.
export function roundDeadlineMs(circle, roundNumber) {
  return roundDeadline(circle, roundNumber).getTime();
}

// Human label for the cycle length. Display only — never use this for math.
export function intervalLabel(circle) {
  const n = intervalDays(circle);
  if (n === 1) return 'Daily';
  if (n === 7) return 'Weekly';
  if (n === 14) return 'Biweekly';
  if (n === 30) return 'Monthly';
  return `Every ${n} days`;
}

export { MS_PER_DAY };
