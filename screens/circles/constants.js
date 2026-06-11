// Day of week as a Mon-first index: 0=Mon, 1=Tue, ..., 6=Sun
export const DAY_LABELS = [
  { short: 'M', index: 0 },
  { short: 'T', index: 1 },
  { short: 'W', index: 2 },
  { short: 'T', index: 3 },
  { short: 'F', index: 4 },
  { short: 'S', index: 5 },
  { short: 'S', index: 6 },
];

// Quick-pick contribution amounts in NGN
export const QUICK_AMOUNTS = [1000, 2000, 5000, 10000, 20000];

// Reminder offsets — days before the contribution day. 0 = on the deadline.
export const REMINDER_OPTIONS = [
  { key: 3, label: '3 days before' },
  { key: 2, label: '2 days before' },
  { key: 1, label: '1 day before' },
  { key: 0, label: 'On deadline' },
];

export const CADENCES = [
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'custom', label: 'Custom' },
];