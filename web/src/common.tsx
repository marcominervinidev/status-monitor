import type { ReactNode } from 'react';

export function ErrorMessage({ text }: { text: string | undefined }) {
  return text === undefined ? null : (
    <p role="alert" className="error">
      {text}
    </p>
  );
}

export function Loading() {
  return <p className="hint">Loading…</p>;
}

/** A wide table scrolls inside this box; it takes the focus so that the keyboard can scroll it. */
export function ScrollArea({ children }: { children: ReactNode }) {
  return (
    <div className="table" role="group" aria-label="Table" tabIndex={0}>
      {children}
    </div>
  );
}

const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium' });

export function Time({ value }: { value: string }) {
  return <time dateTime={value}>{format.format(new Date(value))}</time>;
}
