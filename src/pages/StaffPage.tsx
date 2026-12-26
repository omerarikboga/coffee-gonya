import { FormEvent, useState } from 'react';
import {
  CalendarDays,
  Eye,
  LogOut,
  ShieldAlert,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CoffeeLogo } from '../components/CoffeeLogo';
import { AdminOrdersTab, AdminReservationsTab } from './admin/AdminOperationsTab';

type StaffTab = 'orders' | 'reservations';

const STAFF_TABS: Array<{ key: StaffTab; label: string; icon: typeof ShoppingBag; hint: string }> = [
  {
    key: 'orders',
    label: 'Siparişler',
    icon: ShoppingBag,
    hint: 'Gelen siparişleri ve içeriklerini görüntüleyin.',
  },
  {
    key: 'reservations',
    label: 'Rezervasyonlar',
    icon: CalendarDays,
    hint: 'Masa rezervasyonlarını ve misafir bilgilerini görüntüleyin.',
  },
];

export function StaffPage() {
  const { principal, authReady, setSession, logout, navigate, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<StaffTab>('orders');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/personel');
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Kullanıcı adı veya şifre hatalı.');
        return;
      }
      if (data.admin?.role !== 'staff') {
        setError('Bu ekran yalnızca kafe personeli içindir. Yönetici hesabınızla /admin adresinden giriş yapın.');
        return;
      }
      setSession(data.token, { kind: 'admin', ...data.admin, role: 'staff' });
      setPassword('');
      showToast('Personel paneline giriş yapıldı.');
    } catch {
      setError('Bağlantı hatası.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F3EC] text-sm text-[#5C5149]">
        Yükleniyor...
      </div>
    );
  }

  // Yönetici oturumu açıkken personel giriş ekranı gösterilmez
  if (principal?.role === 'admin') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F3EC] px-4 py-12">
        <button type="button" onClick={() => navigate('/')} className="mb-8">
          <CoffeeLogo />
        </button>

        <div className="w-full max-w-md rounded-2xl bg-[#EFE8DC] p-8 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3B2418] text-[#F7F3EC]">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <p className="mt-4 text-xs font-medium tracking-wider text-[#795548]">Personel Girişi</p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[#3B2418]">
            Yönetici oturumu açık
          </h1>
          <p className="mt-2 text-sm text-[#5C5149]">
            Şu anda <span className="font-medium text-[#3B2418]">{principal.fullName}</span> hesabıyla
            yönetim paneline giriş yapılmış. Personel paneline giriş yapmak için önce çıkış yapın.
          </p>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="h-11 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548]"
            >
              Yönetim Paneline Git
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="h-11 w-full rounded-xl border border-[#3B2418]/25 bg-white text-sm font-medium text-[#3B2418] hover:bg-[#F7F3EC]"
            >
              Çıkış Yap
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Personel oturumu yoksa ayrı personel giriş ekranı gösterilir
  if (principal?.role !== 'staff') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#EFE8DC] px-4 py-12">
        <button type="button" onClick={() => navigate('/')} className="mb-8">
          <CoffeeLogo />
        </button>

        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C89B5C]/20 text-[#3B2418]">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <p className="mt-4 text-xs font-medium tracking-wider text-[#795548]">Coffee Gonya</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3B2418]">Personel Girişi</h1>
          <p className="mt-2 text-sm text-[#5C5149]">
            Kafe personeli hesabınızla giriş yapın. Personel panelinde yalnızca siparişleri ve
            rezervasyonları görüntüleyebilirsiniz.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="staff-login-user" className="block text-sm font-medium text-[#3B2418]">
                Kullanıcı Adı
              </label>
              <input
                id="staff-login-user"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-[#F7F3EC] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="staff-login-pw" className="block text-sm font-medium text-[#3B2418]">
                Şifre
              </label>
              <input
                id="staff-login-pw"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-[#F7F3EC] px-3.5 text-sm"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="h-11 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
            >
              {submitting ? 'Giriş yapılıyor...' : 'Personel Girişi Yap'}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-[#E8DCCB] pt-4 text-xs">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-[#795548] hover:text-[#3B2418]"
            >
              Siteye Dön
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="font-medium text-[#795548] hover:text-[#3B2418]"
            >
              Yönetici Girişi
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentTab = STAFF_TABS.find((t) => t.key === activeTab) ?? STAFF_TABS[0];
  const CurrentIcon = currentTab.icon;

  return (
    <div className="min-h-screen bg-[#F7F3EC]">
      {/* Personel paneline özel üst çubuk */}
      <header className="bg-[#3B2418] text-[#E8DCCB]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => navigate('/')}>
              <CoffeeLogo inverted />
            </button>
            <span className="rounded-full bg-[#C89B5C] px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#26160E]">
              Personel Paneli
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E8DCCB]/25 px-3.5 text-xs font-medium text-[#E8DCCB] hover:bg-[#F7F3EC]/10"
            >
              <Eye className="h-3.5 w-3.5" />
              Siteyi Görüntüle
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C89B5C] px-3.5 text-xs font-semibold text-[#26160E] hover:bg-[#D8AD6E]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Çıkış Yap
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
        {/* Personel bilgisi ve sekmeler */}
        <div className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium tracking-wider text-[#795548]">
                Merhaba, {principal.fullName}
              </p>
              <h1 className="mt-0.5 font-display text-2xl font-semibold text-[#3B2418] sm:text-3xl">
                {currentTab.label}
              </h1>
            </div>
            <p className="mt-1 text-xs text-[#5C5149] sm:mt-0">
              Personel hesabı: görüntüleme yetkisi
            </p>
          </div>

          <p className="mt-2 text-sm text-[#5C5149]">{currentTab.hint}</p>

          <nav
            aria-label="Personel menüsü"
            className="mt-5 grid grid-cols-1 gap-2.5 border-t border-[#E8DCCB] pt-5 sm:grid-cols-2"
          >
            {STAFF_TABS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(item.key)}
                  className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-sm font-semibold transition-colors ${
                    active
                      ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                      : 'border-[#E8DCCB] bg-[#F7F3EC] text-[#3B2418] hover:border-[#C89B5C] hover:bg-[#EFE8DC]'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      active ? 'bg-[#C89B5C] text-[#26160E]' : 'bg-white text-[#795548]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>
                    {item.label}
                    <span
                      className={`mt-0.5 block text-[11px] font-normal ${
                        active ? 'text-[#E8DCCB]/80' : 'text-[#795548]'
                      }`}
                    >
                      {item.key === 'orders' ? 'Siparişleri görüntüle' : 'Rezervasyonları görüntüle'}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Salt okunur içerik */}
        <section className="mt-6" aria-label={currentTab.label}>
          <div className="mb-4 flex items-center gap-2 text-sm font-medium text-[#3B2418]">
            <CurrentIcon className="h-4 w-4 text-[#C89B5C]" />
            {currentTab.label}
          </div>
          {activeTab === 'orders' ? <AdminOrdersTab /> : <AdminReservationsTab />}
        </section>
      </div>
    </div>
  );
}
