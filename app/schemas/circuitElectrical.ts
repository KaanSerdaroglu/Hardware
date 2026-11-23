import { z } from 'zod';
export const ELECTRICAL_PROFILES = [
  'uno',
  'gpio',
  'adc',
  'passive',
  'led',
  'diode',
  'npn',
  'uart',
  'model',
] as const;
export const ElectricalProfilesSchema = z
  .array(
    z
      .object({
        id: z.enum(ELECTRICAL_PROFILES),
        text: z.string().min(20),
        references: z
          .array(
            z
              .object({
                title: z.string().min(5),
                url: z
                  .url()
                  .refine(
                    (url) =>
                      [
                        'docs.arduino.cc',
                        'www.vishay.com',
                        'www.onsemi.com',
                        'www.bourns.com',
                        'components.omron.com',
                      ].includes(new URL(url).hostname) && url.startsWith('https://'),
                  ),
                page: z.number().int().positive(),
                revision: z.string().min(1),
              })
              .strict(),
          )
          .min(1),
      })
      .strict(),
  )
  .length(ELECTRICAL_PROFILES.length)
  .refine((profiles) => new Set(profiles.map((p) => p.id)).size === ELECTRICAL_PROFILES.length);
