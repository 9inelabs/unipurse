import { createContext, useContext, useMemo, useState } from 'react';
import { computeNetPayout } from '../../lib/payoutMath';

const initialDraft = {
  name: '',
  avatarUri: null,
  contributionAmount: 5000,
  cadence: 'weekly',
  interval_days: 7,
  auto_disburse: false,
  maxMembers: 8,
  startDate: new Date(),
  contributionDay: 1, // Tue (Mon-first index)
  payoutDay: 4,        // Fri
  reminderOffset: 2,
  insuranceRate: 0.1,
  serviceFeeRate: 0.02,
};

const NewCircleContext = createContext(null);

export function NewCircleProvider({ children }) {
  const [draft, setDraft] = useState(initialDraft);

  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const reset = () => setDraft(initialDraft);

  const calc = useMemo(
    () => computeNetPayout({
      contributionAmount: draft.contributionAmount,
      memberCount: draft.maxMembers,
      insuranceRate: draft.insuranceRate,
      serviceFeeRate: draft.serviceFeeRate,
    }),
    [
      draft.contributionAmount,
      draft.insuranceRate,
      draft.maxMembers,
      draft.serviceFeeRate,
    ]
  );

  const value = useMemo(() => ({ draft, update, reset, calc }), [draft, calc]);

  return (
    <NewCircleContext.Provider value={value}>
      {children}
    </NewCircleContext.Provider>
  );
}

export function useNewCircle() {
  const ctx = useContext(NewCircleContext);
  if (!ctx) {
    throw new Error('useNewCircle must be used inside a <NewCircleProvider>');
  }
  return ctx;
}

// Format a NGN amount with ₦ and thousands separators.
// Pass { negative: true } to prefix a minus sign.
export function formatNaira(amount, opts) {
  const sign = opts && opts.negative ? '-' : '';
  return `${sign}\u20A6${Math.abs(amount).toLocaleString('en-NG')}`;
}