import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { errorText } from '../model/errors';
import { Store } from '../storage/db';
import { PhoneTest } from './PhoneTest';

export function App() {
  const [store, setStore] = useState<Store | null>(null);
  const [error, setError] = useState('');
  const [update, setUpdate] = useState<(() => void) | null>(null);

  useEffect(() => {
    // Neue Version nur auf Antippen laden, damit nie eine laufende Aufnahme abbricht.
    const reload = registerSW({ onNeedRefresh: () => setUpdate(() => () => void reload(true)) });
    Store.open().then(setStore, (e: unknown) => setError(errorText(e)));
    void navigator.storage?.persist?.();
  }, []);

  return (
    <>
      {update && (
        <button class="update" onClick={update}>
          Neue Version laden
        </button>
      )}
      {error && (
        <p class="err" role="alert">
          {error}
        </p>
      )}
      {store && <PhoneTest store={store} />}
    </>
  );
}
