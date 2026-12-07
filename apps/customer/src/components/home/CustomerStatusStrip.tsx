'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, ClipboardList, Plus, Wallet } from 'lucide-react';
import { MoneyDisplay } from '@homental/ui';
import { api, type OrderRow } from '@homental/api-client';
import { formatToman, toPersianDigits } from '@homental/shared';

export function CustomerStatusStrip() {
  const [balance, setBalance] = useState<string | null>(null);
  const [walletFailed, setWalletFailed] = useState(false);
  const [activeOrder, setActiveOrder] = useState<OrderRow | null>(null);
  const [warranties, setWarranties] = useState(0);

  useEffect(() => {
    let current = true;
    void api.walletMe(1, 1).then((data) => {
      if (current) setBalance(data.wallet.balance);
    }).catch(() => { if (current) setWalletFailed(true); });
    void api.warrantiesMe().then((cards) => {
      if (current) setWarranties(cards.filter((c) => c.status === 'ACTIVE' && c.daysRemaining > 0).length);
    }).catch(() => undefined);
    // The API paginates by date. A finished recent order can precede an active one.
    async function findActiveOrder() {
      for (let page = 1; current; page++) {
        const result = await api.orders({ page, limit: 20 });
        if (!current) return;
        const order = result.items.find((item) => !['DRAFT', 'CANCELLED', 'COMPLETED_WARRANTY_ACTIVE'].includes(item.state));
        if (order) { setActiveOrder(order); return; }
        if (!result.items.length || page * result.limit >= result.total) return;
      }
    }
    void findActiveOrder().catch(() => undefined);
    return () => { current = false; };
  }, []);

  return (
    <section aria-label="وضعیت حساب" className="flex flex-wrap items-center gap-2 text-xs font-bold">
      <Link href="/wallet" aria-label={`موجودی و شارژ کیف پول${balance !== null ? '، ' + formatToman(balance, 'full') : ''}`}
        className="flex min-h-[var(--target)] items-center gap-2 rounded-full bg-surface py-1 pe-1.5 ps-3 shadow-card ring-1 ring-slate-200/60">
        <Wallet size={16} className="text-primary-700" />
        <span className="text-slate-600">کیف پول</span>
        <span className="tabular-fa">{balance !== null ? <MoneyDisplay value={balance} /> : walletFailed ? 'مشاهده موجودی' : '…'}</span>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-gold text-ink"><Plus size={17} /></span>
      </Link>
      {activeOrder && <Link href={`/order/${activeOrder.id}`} className="chip min-h-[var(--target)] bg-primary-50 text-xs text-primary-800"><ClipboardList size={15} /> پیگیری سفارش فعال</Link>}
      {warranties > 0 && <Link href="/warranties" className="chip min-h-[var(--target)] bg-gold-50 text-xs text-ink"><BadgeCheck size={15} /> {toPersianDigits(warranties)} ضمانت‌نامه فعال</Link>}
    </section>
  );
}
