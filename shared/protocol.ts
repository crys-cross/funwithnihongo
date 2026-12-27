import type { BaseSettings, GameId } from './games/types.ts';
import type { Progress } from './round.ts';

/** Seat 0 is player 1, the host. */
export type SeatNumber = 0 | 1;

export type ClientMessage =
  | { t: 'create'; game: GameId; settings: BaseSettings }
  /** The player picks their own seat token, so joining again after a dropped connection finds the same seat. */
  | { t: 'join'; game: GameId; code: string; token?: string }
  /** Take a seat back. Without `takeover`, only if nobody is using it. The room may have changed games since, so it doesn't name one. */
  | { t: 'resume'; code: string; token: string; takeover: boolean }
  | { t: 'answer'; round: number; index: number; text: string }
  | { t: 'help'; round: number; index: number }
  /** Player 1 only. `round` is the one it replaces, so sending it twice is harmless. Another game is only allowed from the results. */
  | { t: 'restart'; round: number; game: GameId; settings: BaseSettings }
  /** This device has loaded the room's game. Only asked for in the lobby. */
  | { t: 'ready'; round: number; game: GameId }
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
/** `ready`: this player's device has loaded the room's game. */
export type Seat = { here: boolean; ready: boolean; progress: Progress };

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
/** Says the server is up. */
export const HEALTH_PATH = '/api/health';
export const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;
/** Answers already on their way when a round ends still count. */
export const GRACE_MS = 500;

export function winner(room: RoomState): SeatNumber | null {
  const [a, b] = [room.seats[0].progress.score, room.seats[1]?.progress.score ?? 0];
  return a === b ? null : a > b ? 0 : 1;
}
