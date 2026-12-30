import { useEffect, useState } from 'preact/hooks';
import { errorText } from '../model/errors';

let show: (text: string) => void = () => {};

export const toast = (text: string) => show(text);
export const toastError = (e: unknown) => show(errorText(e));

export function Toast() {
  const [message, setMessage] = useState({ text: '', id: 0 });
  useEffect(() => {
    show = (text) => setMessage((m) => ({ text, id: m.id + 1 }));
  }, []);
  useEffect(() => {
    if (!message.text) return;
    const timer = setTimeout(() => setMessage((m) => ({ ...m, text: '' })), 2800);
    return () => clearTimeout(timer);
  }, [message.id]);
  return (
    <div class={`toast${message.text ? ' show' : ''}`} role="status">
      {message.text}
    </div>
  );
}
