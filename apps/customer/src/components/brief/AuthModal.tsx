'use client';

import { OtpDialog } from '@homental/ui/otp';
import { useAuthStore } from '@/store/auth.store';

export function AuthModal({ onDone }: { onDone: () => void }) {
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const verifyOtp = useAuthStore((s) => s.verifyOtp);
  return <OtpDialog requestOtp={requestOtp} verifyOtp={verifyOtp} onDone={onDone} />;
}
