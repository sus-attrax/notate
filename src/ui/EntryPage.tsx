import { useEffect, useRef } from 'preact/hooks';
import type { Entry } from '../model/types';
import { goBack } from './router';
import { ScoreEditor } from './ScoreEditor';

export function EntryPage({ entry, fresh, onChange }: { entry: Entry; fresh: boolean; onChange(e: Entry): void }) {
  const title = useRef<HTMLInputElement>(null);
  useEffect(() => {
    scrollTo(0, 0);
    if (fresh) title.current!.select(); // neues Thema: Name gleich überschreibbar
  }, [entry.id]);
  return (
    <>
      <button class="back" onClick={goBack}>
        ‹ Zurück
      </button>
      <input
        ref={title}
        class="title"
        aria-label="Titel"
        autocomplete="off"
        value={entry.title}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onChange={(e) => {
          const text = e.currentTarget.value.trim();
          if (text) onChange({ ...entry, title: text });
          else e.currentTarget.value = entry.title;
        }}
      />
      <ScoreEditor key={entry.id} entry={entry} onChange={onChange} />
    </>
  );
}
