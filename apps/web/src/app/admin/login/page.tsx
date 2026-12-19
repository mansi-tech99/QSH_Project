'use client';

import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { AuthUser, useAuthStore } from '@/stores/auth-store';

export default function AdminLoginPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [sandboxOtp, setSandboxOtp] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{
        mfaRequired: boolean;
        mfaChallengeToken?: string;
        otpDelivery?: { sandboxOtp?: string };
        user?: AuthUser;
      }>('/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        setSandboxOtp(res.otpDelivery?.sandboxOtp);
        toast.info('Multi-factor verification required');
      } else if (res.user) {
        setUser(res.user);
        toast.success('Admin session authenticated');
        router.push('/admin/dashboard');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Admin login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/auth/admin/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ mfaChallengeToken, code: mfaCode }),
      });
      setUser(res.user);
      toast.success('MFA verified. Welcome to QSH Admin.');
      router.push('/admin/dashboard');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Invalid MFA code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            QSH
          </div>
          <div>
            <p className="font-display text-base font-bold">QSH Store Console</p>
            <p className="text-xs text-muted-foreground">Quick Solution Hub LLP</p>
          </div>
        </div>
        <ThemeToggle />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            {mfaChallengeToken ? <ShieldCheck className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
          </div>
          <CardTitle className="text-xl">
            {mfaChallengeToken ? 'Two-Factor Authentication' : 'Administrator Sign In'}
          </CardTitle>
          <CardDescription>
            {mfaChallengeToken
              ? 'Enter your authenticator TOTP code or 6-digit MFA verification OTP.'
              : 'Restricted access. All admin actions are logged in the security audit trail.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!mfaChallengeToken ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Admin Email</label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@quicksolutionhub.in"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Password</label>
                <PasswordInput
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
              <Button type="submit" variant="accent" className="w-full" isLoading={loading}>
                Continue to MFA
              </Button>
            </form>
          ) : (
            <form onSubmit={handleMfaVerify} className="space-y-4">
              {sandboxOtp && (
                <div className="rounded-lg bg-sky-500/10 p-3 text-xs text-sky-700 dark:text-sky-300">
                  Sandbox MFA OTP: <strong className="font-mono">{sandboxOtp}</strong>
                </div>
              )}
              <Input
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="000000"
                maxLength={6}
                className="text-center font-mono text-lg tracking-widest"
                required
              />
              <Button type="submit" variant="accent" className="w-full" isLoading={loading}>
                Verify & Enter Console
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
