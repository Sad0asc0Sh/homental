'use client';

import { useState } from 'react';
import { Loader2, LogIn, ShieldAlert } from 'lucide-react';
import { AdvisoryRulesTab } from '@/components/admin/AdvisoryRulesTab';
import { AdminCatalogTab } from '@/components/admin/AdminCatalogTab';
import { AdminOrdersTab } from '@/components/admin/AdminOrdersTab';
import { AdminPayoutsTab } from '@/components/admin/AdminPayoutsTab';
import { AdminSellersTab } from '@/components/admin/AdminSellersTab';
import { CitiesBranchesTab } from '@/components/admin/CitiesBranchesTab';
import { FinanceTab } from '@/components/admin/FinanceTab';
import { PlatformConfigTab } from '@/components/admin/PlatformConfigTab';
import { AuthModal } from '@/components/auth/AuthModal';
import { useAuthStore } from '@/store/auth.store';

type AdminTab = 'finance' | 'payouts' | 'orders' | 'catalog' | 'sellers' | 'cities-branches' | 'advisory' | 'config';

const TABS: Array<{ key: AdminTab; labelFa: string }> = [
  { key: 'finance', labelFa: 'داشبورد مالی و صندوق ۵٪ ضمانت' },
  { key: 'payouts', labelFa: 'برداشت و پرداخت ذخایر' },
  { key: 'orders', labelFa: 'سفارش‌ها و اختلاف‌ها' },
  { key: 'catalog', labelFa: 'مدیریت کاتالوگ' },
  { key: 'sellers', labelFa: 'مدیریت فروشندگان' },
  { key: 'cities-branches', labelFa: 'توسعه شهرها و نمایندگی‌ها' },
  { key: 'advisory', labelFa: 'قوانین مشاوره هوشمند' },
  { key: 'config', labelFa: 'تنظیمات داینامیک پلتفرم' },
];

export default function SuperAdminPage() {
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [authOpen, setAuthOpen] = useState(false);
  const [tab, setTab] = useState<AdminTab>('finance');

  if (!hasHydrated) {
    return (
      <main className="mx-auto max-w-4xl px-4 pt-10">
        <div className="card flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="animate-spin" size={24} />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-4 pt-10 text-center">
        <div className="card space-y-4">
          <p className="text-base font-extrabold text-slate-800">پنل مدیریت کل هومنتال</p>
          <p className="text-xs text-slate-500">
            برای دسترسی به داشبورد مالی، شهرها و تنظیمات پلتفرم با حساب ابرادمین وارد شوید.
          </p>
          <button type="button" onClick={() => setAuthOpen(true)} className="btn-primary mx-auto">
            <LogIn size={16} />
            ورود به حساب ابرادمین
          </button>
        </div>
        {authOpen ? <AuthModal onDone={() => setAuthOpen(false)} /> : null}
      </main>
    );
  }

  if (user.role !== 'SUPER_ADMIN') {
    return (
      <main className="mx-auto max-w-2xl px-4 pt-10 text-center">
        <div className="card space-y-3">
          <ShieldAlert size={28} className="mx-auto text-red-500" />
          <p className="text-sm font-bold text-red-600">
            این پنل منحصراً برای ابرادمین سامانه (SUPER_ADMIN) فعال است.
          </p>
          <button type="button" onClick={logout} className="btn-ghost mx-auto text-xs">
            خروج و ورود با حساب ابرادمین
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 pb-16 pt-6">
      <header>
        <h1 className="text-xl font-extrabold text-primary-950">پنل مدیریت کل هومنتال</h1>
      </header>

      <nav aria-label="بخش‌های مدیریت کل" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            aria-pressed={tab === item.key}
            className="choice-chip"
          >
            {item.labelFa}
          </button>
        ))}
      </nav>

      {tab === 'finance' ? <FinanceTab /> : null}
      {tab === 'payouts' ? <AdminPayoutsTab /> : null}
      {tab === 'orders' ? <AdminOrdersTab /> : null}
      {tab === 'catalog' ? <AdminCatalogTab /> : null}
      {tab === 'sellers' ? <AdminSellersTab /> : null}
      {tab === 'cities-branches' ? <CitiesBranchesTab /> : null}
      {tab === 'advisory' ? <AdvisoryRulesTab /> : null}
      {tab === 'config' ? <PlatformConfigTab /> : null}
    </main>
  );
}
