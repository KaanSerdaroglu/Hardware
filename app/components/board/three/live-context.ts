import { createContext } from 'react';

/** What one header pin is doing in the simulation. */
export type LivePin = {
  mode: 'output' | 'input' | 'pullup';
  high: boolean;
  duty: number;
  pwm: boolean;
};
export type LiveLeds = { L: number; TX: number; RX: number; ON: number };

/**
 * The running simulation as the 3D board sees it. The scene reads it on every draw, so a new
 * simulator frame only asks for a redraw; nothing re-renders in React.
 */
export type LiveSource = {
  /** Calls `fn` after each simulator frame; returns an unsubscribe function. */
  subscribe: (fn: () => void) => () => void;
  /** Header pin id ("IOH.6") → state, or undefined when nothing is running. */
  pin: (id: string) => LivePin | undefined;
  leds: () => LiveLeds | null;
};

export const LiveContext = createContext<LiveSource | null>(null);
