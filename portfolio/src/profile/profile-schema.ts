// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import { publicLink, text } from '@/content/editorial-schema';
export const profileContentSchema = z.strictObject({
  $schema: z.literal('./profile.schema.json').optional(),
  name: z.strictObject({ given: text, family: text }),
  role: text,
  location: text,
  education: z.strictObject({
    status: z.enum(['student', 'graduate']),
    article: z.enum(['a', 'an']),
    program: text,
    institution: text,
  }),
  introduction: text,
  seo: z.strictObject({ topic: text, description: text, personFocus: text }),
  biography: z.tuple([text, text]),
  windowNote: z.strictObject({
    kicker: text,
    heading: text,
    paragraphs: z.tuple([text, text, text]),
    workLabel: text,
    contributionsLabel: text,
  }),
  exploring: text,
  interests: z
    .array(
      z.strictObject({
        label: text,
        value: text,
        link: z.strictObject({ href: publicLink, accessibleName: text }).optional(),
      }),
    )
    .min(1),
  collaboration: z.strictObject({ title: text, invitation: text }),
  socials: z.strictObject({ linkedin: publicLink, instagram: publicLink }),
});

export function parseProfileRecord(input: unknown) {
  const result = profileContentSchema.safeParse(input);
  if (!result.success)
    throw new Error(
      result.error.issues
        .map(
          ({ path, message }) =>
            `src/content/profile.json · ${path.join('.') || 'profile'} · ${message}`,
        )
        .join('\n'),
    );
  return result.data;
}
