// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import provenance from '@/content/provenance.json';
import { approvedContact } from './contact-approval';
import contact from './contact.json';

export const contactEmail = approvedContact(contact);
export const emailLink = 'mailto:' + contactEmail;
export const avatar = provenance.profile_avatar;
