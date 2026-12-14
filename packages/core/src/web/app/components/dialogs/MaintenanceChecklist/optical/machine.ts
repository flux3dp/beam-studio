import type { FireOutcome, Shot } from './guide';
import type { Covers } from './sensors';

export type CoverIssue = 'offline' | 'unsupported';
export type CoverListener = (covers: Covers | null, issue?: CoverIssue) => void;

/** What the alignment screen needs from a machine: its covers, and pulses at given head positions. */
export interface OpticalMachine {
  /**
   * Move to each position and pulse there, then park the head. Resolves with
   * `interrupted` when a cover was open at any point, so the tape may be incomplete.
   */
  fire(shots: Shot[], onShot: (index: number) => void): Promise<FireOutcome>;
  /** Ask a running `fire` to end before its next move or pulse. */
  stop(): void;
  /** Reports the covers now and on every reading; null while they cannot be read. */
  watchCovers(listener: CoverListener): () => void;
}
