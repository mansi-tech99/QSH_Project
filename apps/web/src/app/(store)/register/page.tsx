'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@qsh/shared';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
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

type FormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [verificationChannel, setVerificationChannel] = useState<'email' | 'mobile'>('mobile');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpPurpose, setOtpPurpose] = useState('MOBILE_VERIFICATION');
  const [sandboxOtpHint, setSandboxOtpHint] = useState<string | undefined>();
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(registerSchema) });

  const onRegister = async (values: FormValues) => {
    try {
      const res = await apiRequest<{
        user: AuthUser;
        otpDelivery?: { sandboxOtp?: string };
        otpIdentifier: string;
        otpPurpose: string;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...values, verificationChannel }),
      });
      setUser(res.user);
      setOtpIdentifier(res.otpIdentifier);
      setOtpPurpose(res.otpPurpose);
      setSandboxOtpHint(res.otpDelivery?.sandboxOtp);
      setStep('otp');
      toast.success(
        `Account created! Verify your ${verificationChannel === 'email' ? 'email' : 'mobile number'} with the 6-digit code.`,
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Registration failed');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    try {
      await apiRequest('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          identifier: otpIdentifier,
          code: otpCode,
          purpose: otpPurpose,
        }),
      });
      toast.success(
        verificationChannel === 'email' ? 'Email verified!' : 'Mobile number verified!',
      );
      router.push('/account');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'OTP verification failed');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">
            {step === 'form'
              ? 'Create your QSH Store account'
              : verificationChannel === 'email'
                ? 'Verify your email'
                : 'Verify your mobile number'}
          </CardTitle>
          <CardDescription>
            {step === 'form'
              ? 'Join Quick Solution Hub LLP for fast checkout and live order tracking.'
              : `Enter the 6-digit verification code sent to ${otpIdentifier}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {step === 'form' ? (
            <form onSubmit={handleSubmit(onRegister)} className="space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium">Full Name</label>
                <Input placeholder="Aarav Mehta" {...register('fullName')} />
                {errors.fullName && (
                  <p className="text-xs text-rose-500">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium">Email Address</label>
                <Input type="email" placeholder="aarav@example.com" {...register('email')} />
                {errors.email && <p className="text-xs text-rose-500">{errors.email.message}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium">Mobile Number (India)</label>
                <Input placeholder="9876543210" {...register('mobile')} />
                {errors.mobile && <p className="text-xs text-rose-500">{errors.mobile.message}</p>}
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Send verification code to</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={verificationChannel === 'email' ? 'accent' : 'outline'}
                    onClick={() => setVerificationChannel('email')}
                  >
                    Email
                  </Button>
                  <Button
                    type="button"
                    variant={verificationChannel === 'mobile' ? 'accent' : 'outline'}
                    onClick={() => setVerificationChannel('mobile')}
                  >
                    Phone
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium">Password</label>
                <PasswordInput
                  placeholder="Min 8 chars, mixed case & symbol"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-xs text-rose-500">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" variant="accent" className="w-full" isLoading={isSubmitting}>
                Create Account
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center gap-2 rounded-lg bg-sky-500/10 p-3 text-xs text-sky-700 dark:text-sky-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {sandboxOtpHint
                    ? `Sandbox OTP preview (dev mode): ${sandboxOtpHint}`
                    : `Please check your ${verificationChannel === 'email' ? 'email inbox' : 'SMS messages'} for your 6-digit code.`}
                </span>
              </div>
              <Input
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="Enter 6-digit OTP"
                maxLength={6}
                className="text-center font-mono text-lg tracking-widest"
              />
              <Button type="submit" variant="accent" className="w-full" isLoading={verifying}>
                <CheckCircle2 className="h-4 w-4" />
                Verify & Continue
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => router.push('/')}
              >
                Skip for now
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already registered?{' '}
            <Link href="/login" className="font-medium text-sky-600 hover:underline dark:text-sky-400">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
