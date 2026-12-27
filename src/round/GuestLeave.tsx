import { useEffect, useState } from 'react';

/** Long enough to read the message before a thumb finds the button. */
const HOLD_MS = 3000;

/** Player 2's way out of the results. It opens after a moment, because leaving closes the room and player 1 may want a rematch. */
export function GuestLeave({ onLeave }: { onLeave: () => void }) {
  const [held, setHeld] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setHeld(false), HOLD_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <p className="stay-note" role="status">Don’t leave yet! Player 1 can ask for a rematch.</p>
      <button className="plain-button" disabled={held} onClick={onLeave}>Leave</button>
    </>
  );
}
