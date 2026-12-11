import { useState, type FormEvent } from 'react';
import { ArrowRight, Film, KeyRound, Loader2, Mail, Lock, User } from 'lucide-react';
import { extractApiError, login, resendOtp, setAuthToken, signup, verifyOtp } from '../api/client';
import type { AuthUser } from '../types/video';

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void;
}

const BG_VIDEO_URL =
  'https://wan21-video-worker.chandruchandru9045.workers.dev/api/media/videos/2be26a23-b959-4898-b183-26cb73e71ee0.mp4';

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'otp'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await login({ email, password });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      const msg = extractApiError(err);
      if (msg.toLowerCase().includes('verify your email')) {
        setMode('otp');
        setInfo('Enter the 6-digit verification code sent to your email, or resend a new code.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signup({ name, email, password });
      setMode('otp');
      setInfo(`We sent a 6-digit verification code to ${email}.`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await verifyOtp({ email, otp });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await resendOtp(email);
      setInfo(`A new verification code was sent to ${email}.`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#07080c] p-4">
      {/* Realistic 3D Looping Background Video (Muted & Dimmed so form stays crisp) */}
      <video
        autoPlay
        muted
        loop
        playsInline
        poster="/studio-hero.jpg"
        className="pointer-events-none fixed inset-0 h-full w-full scale-105 object-cover opacity-45"
      >
        <source src={BG_VIDEO_URL} type="video/mp4" />
      </video>

      {/* Soft protective dark-glass scrim so video never disturbs the form */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/75 via-black/65 to-black/85 backdrop-blur-[4px]" />

      {/* Centered Auth Card */}
      <div className="studio-panel relative z-10 w-full max-w-md rounded-2xl p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-950 shadow-lg">
            <Film className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">Chandru Video Studio</h1>
            <p className="text-xs text-zinc-400">
              {mode === 'login'
                ? 'Sign in to your video workspace'
                : mode === 'signup'
                  ? 'Create your free studio account'
                  : 'Verify your Gmail address'}
            </p>
          </div>
        </div>

        {mode !== 'otp' && (
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setInfo(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'signup' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {info}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Email</label>
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3">
                <Mail className="h-4 w-4 text-zinc-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  required
                  className="min-h-[42px] w-full bg-transparent text-sm text-white placeholder-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Password</label>
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3">
                <Lock className="h-4 w-4 text-zinc-500" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="min-h-[42px] w-full bg-transparent text-sm text-white placeholder-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign In'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Full Name</label>
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3">
                <User className="h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Chandru"
                  required
                  minLength={2}
                  className="min-h-[42px] w-full bg-transparent text-sm text-white placeholder-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Email</label>
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3">
                <Mail className="h-4 w-4 text-zinc-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  required
                  className="min-h-[42px] w-full bg-transparent text-sm text-white placeholder-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Password</label>
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3">
                <Lock className="h-4 w-4 text-zinc-500" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  required
                  minLength={6}
                  className="min-h-[42px] w-full bg-transparent text-sm text-white placeholder-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Account & Send OTP'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        )}

        {mode === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                6-Digit Verification Code
              </label>
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3">
                <KeyRound className="h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  required
                  maxLength={6}
                  className="min-h-[42px] w-full bg-transparent font-mono text-base tracking-[0.35em] text-white placeholder-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify & Enter Studio'}
            </button>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={loading}
                className="text-blue-400 hover:underline"
              >
                Resend Code
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-zinc-400 hover:text-zinc-200"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
