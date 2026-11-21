import { createContext, useContext } from 'react';
import type { Tour, TourStep } from '../../schemas';

export type TourState = {
  tour: Tour;
  step: TourStep;
  /** 1-based. */
  stepNumber: number;
  /** What the step is doing right now ("Running to line 14…"), or null when it is ready. */
  busy: string | null;
  /** False while a waiting step waits for the learner. */
  waitDone: boolean;
  next: () => void;
  back: () => void;
  /** Applies the step's actions again ("Back to this step"). */
  reapply: () => void;
  exit: () => void;
};

export const TourContext = createContext<TourState | null>(null);

/** The open tour, or null. */
export const useTour = () => useContext(TourContext);
