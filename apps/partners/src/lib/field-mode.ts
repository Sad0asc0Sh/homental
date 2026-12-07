import { brand } from '@homental/shared';
import { PARTNER_ROLE_REGISTRY } from './role-registry';

export const PARTNERS_AUTH_STORAGE_KEY = 'homental-partners-auth';
export const FIELD_MODE_PREFIX = 'homental-partners-field-mode:';

/** Build this constant script on the server, keeping role configuration out of the inline payload. */
export function getFieldModeBootstrap() {
  const darkRoles = Object.values(PARTNER_ROLE_REGISTRY).filter((role) => role.defaultFieldMode === 'dark').map((role) => role.role);

  return `(() => {
  try {
    const user = JSON.parse(localStorage.getItem(${JSON.stringify(PARTNERS_AUTH_STORAGE_KEY)}) || 'null')?.state?.user;
    const preference = localStorage.getItem(${JSON.stringify(FIELD_MODE_PREFIX)} + (user?.id ?? 'guest'));
    const dark = preference === 'dark' || (preference !== 'light' && ${JSON.stringify(darkRoles)}.includes(user?.role));
    document.documentElement.dataset.fieldMode = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '${brand.field}' : '${brand.ink}');
  } catch { /* Restricted storage starts in the light theme. */ }
})();`;
}
