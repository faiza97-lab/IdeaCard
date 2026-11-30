import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  evaluatePasswordStrength,
  isFirebaseConfigured,
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../../services/authService';
import { User } from '../../types/ideacard';

interface AuthViewProps {
  initialMode: 'login' | 'register';
  pendingJoinCode?: string;
  onBack: () => void;
  onAuthenticated: (user: User) => void;
  onEnterGuest: () => void;
}

export function AuthView({
  initialMode,
  pendingJoinCode = '',
  onBack,
  onAuthenticated,
  onEnterGuest,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const strength = evaluatePasswordStrength(password);

  async function handleGoogleLogin() {
    setError('');
    setSuccessMsg('');
    setGoogleLoading(true);
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    if ('error' in res) {
      setError(res.error);
      return;
    }
    onAuthenticated(res.user);
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    const res = await signInWithEmail({ email, password });
    setLoading(false);
    if ('error' in res) {
      setError(res.error);
      return;
    }
    onAuthenticated(res.user);
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password belum cocok.');
      return;
    }
    setLoading(true);
    const res = await registerWithEmail({ email, password, displayName });
    setLoading(false);
    if ('error' in res) {
      setError(res.error);
      return;
    }
    onAuthenticated(res.user);
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    const res = await sendPasswordReset(email);
    setLoading(false);
    if ('error' in res) {
      setError(res.error);
      return;
    }
    setSuccessMsg(
      'Tautan reset password telah dikirim ke emailmu. Periksa kotak masuk atau folder spam.'
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </button>
          <button
            type="button"
            onClick={onEnterGuest}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            Coba sebagai Tamu
          </button>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-bold">Konfigurasi Firebase belum terpasang</p>
              <p className="mt-0.5">
                Isi variabel <code className="font-mono font-semibold">VITE_FIREBASE_*</code> dari
                Firebase Console agar fitur masuk Google, Email, dan sinkronisasi real-time aktif.
                Sementara itu kamu masih dapat mencoba pratinjau lewat tombol{' '}
                <strong>Coba sebagai Tamu</strong>.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Panel Masuk Google + Email & Password */}
          <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {pendingJoinCode && (
              <div className="mb-5 rounded-2xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200">
                Kamu sedang menuju undangan ruang (
                <code className="font-mono font-bold">{pendingJoinCode}</code>). Masuk atau buat
                akun agar otomatis terhubung ke ruang tersebut.
              </div>
            )}

            <div>
              <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                {mode === 'login' && 'Masuk ke IdeaCard'}
                {mode === 'register' && 'Buat Akun Baru'}
                {mode === 'reset' && 'Reset Password'}
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Terhubung langsung ke server agar ruang, kode gabung, dan kartu ide tersinkronisasi real-time.
              </p>
            </div>

            {/* Tombol Besar Masuk dengan Google */}
            <button
              type="button"
              disabled={googleLoading || loading || !isFirebaseConfigured}
              onClick={handleGoogleLogin}
              className="mt-6 flex min-h-[50px] w-full items-center justify-center gap-3 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-extrabold text-slate-800 shadow-xs hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              {googleLoading ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-xs font-bold text-slate-400">atau masuk dengan Email</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'login' || mode === 'reset'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Masuk dengan Email
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Daftar Email Baru
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                <Check className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form
              onSubmit={
                mode === 'login'
                  ? handleLoginSubmit
                  : mode === 'register'
                  ? handleRegisterSubmit
                  : handleResetSubmit
              }
              className="mt-5 space-y-4"
            >
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contoh: nadia@sekolah.sch.id"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Nama Tampilan <span className="font-normal text-slate-400">(dapat diubah kapan saja)</span>
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="contoh: Nadia Kusuma"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setError('');
                          setSuccessMsg('');
                        }}
                        className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                      >
                        Lupa password?
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1.5">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 8 : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 pr-11 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {mode === 'register' && password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="flex gap-1.5">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              strength.score >= level
                                ? strength.score <= 1
                                  ? 'bg-rose-500'
                                  : strength.score === 2
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                                : 'bg-slate-200 dark:bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Kekuatan:{' '}
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {strength.label}
                        </span>{' '}
                        — {strength.hint}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Ulangi Password
                  </label>
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang password"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              {mode === 'reset' && (
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Kami akan mengirim tautan atur ulang password ke email di atas.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                      setSuccessMsg('');
                    }}
                    className="font-bold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer shrink-0 ml-2"
                  >
                    Kembali masuk
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading || !isFirebaseConfigured}
                className="w-full min-h-[48px] rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading
                  ? 'Memproses...'
                  : mode === 'login'
                  ? 'Masuk dengan Email'
                  : mode === 'register'
                  ? 'Buat Akun Baru'
                  : 'Kirim Tautan Reset Password'}
              </button>
            </form>
          </div>

          {/* Panel Informasi Privasi & Mode Tamu */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Privasi &amp; Keamanan Akun
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Saat kamu mengirim kartu ide dengan mode <strong>Anonim</strong>, identitas akunmu
                tidak disertakan pada kartu publik. Data hanya disimpan di brankas khusus Admin untuk
                keperluan peninjauan laporan pelanggaran.
              </p>

              <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  Setelah masuk, kamu bisa membuat ruang baru atau langsung bergabung dengan{' '}
                  <strong>kode ruang / tautan undangan</strong> dari admin kelompokmu.
                </span>
              </div>

              <div className="flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Autentikasi dan penyimpanan dikelola secara real-time oleh Firebase.</span>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Ingin melihat contoh dulu?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Jelajahi Dashboard Publik contoh (OSIS SMA Nusantara) dalam mode baca saja tanpa perlu
                masuk akun.
              </p>
              <button
                type="button"
                onClick={onEnterGuest}
                className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300 transition-colors cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                Coba sebagai Tamu
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
