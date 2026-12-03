import { BadgeCheck, ClipboardList, House, MapPin, ScanLine, Wallet } from 'lucide-react';

export const CUSTOMER_TABS = [
  { href: '/', label: 'خانه', Icon: House },
  { href: '/orders', label: 'سفارش‌ها', Icon: ClipboardList },
  { href: '/configure', label: 'مشاور امنیت', Icon: ScanLine },
  { href: '/warranties', label: 'ضمانت', Icon: BadgeCheck },
  { href: '/wallet', label: 'کیف پول', Icon: Wallet },
] as const;

export const CUSTOMER_SHORTCUTS = [
  { href: '/orders', label: 'پیگیری سفارش', Icon: ClipboardList },
  { href: '/warranties', label: 'ضمانت‌نامه‌های من', Icon: BadgeCheck },
  { href: '/properties', label: 'مکان‌های ذخیره‌شده', Icon: MapPin },
] as const;

export function isCustomerTabActive(path: string, href: string) {
  return path === href || (href === '/orders' && path.startsWith('/order/')) ||
    (href === '/configure' && path === '/brief');
}
