import { createContext } from 'react';

/**
 * True inside the microcontroller lab (board and chip explorer): there, every Sources list starts
 * folded behind a "Sources" button, so cards stay short. Elsewhere the lists stay open.
 */
export const FoldSources = createContext(false);
