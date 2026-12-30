import { useEffect, useState } from 'preact/hooks';

/** Seiten stehen im Verlauf, damit die Zurück-Geste von Android eine Seite zurückgeht. */
const CHANGE = 'notate:route';

export function navigate(path: string) {
  history.pushState({ inApp: true }, '', '#' + path);
  dispatchEvent(new Event(CHANGE));
}

export function goBack() {
  if (history.state?.inApp) history.back();
  else {
    history.replaceState(null, '', '#');
    dispatchEvent(new Event(CHANGE));
  }
}

export function useRoute(): string {
  const [route, setRoute] = useState(location.hash.slice(1));
  useEffect(() => {
    const update = () => setRoute(location.hash.slice(1));
    addEventListener('popstate', update);
    addEventListener(CHANGE, update);
    return () => {
      removeEventListener('popstate', update);
      removeEventListener(CHANGE, update);
    };
  }, []);
  return route;
}
