'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiRequest, ApiError } from '@/lib/api-client';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sandboxHint, setSandboxHint] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{ sandboxOtp?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      });
      setSandboxHint(res.sandboxOtp);
      setStep('reset');
      toast.success('Reset code sent if an account matches.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, code, newPassword }),
      });
      toast.success('Password reset successful! Please sign in.');
      router.push('/login');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Reset your password</CardTitle>
          <CardDescription>
            {step === 'request'
              ? 'Enter your registered email or mobile number to receive a 6-digit reset OTP.'
              : 'Enter the 6-digit OTP and choose a strong new password.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {step === 'request' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <Input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Email or mobile number"
                required
              />
              <Button type="submit" variant="accent" className="w-full" isLoading={loading}>
                Send Reset Code
              </Button>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              {sandboxHint && (
                <div className="rounded-lg bg-sky-500/10 p-3 text-xs text-sky-700 dark:text-sky-300">
                  Sandbox Reset OTP: <strong className="font-mono">{sandboxHint}</strong>
                </div>
              )}
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="6-digit OTP"
                maxLength={6}
                required
              />
              <PasswordInput
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New strong password"
                required
              />
              <Button type="submit" variant="accent" className="w-full" isLoading={loading}>
                Reset Password
              </Button>
            </form>
          )}
          <div className="mt-4 text-center text-sm">
            <Link href="/login" className="text-sky-600 hover:underline dark:text-sky-400">
              Back to Sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
