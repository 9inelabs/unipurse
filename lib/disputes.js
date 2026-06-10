// lib/disputes.js
//
// Shared helpers for the dispute / support-ticket flow: status presentation
// and the progress-timeline mapping. Kept here so DisputeDetail and MyTickets
// can't drift apart.

import { SUPPORT_TOPICS } from '../screens/HelpSupport';

// Dispute categories = the Browse-topics set + a catch-all. The form, detail
// and tickets list all read from here.
export const DISPUTE_CATEGORIES = [
  ...SUPPORT_TOPICS.map((t) => ({ id: t.id, label: t.label })),
  { id: 'something-else', label: 'Something else' },
];

export function categoryLabel(value) {
  if (!value) return 'Support request';
  const hit = DISPUTE_CATEGORIES.find((c) => c.id === value || c.label === value);
  return hit ? hit.label : value; // value may already be a human label
}

// Ordered lifecycle for the timeline.
export const STEP_ORDER = ['submitted', 'under_review', 'action_taken', 'resolved'];

const STATUS_META = {
  submitted:    { label: 'Submitted',    tone: 'amber' },
  under_review: { label: 'In review',    tone: 'amber' },
  action_taken: { label: 'Action taken', tone: 'blue'  },
  resolved:     { label: 'Resolved',     tone: 'green' },
  escalated:    { label: 'Escalated',    tone: 'red'   },
};

export function statusLabel(status) {
  return STATUS_META[status]?.label || 'Submitted';
}
export function statusTone(status) {
  return STATUS_META[status]?.tone || 'amber';
}

// Index of the "active" step for a given status. Escalated keeps the case in
// review, so it maps to the under_review step.
export function currentStepIndex(status) {
  const i = STEP_ORDER.indexOf(status);
  if (i >= 0) return i;
  if (status === 'escalated') return 1;
  return 0;
}

// 'done' | 'current' | 'pending' for a given step against the dispute status.
export function stepState(stepIndex, status) {
  const cur = currentStepIndex(status);
  if (status === 'resolved') return stepIndex <= cur ? 'done' : 'pending';
  if (stepIndex < cur) return 'done';
  if (stepIndex === cur) return 'current';
  return 'pending';
}
