import { Direction, GridPos, VictorySummary } from './types';

export interface GameEventMap {
  'level:started': { levelId: number; ambient: boolean };
  'timer:started': { levelId: number };
  'timer:paused': { elapsedSeconds: number };
  'timer:resumed': { elapsedSeconds: number };
  'timer:stopped': { elapsedSeconds: number; reason: 'VICTORY' | 'GAME_OVER' };
  'player:moved': { from: GridPos; to: GridPos; facing: Direction; moves: number };
  'action:blocked': { direction: Direction; position: GridPos; reason: string };
  'crate:pushed': { crateId: number; from: GridPos; to: GridPos; moves: number };
  'crate:matched': { crateId: number; targetId: number; position: GridPos };
  'crate:mismatched': { crateId: number; targetId: number; position: GridPos };
  'crate:deadlocked': { crateId: number; position: GridPos };
  'crate:selected': { crateId: number; pushOptionsCount: number };
  'crate:deselected': { crateId: number };
  'selection:rejected': { position: GridPos; reason: string };
  'gate:shifted': { gateId: string; isOpen: boolean };
  'hint:used': { crateId: number; dir: Direction | null; hintsRemaining: number };
  'hint:rejected': { reason: string };
  'player:damaged': { reason: string; heartsRemaining: number };
  'level:completed': VictorySummary;
  'level:failed': { levelId: number; reason: string };
}

type EventHandler<T> = (payload: T) => void;

export class GameEventBus {
  private listeners: {
    [K in keyof GameEventMap]?: Set<EventHandler<GameEventMap[K]>>;
  } = {};

  public on<K extends keyof GameEventMap>(
    event: K,
    handler: EventHandler<GameEventMap[K]>
  ): () => void {
    let set = this.listeners[event] as Set<EventHandler<GameEventMap[K]>> | undefined;
    if (!set) {
      set = new Set();
      this.listeners[event] = set as (typeof this.listeners)[K];
    }
    set.add(handler);
    return () => this.off(event, handler);
  }

  public off<K extends keyof GameEventMap>(
    event: K,
    handler: EventHandler<GameEventMap[K]>
  ): void {
    const set = this.listeners[event] as Set<EventHandler<GameEventMap[K]>> | undefined;
    set?.delete(handler);
  }

  public emit<K extends keyof GameEventMap>(
    event: K,
    payload: GameEventMap[K]
  ): void {
    const set = this.listeners[event] as Set<EventHandler<GameEventMap[K]>> | undefined;
    if (!set) return;
    for (const handler of set) {
      handler(payload);
    }
  }

  public clear(): void {
    this.listeners = {};
  }
}
