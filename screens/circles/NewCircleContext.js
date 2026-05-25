import { createContext, useContext, useMemo, useState } from 'react';

const initialDraft = {
  name: '',
  avatarUri: null,
  contributionAmount: 5000,
  cadence: 'weekly',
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

  const calc = useMemo(() => {
    const insuranceCut = Math.round(draft.contributionAmount * draft.insuranceRate);
    const debitPerMember = draft.contributionAmount - insuranceCut;
    const poolPerRound = debitPerMember * draft.maxMembers;
    const serviceFee = Math.round(poolPerRound * draft.serviceFeeRate);
    const netPayout = poolPerRound - serviceFee;
    return { insuranceCut, debitPerMember, poolPerRound, serviceFee, netPayout };
  }, [
    draft.contributionAmount,
    draft.insuranceRate,
    draft.maxMembers,
    draft.serviceFeeRate,
  ]);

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