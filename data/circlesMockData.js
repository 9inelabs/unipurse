// Data shape for the My Circles list screen.
// Different from dashboardMockData.js since the list view shows different fields.

export const CIRCLES_SUMMARY = {
  thisMonthContributed: 22000,
  nextPayoutAmount: 39200,
  nextPayoutInDays: 25,
};

export const MY_CIRCLES_LIST = [
  {
    id: 'c1',
    name: 'Family Donations',
    memberCount: 6,
    frequency: 'Weekly',
    round: 1,
    totalRounds: 6,
    roundPoolCurrent: 17000,
    roundPoolTotal: 51000,
    membersPaid: 2,
    totalMembers: 6,
    yourSlot: 6,
    role: 'leading',
    isDue: true, // due/overdue marker — red border + DUE pill
    progressPct: 0.35,
    progressColor: 'amber',
  },
  {
    id: 'c2',
    name: 'Work Friends 2026',
    memberCount: 8,
    frequency: 'Monthly',
    round: 4,
    totalRounds: 6,
    roundPoolCurrent: 24000,
    roundPoolTotal: 67000,
    membersPaid: 3,
    totalMembers: 8,
    yourSlot: 4,
    role: 'member',
    isDue: false,
    progressPct: 0.21,
    progressColor: 'amber',
  },
  {
    id: 'c3',
    name: 'Gabe & Franklyn Savings',
    memberCount: 12,
    frequency: 'Monthly',
    round: 2,
    totalRounds: 6,
    roundPoolCurrent: 30000,
    roundPoolTotal: 120000,
    membersPaid: 5,
    totalMembers: 12,
    yourSlot: 2,
    role: 'leading',
    isDue: false,
    progressPct: 0.52,
    progressColor: 'amber',
  },
  {
    id: 'c4',
    name: 'Friends of Ella',
    memberCount: 15,
    frequency: 'Weekly',
    round: 5,
    totalRounds: 6,
    roundPoolCurrent: 50000,
    roundPoolTotal: 750000,
    membersPaid: 15,
    totalMembers: 15,
    yourSlot: 5,
    role: 'member',
    isDue: false,
    progressPct: 1.0,
    progressColor: 'green', // round complete
  },
  {
    id: 'c5',
    name: 'Lavianto Staffs Ajo',
    memberCount: 10,
    frequency: 'Monthly',
    round: 3,
    totalRounds: 6,
    roundPoolCurrent: 40000,
    roundPoolTotal: 100000,
    membersPaid: 7,
    totalMembers: 10,
    yourSlot: 3,
    role: 'member',
    isDue: false,
    progressPct: 0.66,
    progressColor: 'amber',
  },
];

export function formatNairaK(n) {
  if (n >= 1000) return `₦${Math.round(n / 1000)}K`;
  return `₦${n}`;
}

export function formatNaira(n) {
  return n.toLocaleString('en-NG', { maximumFractionDigits: 0 });
}