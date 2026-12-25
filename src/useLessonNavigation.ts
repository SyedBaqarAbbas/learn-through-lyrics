import { useLayoutEffect, useRef, useState } from 'react';

type View = 'home' | 'import' | 'workspace';
type Route = View | 'lesson-import';

// Keep the same URL for static hosts. A reload starts at Home, where the
// learner can reopen a saved lesson even if the old video is unavailable.
export function useLessonNavigation(hasProject: boolean) {
  const [route, setRoute] = useState<Route>('home');
  const view = route === 'lesson-import' ? 'import' : route;
  const home = useRef<{ top: number; focus: Element | null }>({ top: 0, focus: null });

  useLayoutEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    function restore(event: PopStateEvent) {
      const entry = event.state;
      // The in-memory video and import belong only to this document.
      const next = entry?.visit === performance.timeOrigin ? entry.route : 'home';
      if (!hasProject && (next === 'workspace' || next === 'lesson-import')) {
        history.replaceState(null, '');
        setRoute('home');
      } else {
        setRoute(next);
      }
    }
    window.addEventListener('popstate', restore);
    return () => {
      history.scrollRestoration = previous;
      window.removeEventListener('popstate', restore);
    };
  }, [hasProject]);

  useLayoutEffect(() => {
    window.scrollTo(0, view === 'home' ? home.current.top : 0);
    if (view === 'home' && home.current.focus instanceof HTMLElement) {
      home.current.focus.focus({ preventScroll: true });
    }
  }, [view]);

  function setView(next: View) {
    if (next === view) return;
    if (next === 'home') {
      history.go(route === 'lesson-import' ? -2 : -1);
      return;
    }
    if (view === 'home') {
      home.current = { top: window.scrollY, focus: document.activeElement };
    }
    // Replacing subtitles in a lesson returns to its existing history entry.
    if (route === 'lesson-import') {
      history.back();
      return;
    }
    const target = next === 'import' && view === 'workspace' ? 'lesson-import' : next;
    const entry = { visit: performance.timeOrigin, route: target };
    if (view === 'import') history.replaceState(entry, '');
    else history.pushState(entry, '');
    setRoute(target);
  }

  return [view, setView] as const;
}
