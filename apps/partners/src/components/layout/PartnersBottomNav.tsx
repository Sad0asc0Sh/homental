'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Package, Radio, ShieldCheck, Store, Wallet, type LucideIcon } from 'lucide-react';
import { activePartnerTab, getPartnerRoleConfig, type PartnerNavIconKey } from '@/lib/role-registry';
import { useAuthStore } from '@/store/auth.store';

const ICONS: Record<PartnerNavIconKey, LucideIcon> = {
  dispatch: Radio, supply: Package, wallet: Wallet, store: Store, branch: Building2, admin: ShieldCheck,
};

export function PartnersBottomNav() {
  const path = usePathname();
  const role = useAuthStore((s) => s.hasHydrated ? getPartnerRoleConfig(s.user?.role) : null);
  if (!role?.navItems.length || path === '/offline') return null;
  const active = activePartnerTab(role, path);
  return (
    <nav aria-label="منوی پایین همکاران هومنتال" className="floating-nav glass-light grid-flow-col auto-cols-fr dark:glass-dark"
      style={{ maxWidth: `${role.navItems.length * 7.5}rem` }}>
      {role.navItems.map(({ href, iconKey, mobileLabelFa }) => {
        const Icon = ICONS[iconKey];
        return (
          <Link key={href} href={href} aria-current={active === href ? 'page' : undefined} className="nav-tab">
            <Icon size={19} />
            <span>{mobileLabelFa}</span>
          </Link>
        );
      })}
    </nav>
  );
}
