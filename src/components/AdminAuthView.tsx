import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Shield } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AuthStateResponse } from '../shared/types';
import { AlHudaLogo } from './AlHudaLogo';

interface AdminAuthViewProps {
  onAuthenticated: (token: string, email: string) => void;
  onBackHome: () => void;
}

export function AdminAuthView({ onAuthenticated, onBackHome }: AdminAuthViewProps) {
  const [authState, setAuthState] = useState<AuthStateResponse | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<AuthStateResponse>('/api/auth/state')
      .then((res) => {
        setAuthState(res);
        setEmail(res.suggestedAdminEmail || '');
      })
      .catch(() => {
        setError('সার্ভারের সাথে সংযোগ করা যায়নি।');
      })
      .finally(() => setLoading(false));
  }, []);

  const isFirstRunClaim =
    authState && !authState.adminClaimed && !authState.adminEnvConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isFirstRunClaim) {
        const res = await apiRequest<{ token: string; admin: { email: string } }>(
          '/api/admin/auth/claim',
          {
            method: 'POST',
            body: JSON.stringify({ email, password, confirmPassword }),
          }
        );
        onAuthenticated(res.token, res.admin.email);
      } else {
        const res = await apiRequest<{ token: string; admin: { email: string } }>(
          '/api/admin/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          }
        );
        onAuthenticated(res.token, res.admin.email);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'প্রবেশ করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] flex flex-col">
      <header className="border-b border-[#E4DED2] bg-[#F7F5F0]">
        <div className="max-w-5xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#3E3A34] hover:text-[#0F3D2E] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            হোম পেজে ফিরে যান
          </button>
          <AlHudaLogo variant="dark" compact />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md bg-white border border-[#E4DED2] rounded-lg p-7 md:p-9 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-[#0F3D2E]/8 text-[#0F3D2E] flex items-center justify-center mx-auto">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="font-bn-serif text-2xl font-semibold text-[#181816]">
              {isFirstRunClaim ? 'প্রথমবার অ্যাডমিন অ্যাকাউন্ট সেটআপ' : 'অ্যাডমিন লগইন'}
            </h1>
            <p className="text-sm text-[#5C5850] leading-relaxed">
              {isFirstRunClaim
                ? 'AL-HUDA ড্যাশবোর্ড সুরক্ষিত করতে আপনার অ্যাডমিন ইমেইল ও একটি শক্তিশালী পাসওয়ার্ড নির্ধারণ করুন। এটি একবার সেট হলে পুনরায় খোলা যাবে না।'
                : '৮টি বিভাগের কনটেন্ট, ডিজাইন এবং শেয়ার্ড চ্যাট পাসওয়ার্ড নিয়ন্ত্রণের জন্য লগইন করুন।'}
            </p>
          </div>

          {loading ? (
            <div className="text-center py-6 text-sm text-[#6B665C]">লোড হচ্ছে...</div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#3E3A34] mb-1.5">
                  অ্যাডমিন ইমেইল
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-[#DCD5C7] rounded-md bg-white text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/30 focus:border-[#0F3D2E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3E3A34] mb-1.5">
                  পাসওয়ার্ড {isFirstRunClaim ? '(কমপক্ষে ৮ অক্ষর)' : ''}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={isFirstRunClaim ? 8 : 1}
                    autoComplete="off"
                    className="w-full pl-3.5 pr-11 py-2.5 text-sm border border-[#DCD5C7] rounded-md bg-white text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/30 focus:border-[#0F3D2E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C5850] hover:text-[#181816] cursor-pointer"
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isFirstRunClaim && (
                <div>
                  <label className="block text-xs font-semibold text-[#3E3A34] mb-1.5">
                    পাসওয়ার্ড নিশ্চিত করুন
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#DCD5C7] rounded-md bg-white text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/30 focus:border-[#0F3D2E]"
                  />
                </div>
              )}

              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-md bg-[#0F3D2E] text-[#F7F5F0] text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                {submitting
                  ? 'প্রক্রিয়াকরণ হচ্ছে...'
                  : isFirstRunClaim
                  ? 'অ্যাডমিন অ্যাকাউন্ট তৈরি ও প্রবেশ করুন'
                  : 'লগইন করুন'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
