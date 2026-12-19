'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { AuthUser, useAuthStore } from '@/stores/auth-store';

const schema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or mobile number'),
  password: z.string().min(1, 'Password is required'),
});

type FormValues = z.infer<typeof schema>;

export default function CustomerLoginPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [serverError, setServerError] = useState<string | null>(null);
  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sandboxOtp, setSandboxOtp] = useState<string | undefined>();
  const [otpBusy, setOtpBusy] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setUser(res.user);
      toast.success(`Welcome back, ${res.user.fullName}`);
      router.push(res.user.userType === 'ADMIN' ? '/admin/dashboard' : '/');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in right now';
      setServerError(msg);
      toast.error(msg);
    }
  };

  const sendLoginOtp = async () => {
    setServerError(null);
    setOtpBusy(true);
    try {
      const res = await apiRequest<{
        identifier: string;
        sandboxOtp?: string;
      }>('/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ identifier: otpIdentifier, purpose: 'LOGIN' }),
      });
      setOtpIdentifier(res.identifier);
      setSandboxOtp(res.sandboxOtp);
      setOtpSent(true);
      setOtpCode('');
      toast.success('If an active account matches, a sign-in code has been sent.');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to send a sign-in code';
      setServerError(msg);
      toast.error(msg);
    } finally {
      setOtpBusy(false);
    }
  };

  const verifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setOtpBusy(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          identifier: otpIdentifier,
          code: otpCode,
          purpose: 'LOGIN',
        }),
      });
      setUser(res.user);
      toast.success(`Welcome back, ${res.user.fullName}`);
      router.push('/');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to verify the sign-in code';
      setServerError(msg);
      toast.error(msg);
    } finally {
      setOtpBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-16">
      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl">Sign in to QSH Store</CardTitle>
          <CardDescription>
            Access your orders, wishlist, and saved delivery addresses.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4 grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={mode === 'password' ? 'accent' : 'outline'}
              onClick={() => {
                setMode('password');
                setServerError(null);
              }}
            >
              Password
            </Button>
            <Button
              type="button"
              variant={mode === 'otp' ? 'accent' : 'outline'}
              onClick={() => {
                setMode('otp');
                setServerError(null);
              }}
            >
              Sign in with OTP
            </Button>
          </div>

          {serverError && (
            <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
              {serverError}
            </div>
          )}

          {mode === 'password' ? (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="identifier">
                  Email or Mobile Number
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="identifier"
                    placeholder="name@example.com or 9876543210"
                    className="pl-9"
                    {...register('identifier')}
                  />
                </div>
                {errors.identifier && (
                  <p className="text-xs text-rose-500">{errors.identifier.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium" htmlFor="password">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <PasswordInput
                    id="password"
                    placeholder="••••••••"
                    className="pl-9"
                    {...register('password')}
                  />
                </div>
                {errors.password && (
                  <p className="text-xs text-rose-500">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" variant="accent" className="w-full" isLoading={isSubmitting}>
                Sign In
              </Button>
            </form>
          ) : (
            <form onSubmit={verifyLoginOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="otp-identifier">
                  Email or Mobile Number
                </label>
                <Input
                  id="otp-identifier"
                  value={otpIdentifier}
                  onChange={(event) => {
                    setOtpIdentifier(event.target.value);
                    setOtpSent(false);
                    setSandboxOtp(undefined);
                  }}
                  placeholder="name@example.com or 9876543210"
                  autoComplete="username"
                />
              </div>
              {otpSent && (
                <>
                  {sandboxOtp && (
                    <p className="rounded-lg bg-sky-500/10 p-3 text-xs text-sky-700 dark:text-sky-300">
                      Sandbox OTP preview (development): <strong>{sandboxOtp}</strong>
                    </p>
                  )}
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium" htmlFor="login-otp">
                      6-digit verification code
                    </label>
                    <Input
                      id="login-otp"
                      value={otpCode}
                      onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                  </div>
                </>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  isLoading={otpBusy}
                  disabled={otpIdentifier.trim().length < 5 || otpBusy}
                  onClick={sendLoginOtp}
                >
                  {otpSent ? 'Resend code' : 'Send code'}
                </Button>
                {otpSent && (
                  <Button
                    type="submit"
                    variant="accent"
                    className="w-full"
                    isLoading={otpBusy}
                    disabled={otpCode.length !== 6 || otpBusy}
                  >
                    Verify & Sign In
                  </Button>
                )}
              </div>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            New to QSH Store?{' '}
            <Link href="/register" className="font-medium text-sky-600 hover:underline dark:text-sky-400">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
