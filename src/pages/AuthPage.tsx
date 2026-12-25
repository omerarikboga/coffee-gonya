import { FormEvent, useState } from 'react';
import { useApp } from '../context/AppContext';
import { signInWithGoogle } from '../lib/firebase';

export function AuthPage() {
  const { navigate, setSession, refreshProfile, showToast } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Giriş başarısız.');
        return;
      }
      setSession(data.token, { kind: 'user', ...data.user });
      showToast(`Hoş geldiniz, ${data.user.fullName}`);
      navigate(data.user.role === 'admin' ? '/admin' : '/hesabim');
    } catch {
      setError('Bağlantı hatası.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== passwordConfirm) {
      setError('Şifreler eşleşmiyor.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, phone, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Kayıt tamamlanamadı.');
        return;
      }
      setSession(data.token, { kind: 'user', ...data.user });
      showToast('Hesabınız oluşturuldu!');
      navigate('/hesabim');
    } catch {
      setError('Bağlantı hatası.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    try {
      const result = await signInWithGoogle();
      const token = await result.user.getIdToken();
      await refreshProfile(token);
      showToast('Google ile giriş yapıldı.');
      navigate('/hesabim');
    } catch {
      setError('Google giriş penceresi kapatıldı veya başarısız oldu.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="rounded-2xl bg-[#EFE8DC]/85 p-8 shadow-sm">
        <p className="text-xs font-medium tracking-wider text-[#795548]">Müşteri Hesabı</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-[#3B2418]">
          {mode === 'login' ? 'Giriş Yap' : 'Kayıt Ol'}
        </h1>

        <div className="mt-5 grid grid-cols-2 rounded-xl bg-[#E8DCCB]/70 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-medium transition-colors ${
              mode === 'login' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
            }`}
          >
            Giriş Yap
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-medium transition-colors ${
              mode === 'register' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
            }`}
          >
            Kayıt Ol
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          className="mt-5 h-11 w-full rounded-xl border border-[#3B2418]/25 bg-white/85 text-sm font-medium text-[#3B2418] transition-colors hover:bg-white"
        >
          Google ile Devam Et
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-[#795548]">
          <span className="h-px flex-1 bg-[#E8DCCB]" />
          <span>veya</span>
          <span className="h-px flex-1 bg-[#E8DCCB]" />
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-id" className="block text-sm font-medium text-[#3B2418]">
                E-posta veya Telefon
              </label>
              <input
                id="login-id"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="login-pw" className="block text-sm font-medium text-[#3B2418]">
                Şifre
              </label>
              <input
                id="login-pw"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="h-11 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
            >
              {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-[#3B2418]">
                Ad Soyad
              </label>
              <input
                id="reg-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium text-[#3B2418]">
                Telefon
              </label>
              <input
                id="reg-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-[#3B2418]">
                E-posta
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-pw" className="block text-sm font-medium text-[#3B2418]">
                Şifre
              </label>
              <input
                id="reg-pw"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-pw2" className="block text-sm font-medium text-[#3B2418]">
                Şifre Tekrarı
              </label>
              <input
                id="reg-pw2"
                type="password"
                required
                minLength={6}
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="h-11 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
            >
              {submitting ? 'Kaydediliyor...' : 'Hesap Oluştur'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
