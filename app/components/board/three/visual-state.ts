import { createContext } from 'react';

export type VisualState = 'normal' | 'dim' | 'hover' | 'selected';

/** How a part should look: normal, faded behind a selection, hovered or selected. */
export const VisualContext = createContext<VisualState>('normal');

export const SELECT_GOLD = '#e3b341';
export const HOVER_GOLD = '#f1d27a';
