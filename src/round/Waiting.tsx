import type { ReactNode } from 'react';

/** A lantern that breathes while something is on its way. */
export function Waiting({ text, children }: { text: string; children: ReactNode }) {
  return <div className="connecting" role="status"><span className="lantern-pulse" aria-hidden="true" /><p>{text}</p>{children}</div>;
}

/** While a round's data is being fetched, or when it couldn't be. */
export function Preparing({ failed, onRetry, onLeave }: { failed: boolean; onRetry: () => void; onLeave: () => void }) {
  return (
    <Waiting text={failed ? 'The game didn’t finish loading. Check your internet connection.' : 'Setting up the stall…'}>
      {failed && <button className="lantern-button" onClick={onRetry}>Try again</button>}
      <button className="plain-button" onClick={onLeave}>Leave</button>
    </Waiting>
  );
}
