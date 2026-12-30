import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { newEntry } from '../model/entry';
import { errorText } from '../model/errors';
import type { Entry, Library } from '../model/types';
import { GLYPH_DEFS } from '../render/staffSvg';
import { Store } from '../storage/db';
import { EntryPage } from './EntryPage';
import { HomePage } from './HomePage';
import { navigate, useRoute } from './router';
import { Toast, toastError } from './toast';

export function App() {
  const [data, setData] = useState<{ store: Store; library: Library } | null>(null);
  const [error, setError] = useState('');
  const [update, setUpdate] = useState<(() => void) | null>(null);
  const [freshId, setFreshId] = useState('');
  const route = useRoute();

  useEffect(() => {
    // Neue Version nur auf Antippen laden, damit nie eine laufende Aufnahme abbricht.
    const reload = registerSW({ onNeedRefresh: () => setUpdate(() => () => void reload(true)) });
    Store.open()
      .then(async (store) => setData({ store, library: await store.load() }))
      .catch((e: unknown) => setError(errorText(e)));
    void navigator.storage?.persist?.();
  }, []);

  const save = (entry: Entry) => {
    if (!data) return;
    const { entries, folders } = data.library;
    const known = entries.some((e) => e.id === entry.id);
    const next = known ? entries.map((e) => (e.id === entry.id ? entry : e)) : [...entries, entry];
    setData({ ...data, library: { entries: next, folders } });
    data.store.saveEntry(entry).catch(toastError);
  };
  const create = () => {
    const entry = newEntry('theme', 'Neues Thema');
    save(entry);
    setFreshId(entry.id);
    navigate(`/e/${entry.id}`);
  };

  const entry = data?.library.entries.find((e) => route === `/e/${e.id}`);
  return (
    <>
      <svg width="0" height="0" class="defs" aria-hidden="true">
        <defs dangerouslySetInnerHTML={{ __html: GLYPH_DEFS }} />
      </svg>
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
      {data &&
        (entry ? (
          <EntryPage entry={entry} fresh={entry.id === freshId} onChange={save} />
        ) : (
          <HomePage
            store={data.store}
            library={data.library}
            onReload={async () => setData({ store: data.store, library: await data.store.load() })}
            onNew={create}
            onOpen={(e) => navigate(`/e/${e.id}`)}
          />
        ))}
      <Toast />
    </>
  );
}
