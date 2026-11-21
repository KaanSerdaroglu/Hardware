// Wokwi's part drawings are custom elements; this lets JSX use them with their attributes.
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type Custom<T = object> = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & T;

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'wokwi-led': Custom<{ color?: string }>;
      'wokwi-pushbutton': Custom<{ color?: string }>;
      'wokwi-potentiometer': Custom;
    }
  }
}
