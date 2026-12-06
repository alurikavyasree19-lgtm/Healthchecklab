import { Check, Copy, Eye, EyeOff, KeyRound, Shield } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { User } from '../types';

function CustomerAuthCard({
  initialMode,
  redirectAfter = '/dashboard',
}: {
  initialMode: 'login' | 'register';
  redirectAfter?: string;
}) {
  const { navigate, loginSession, showToast } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [offerRegisterSwitch, setOfferRegisterSwitch] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setOfferRegisterSwitch(false);
  }, [initialMode]);

  const switchMode = (nextMode: 'login' | 'register', carryCredentials = false) => {
    setMode(nextMode);
    setError('');
    setOfferRegisterSwitch(false);
    if (carryCredentials && nextMode === 'register') {
      setConfirmPassword(password);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOfferRegisterSwitch(false);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });
      loginSession(res.token, res.user);
      showToast(`Signed in as ${res.user.name}.`, 'success');
      navigate(res.user.role === 'admin' ? '/admin' : res.user.role === 'doctor' ? '/doctor' : redirectAfter);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setError(msg);
      if (email.trim() && msg.toLowerCase().includes('invalid email or password')) {
        setOfferRegisterSwitch(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOfferRegisterSwitch(false);

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
        }),
      });
      loginSession(res.token, res.user);
      showToast('Account created and signed in.', 'success');
      navigate(redirectAfter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="relative min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-8 overflow-hidden bg-[#0F172A]">
      <img
        src={ASSET_PATHS.authBackdrop}
        alt="Modern hospital diagnostic reception atrium"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0F172A]/80 via-[#1E293B]/68 to-[#0F172A]/78 backdrop-blur-[2px]"
      />
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/60 bg-white/95 backdrop-blur-md p-6 sm:p-7 space-y-5 shadow-2xl"
      >
        <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'login' ? 'bg-white text-[#263238] shadow-xs' : 'text-slate-600 hover:text-[#263238]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode('register', Boolean(email || password))}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'register' ? 'bg-white text-[#263238] shadow-xs' : 'text-slate-600 hover:text-[#263238]'
            }`}
          >
            Create Account
          </button>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-[#263238]">
            {mode === 'login' ? 'Sign in to HealthCheck Labs' : 'Create your own account'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {mode === 'login'
              ? 'Access your personal tests, health packages, bookings, notifications, and profile.'
              : 'Choose your own email address and password to manage your personal tests and bookings.'}
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800 space-y-2">
            <p>{error}</p>
            {offerRegisterSwitch && mode === 'login' && (
              <button
                type="button"
                onClick={() => switchMode('register', true)}
                className="inline-flex items-center font-semibold text-[#E53935] hover:underline"
              >
                New here? Create an account with {email.trim()} →
              </button>
            )}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="login-email">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="login-password">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Remember me (30-day session token)</span>
            </label>

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ y: -1.5, scale: 1.015 }}
              whileTap={{ scale: 0.97 }}
              className="btn-elevated btn-fluctuate w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] disabled:opacity-60 rounded-lg"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </motion.button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="register-email">
                Email Address *
              </label>
              <input
                id="register-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="register-password">
                Create Password *
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choose a password (min 6 characters)"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="register-confirm-password">
                Confirm Password *
              </label>
              <input
                id="register-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="register-name">
                  Full Name (Optional)
                </label>
                <input
                  id="register-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="register-phone">
                  Phone (Optional)
                </label>
                <input
                  id="register-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
            </div>

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ y: -1.5, scale: 1.015 }}
              whileTap={{ scale: 0.97 }}
              className="btn-elevated btn-fluctuate w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] disabled:opacity-60 rounded-lg"
            >
              {loading ? 'Creating account...' : 'Create Account & Sign In'}
            </motion.button>
          </form>
        )}

        <div className="pt-3 border-t border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>{mode === 'login' ? 'New to HealthCheck Labs?' : 'Already have an account?'}</span>
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login', mode === 'login')}
              className="font-semibold text-[#E53935] hover:underline"
            >
              {mode === 'login' ? 'Create Account' : 'Sign In'}
            </button>
          </div>
          <div className="flex items-center justify-center gap-4 pt-0.5">
            <button
              type="button"
              onClick={() => navigate('/doctor/login')}
              className="text-xs font-medium text-slate-600 hover:text-[#263238] underline"
            >
              Doctor Portal
            </button>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => navigate('/admin/login')}
              className="text-xs font-medium text-slate-600 hover:text-[#263238] underline"
            >
              Admin Lab Portal
            </button>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

export function LoginPage({ redirectAfter = '/dashboard' }: { redirectAfter?: string }) {
  return <CustomerAuthCard initialMode="login" redirectAfter={redirectAfter} />;
}

export function RegisterPage() {
  return <CustomerAuthCard initialMode="register" redirectAfter="/dashboard" />;
}

function generateSecureClientPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!';
  const all = upper + lower + digits;
  const pick = (pool: string) => {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return pool[buf[0] % pool.length];
  };
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function AdminLoginPage() {
  const { navigate, loginSession, showToast } = useApp();
  const [statusLoading, setStatusLoading] = useState(true);
  const [claimed, setClaimed] = useState(true);
  const [envConfigured, setEnvConfigured] = useState(false);

  const [name, setName] = useState('Chief Lab Administrator');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPwd, setCopiedPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadPortalStatus = () => {
    setStatusLoading(true);
    setError('');
    apiRequest<{ claimed: boolean; envConfigured: boolean }>('/api/auth/admin/status')
      .then((res) => {
        setClaimed(res.claimed);
        setEnvConfigured(res.envConfigured);
      })
      .catch((err) => {
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        setError(`Unable to verify lab portal status${detail}. Please try again.`);
      })
      .finally(() => setStatusLoading(false));
  };

  useEffect(() => {
    loadPortalStatus();
  }, []);

  const isFirstRunClaim = !claimed && !envConfigured;

  const handleGenerateAdminPassword = () => {
    const pwd = generateSecureClientPassword(12);
    setPassword(pwd);
    setShowPassword(true);
    setCopiedPwd(false);
  };

  const handleCopyPassword = () => {
    if (!password) return;
    navigator.clipboard?.writeText(password).catch(() => {});
    setCopiedPwd(true);
    setTimeout(() => setCopiedPwd(false), 1500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = isFirstRunClaim ? '/api/auth/admin/claim' : '/api/auth/admin/login';
      const payload = isFirstRunClaim ? { name, email, password } : { email, password };
      const res = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      loginSession(res.token, res.user);
      showToast(
        res.user.role === 'doctor'
          ? `Signed in to Doctor Portal as ${res.user.name}.`
          : 'Signed in to HealthCheck Labs Admin Console.',
        'success'
      );
      navigate(res.user.role === 'doctor' ? '/doctor' : '/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="relative min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-8 overflow-hidden bg-[#0F172A]">
      <img
        src={ASSET_PATHS.adminBackdrop}
        alt="HealthCheck Labs automated pathology control laboratory"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0F172A]/85 via-[#1E293B]/75 to-[#0F172A]/82 backdrop-blur-[2px]"
      />
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/60 bg-white/95 backdrop-blur-md p-6 sm:p-7 space-y-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[#263238] text-white shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#263238]">
              {isFirstRunClaim ? 'Initial Lab Admin Setup' : 'Lab Admin & Doctor Portal'}
            </h1>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {isFirstRunClaim
                ? 'First-time setup: enter any Admin email and choose or generate a strong password (min 8 characters) to unlock the Admin Lab Portal.'
                : 'Sign in with your Lab Administrator account or a Doctor login generated in Doctors & Dispatches.'}
            </p>
          </div>
        </div>

        {!statusLoading && (
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
            {isFirstRunClaim ? (
              <>
                <p className="font-semibold text-[#263238]">How Admin &amp; Doctor logins work:</p>
                <p className="mt-1">
                  1. Create your Administrator email and password below (saved securely in SQLite).
                  <br />
                  2. Inside the Admin Console, open <span className="font-semibold">Doctors &amp; Dispatches</span> to generate random passwords for all lab doctors and verify patient sample dispatches.
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold text-[#263238]">Admin &amp; Doctor Access</p>
                <p className="mt-1">
                  Lab Admins manage bookings, doctors, reports, and pricing. Doctors see their assigned patient sample dispatches in real time.
                </p>
              </>
            )}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800 flex items-center justify-between gap-2">
            <span>{error}</span>
            {error.includes('Unable to verify lab portal status') && (
              <button
                type="button"
                onClick={loadPortalStatus}
                className="shrink-0 px-2.5 py-1 rounded bg-white border border-red-200 text-red-800 font-semibold hover:bg-red-100 transition-colors"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {statusLoading ? (
          <div className="h-40 rounded-lg bg-slate-50 animate-pulse" />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {isFirstRunClaim && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="admin-name">
                  Administrator Name
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="admin-email">
                {isFirstRunClaim ? 'Create Admin Email *' : 'Admin or Doctor Email *'}
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isFirstRunClaim ? 'admin@yourlab.com' : 'admin@... or rajesh.rao@healthcheck.com'}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="admin-password">
                  {isFirstRunClaim ? 'Create Admin Password (min 8 chars) *' : 'Password *'}
                </label>
                {isFirstRunClaim && (
                  <button
                    type="button"
                    onClick={handleGenerateAdminPassword}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E53935] hover:text-[#C62828]"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Generate Random Password</span>
                  </button>
                )}
              </div>
              <div className="relative flex items-center gap-1.5">
                <div className="relative flex-1">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isFirstRunClaim ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isFirstRunClaim ? 'Minimum 8 characters' : 'Enter password'}
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {isFirstRunClaim && password && (
                  <button
                    type="button"
                    onClick={handleCopyPassword}
                    className="inline-flex items-center gap-1 px-2.5 py-2.5 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg shrink-0"
                    title="Copy generated password"
                  >
                    {copiedPwd ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPwd ? 'Copied' : 'Copy'}</span>
                  </button>
                )}
              </div>
            </div>

            <motion.button
              type="submit"
              disabled={submitting}
              whileHover={{ y: -1.5, scale: 1.015 }}
              whileTap={{ scale: 0.97 }}
              className="btn-elevated w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#263238] to-[#37474F] disabled:opacity-60 rounded-lg"
            >
              {submitting
                ? 'Verifying...'
                : isFirstRunClaim
                ? 'Create Admin Account & Open Portal'
                : 'Sign In to Lab Portal'}
            </motion.button>
          </form>
        )}

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => navigate('/doctor/login')}
            className="font-medium text-slate-600 hover:text-[#263238] underline"
          >
            Doctor Portal Sign In
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="font-medium text-slate-600 hover:text-[#263238] underline"
          >
            Customer Login
          </button>
        </div>
      </motion.div>
    </section>
  );
}
