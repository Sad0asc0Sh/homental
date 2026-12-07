'use client';

import { createAuthStore } from '@homental/api-client';

import { PARTNERS_AUTH_STORAGE_KEY } from '@/lib/field-mode';
export { PARTNERS_AUTH_STORAGE_KEY };

export const useAuthStore = createAuthStore({
  storageKey: PARTNERS_AUTH_STORAGE_KEY,
  deviceInfo: 'Homental Partners Web',
});
