import { useState } from 'react';

type Outcome = 'missing' | 'unavailable' | 'matched' | 'saveFailed';

export function useRecordingChecks() {
  const [outcomes, setOutcomes] = useState(new Map<string, Outcome>());
  function remember(id: string, outcome: Outcome) {
    setOutcomes(previous => new Map(previous).set(id, outcome));
  }
  return { outcomes, remember };
}

export type RecordingChecks = ReturnType<typeof useRecordingChecks>;

export const retryLabels = {
  missing: 'No synced match · Retry',
  unavailable: 'Lookup failed · Retry',
  saveFailed: 'Save failed · Retry',
};
