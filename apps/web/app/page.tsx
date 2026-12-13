'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { homeForUser } from '@/lib/routing';

export default function HomePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else router.replace(user.mustChangePassword ? '/change-password' : homeForUser(user));
  }, [user, loading, router]);
  return <main className="full-loader"><span className="loader-dot" />Preparing your FUELVERSE workspace</main>;
}
