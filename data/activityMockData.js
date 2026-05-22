// Activity feed data — a mix of transaction types so the filters actually filter

export const ACTIVITY_SUMMARY = {
  monthLabel: 'May 2026',
  contributions: 3,
  payouts: 1,
  insuranceFund: 1,
  totalNet: 57800, // net positive this month
};

export const MOCK_ACTIVITY_LIST = [
  {
    id: 'tx1',
    type: 'payout',
    title: 'Payout',
    circle: 'Friends of Ella',
    meta: 'Round 5 · paid to GTB *** 7891',
    amount: 50400,
    sign: 'positive',
    date: 'May 14, 2026 · 02:42PM',
  },
  {
    id: 'tx2',
    type: 'refund',
    title: 'Insurance refund',
    circle: 'Amana Circle',
    meta: 'clean-cycle bonus',
    amount: 2400,
    sign: 'positive',
    date: 'May 20, 2026 · 12:32PM',
  },
  {
    id: 'tx3',
    type: 'contribution',
    title: 'Contribution',
    circle: 'Work Friends',
    meta: 'Round 3 · paid to GTB *** 7891',
    amount: 5000,
    sign: 'negative',
    date: 'May 15, 2026 · 04:22PM',
  },
  {
    id: 'tx4',
    type: 'protected',
    title: 'Insurance protected payout',
    meta: 'Friends of Ella · 13 May',
    statusLabel: 'Protected',
    statusNote: 'No change',
  },
  {
    id: 'tx5',
    type: 'contribution',
    title: 'Contribution',
    circle: 'Family Donations',
    meta: 'Round 1 · auto debit',
    amount: 8500,
    sign: 'negative',
    date: 'May 10, 2026 · 08:00AM',
  },
  {
    id: 'tx6',
    type: 'contribution',
    title: 'Contribution',
    circle: 'Gabe & Franklyn',
    meta: 'Round 2 · paid to GTB *** 7891',
    amount: 10000,
    sign: 'negative',
    date: 'May 5, 2026 · 11:15AM',
  },
  {
    id: 'tx7',
    type: 'refund',
    title: 'Insurance refund',
    circle: 'Lavianto Staffs',
    meta: 'on-time bonus',
    amount: 1500,
    sign: 'positive',
    date: 'Apr 30, 2026 · 09:18AM',
  },
];

export function formatNaira(n) {
  return n.toLocaleString('en-NG', { maximumFractionDigits: 0 });
}