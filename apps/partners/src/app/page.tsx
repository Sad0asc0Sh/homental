'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ExternalLink, Loader2, RadioTower } from 'lucide-react';
import { AuthModal } from '@/components/auth/AuthModal';
import { getPartnerRoleConfig } from '@/lib/role-registry';
import { useAuthStore } from '@/store/auth.store';

const CUSTOMER_URL = process.env.NEXT_PUBLIC_CUSTOMER_URL || 'http://localhost:3001';

export default function PartnersLandingPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [authOpen, setAuthOpen] = useState(false);

  const roleConfig = getPartnerRoleConfig(user?.role);

  useEffect(() => {
    if (roleConfig) {
      router.replace(roleConfig.defaultRoute);
    }
  }, [roleConfig, router]);

  if (roleConfig) {
    return (
      <main className="mx-auto max-w-lg px-4 pt-12 text-center">
        <section className="card space-y-4">
          <Loader2 size={26} className="mx-auto animate-spin text-primary-700" />
          <p className="text-sm font-bold text-slate-700">
            در حال انتقال به پنل {roleConfig.labelFa}…
          </p>
          <Link href={roleConfig.defaultRoute} className="btn-primary mx-auto text-sm">
            ورود مستقیم به پنل
            <ArrowLeft size={16} />
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 pb-12 pt-8 sm:pt-14">
      <section className="card overflow-hidden !p-0">
        <div className="flex items-center justify-between gap-5 bg-ink px-6 py-8 text-white sm:px-10">
          <div>
            <h1 className="text-2xl font-black sm:text-3xl">پنل همکاران هومنتال</h1>
            <p className="mt-2 text-sm leading-6 text-primary-100">ورود نصاب‌ها، فروشندگان و مدیران</p>
          </div>
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full border border-primary/60 bg-primary-900 text-gold ring-8 ring-primary/10">
            <RadioTower size={32} strokeWidth={1.5} />
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 p-6 sm:px-10">
          <p className="max-w-xs text-sm leading-7 text-slate-600">با شماره همراه ثبت‌شده وارد شوید تا میز کار شما باز شود.</p>
          <button type="button" onClick={() => setAuthOpen(true)} className="btn-gold rounded-full text-sm">
            ورود با شماره همراه <ArrowLeft size={16} />
          </button>
        </div>
      </section>

      <footer className="text-center text-xs text-slate-500">
        مشتری هومنتال هستید؟{' '}
        <a
          href={CUSTOMER_URL}
          className="inline-flex items-center gap-1 font-bold text-primary-700 hover:underline"
        >
          ورود به سامانه مشتریان هومنتال
          <ExternalLink size={12} />
        </a>
      </footer>

      {authOpen ? <AuthModal onDone={() => setAuthOpen(false)} /> : null}
    </main>
  );
}
