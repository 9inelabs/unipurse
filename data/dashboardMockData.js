// All the data that powers the Home dashboard.
// When real backend integration happens, swap these for API responses.

export const DASHBOARD_SUMMARY = {
  // User
  userName: 'Oluwaseun',
  userInitials: 'OA',
  todayDate: 'Tuesday, 14 May',
  notificationCount: 0,

  // Monthly contribution card
  contributedThisMonth: 20000,
  monthLabel: 'MAY',
  activeCircles: 4,
  leadingCount: 2,
  memberCount: 2,
  vsLastMonth: 5000, // delta vs April
  nextPayoutAmount: 39200,
  nextPayoutDate: '10 June',
  nextPayoutDaysLeft: 27,
  onTimeRate: 97,
  trustScore: 87,

  // Upcoming auto-debit alert
  upcomingCircleName: 'Friends of Ella',
  upcomingRound: 3,
  upcomingDate: 'Friday 17 May',
  upcomingAmount: 5000,
  upcomingDaysLeft: 2,

  // Protection
  protectionPool: 3400,
  protectionBackedBy: 'UCR',
};

export const MOCK_CIRCLES = [
  {
    id: 'c1',
    name: 'Friends of Ella',
    round: 3,
    totalRounds: 8,
    role: 'leading', // 'leading' | 'member'
    members: [
      { initials: 'FK', color: '#ffb423' },
      { initials: 'CT', color: '#3b82f6' },
      { initials: 'AO', color: '#7af1ba' },
      { initials: 'EY', color: '#ef4444' },
    ],
    extraMembers: 4,
    progressCurrent: 25000,
    progressTotal: 40000,
    status: 'your-turn',
    statusLabel: 'Your turn - 2 weeks',
    slot: 4,
    slotAmount: 39200,
  },
  {
    id: 'c2',
    name: 'Work Friends 2026',
    round: 1,
    totalRounds: 8,
    role: 'member',
    members: [
      { initials: 'TA', color: '#ffb423' },
      { initials: 'OF', color: '#3b82f6' },
      { initials: 'DE', color: '#7af1ba' },
    ],
    extraMembers: 4,
    progressCurrent: 17000,
    progressTotal: 51000,
    status: 'paid',
    statusLabel: 'Paid',
    slot: 6,
    slotAmount: 41000,
  },
  {
    id: 'c3',
    name: '9inelabs donations',
    round: 8,
    totalRounds: 8,
    role: 'member',
    members: [
      { initials: 'GB', color: '#6769eb' },
      { initials: 'AA', color: '#ef4444' },
      { initials: 'LK', color: '#bacbc3' },
    ],
    extraMembers: 3,
    progressCurrent: 120000,
    progressTotal: 120000,
    status: 'ended',
    statusLabel: 'Circle Ended',
    slot: null,
    slotAmount: null,
    allPaid: true,
  },
];

export const MOCK_ACTIVITY = [
  {
    id: 'a1',
    type: 'payout', // 'payout' | 'contribution' | 'refund'
    title: 'Payout received · Work Friends ...',
    subtitle: '12 May · GTBank *** 7891',
    amount: 96000,
    sign: 'positive',
    status: 'SETTLED',
  },
  {
    id: 'a2',
    type: 'contribution',
    title: 'Contribution · Friends Unlimit ...',
    subtitle: '10 May · Round 2 · auto debit',
    amount: 5000,
    sign: 'negative',
    status: 'SETTLED',
  },
  {
    id: 'a3',
    type: 'refund',
    title: 'Insurance refund · Friend of Ell ...',
    subtitle: '09 May · clean-cycle bonus',
    amount: 2400,
    sign: 'positive',
    status: 'SETTLED',
  },
];

// ─── Tiny formatters used by the dashboard ─────────────────────
export function formatNaira(n) {
  return n.toLocaleString('en-NG', { maximumFractionDigits: 0 });
}

export function formatNairaK(n) {
  if (n >= 1000) return `₦${Math.round(n / 1000)}K`;
  return `₦${n}`;
}