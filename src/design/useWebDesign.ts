import { useState } from 'react';

type Design = 'modern' | 'legacy';
const key = 'web.design';

function readDesign(): Design {
  try {
    if (localStorage.getItem(key) === 'legacy') return 'legacy';
  } catch {
    // Storage may be blocked. The switch still works for this session.
  }
  return 'modern';
}

// Presentation only. Never replace the player, lesson store or navigation history.
export function useWebDesign() {
  const [design, setDesign] = useState(readDesign);

  function changeDesign(next: Design) {
    setDesign(next);
    try {
      if (next === 'legacy') localStorage.setItem(key, next);
      else localStorage.removeItem(key);
    } catch {
      // Keep the in-memory choice even when the browser can't persist it.
    }
  }

  return { design, changeDesign };
}
