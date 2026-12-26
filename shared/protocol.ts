import type { BaseSettings, GameId } from './games/types.ts';
import type { Progress } from './round.ts';

/** Seat 0 is player 1, the host. */
export type SeatNumber = 0 | 1;

export type ClientMessage =
  | { t: 'create'; game: GameId; settings: BaseSettings }
  /** The player picks their own seat token, so joining again after a dropped connection finds the same seat. */
  | { t: 'join'; game: GameId; code: string; token?: string }
  /** Take a seat back. Without `takeover`, only if nobody is using it. */
  | { t: 'resume'; game: GameId; code: string; token: string; takeover: boolean }
  | { t: 'answer'; round: number; index: number; text: string }
  | { t: 'help'; round: number; index: number }
  | { t: 'restart'; settings: BaseSettings }
  | { t: 'leave' }
  | { t: 'ping'; at: number };

export type RoomState = {
  code: string;
  game: GameId;
  round: number;
  /** A round's countdown is part of playing: it's the time before `startAt`. */
  phase: 'lobby' | 'playing' | 'results';
  settings: BaseSettings;
  deck: string[];
  /** Server time, in ms. */
  startAt: number;
  endAt: number | null;
  /** When the round actually finished. */
  finishedAt: number | null;
  seats: [Seat, Seat | null];
};
export type Seat = { here: boolean; progress: Progress };

export type EndReason =
  /** No such room for this game: it expired, or the server restarted. */
  | 'gone'
  | 'full'
  | 'busy'
  /** Closed after nobody used it for a while. */
  | 'idle'
  /** The other player left. */
  | 'left'
  /** Same seat opened in another tab. */
  | 'moved'
  | 'invalid';

export type ServerMessage =
  | { t: 'welcome'; code: string; seat: SeatNumber; token: string }
  | { t: 'room'; room: RoomState }
  | { t: 'progress'; round: number; seat: SeatNumber; progress: Progress }
  /** The seat asked for without `takeover` is in use. The client joins as a new player instead. */
  | { t: 'taken' }
  | { t: 'end'; reason: EndReason }
  | { t: 'pong'; at: number; now: number };

export const ROOM_PATH = '/api/room';
export const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;
/** Answers already on their way when a round ends still count. */
export const GRACE_MS = 500;

export function winner(room: RoomState): SeatNumber | null {
  const [a, b] = [room.seats[0].progress.score, room.seats[1]?.progress.score ?? 0];
  return a === b ? null : a > b ? 0 : 1;
}
