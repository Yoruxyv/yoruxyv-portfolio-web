// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import { githubProfileUrl, githubAccount } from './identity';

const approval = z.object({
  verifiedPublic: z.literal(true),
  email: z.email(),
  sourceUrl: z.literal(
    `${githubProfileUrl}/${githubAccount.login}/blob/main/README.md`,
  ),
  sourceBlobSha: z.string().regex(/^[a-f0-9]{40}$/),
  exactExcerpt: z.string(),
});

/** Publication is a maintainer decision. Never echo rejected contact data. */
export function approvedContact(input: unknown) {
  const record = approval.safeParse(input);
  if (
    !record.success ||
    record.data.exactExcerpt !== `<a href="mailto:${record.data.email}">`
  ) {
    throw new Error(
      'src/profile/contact.json requires a verified public email and matching README approval.',
    );
  }
  return record.data.email;
}
