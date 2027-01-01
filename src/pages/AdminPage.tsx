import { FormEvent, useEffect, useState } from 'react';
import {
  CalendarDays,
  Coffee,
  Gift,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  QrCode,
  Settings,
  ShoppingBag,
  Star,
  Tag,
  UserCog,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { signInWithGoogle } from '../lib/firebase';
import { CoffeeLogo } from '../components/CoffeeLogo';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminMenuTab } from './admin/AdminMenuTab';
import { AdminOrdersTab, AdminReservationsTab } from './admin/AdminOperationsTab';
import { AdminLoyaltyTab } from './admin/AdminLoyaltyTab';
import { AdminCouponsTab } from './admin/AdminCouponsTab';
import { AdminStaffTab } from './admin/AdminStaffTab';
import {
  AdminCustomersTab,
  AdminGalleryTab,
  AdminMessagesTab,
  AdminReviewsTab,
  AdminSettingsTab,
  AdminTablesTab,
} from './admin/AdminContentTab';

type AdminTab =
  | 'dashboard'
  | 'menu'
  | 'orders'
  | 'reservations'
  | 'customers'
  | 'loyalty'
  | 'campaigns'
  | 'staff'
  | 'reviews'
  | 'gallery'
  | 'messages'
  | 'tables'
  | 'settings';

const SIDEBAR_ITEMS: Array<{ key: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', label: 'Özet Panel', icon: LayoutDashboard },
  { key: 'orders', label: 'Siparişler', icon: ShoppingBag },
  { key: 'reservations', label: 'Rezervasyonlar', icon: CalendarDays },
  { key: 'menu', label: 'Ürün & Kategori', icon: Coffee },
  { key: 'customers', label: 'Müşteriler', icon: Users },
  { key: 'loyalty', label: 'Sadakat & Puan', icon: Gift },
  { key: 'campaigns', label: 'Kampanya & Kupon', icon: Tag },
  { key: 'staff', label: 'Personel Girişi', icon: UserCog },
  { key: 'reviews', label: 'Yorumlar', icon: Star },
  { key: 'gallery', label: 'Galeri', icon: ImageIcon },
  { key: 'messages', label: 'Mesajlar', icon: Mail },
  { key: 'tables', label: 'QR Masalar', icon: QrCode },
  { key: 'settings', label: 'Ayarlar & İçerik', icon: Settings },
];

export function AdminPage() {
  const { principal, authReady, setSession, refreshProfile, logout, navigate, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [statusLoaded, setStatusLoaded] = useState(false);

  // Login / setup form state
  const [username, setUsername] = useState('admin');
  const [fullName, setFullName] = useState('Coffee Gonya Yönetici');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/auth/admin/status')
      .then((res) => res.json())
      .then((data) => setNeedsSetup(Boolean(data.needsSetup)))
      .catch(() => {})
      .finally(() => setStatusLoaded(true));
  }, []);

  // Personel hesapları yönetim panelini kullanamaz; kendi paneline yönlendirilir
  useEffect(() => {
    if (authReady && principal?.role === 'staff') {
      navigate('/personel');
    }
  }, [authReady, principal, navigate]);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, fullName, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Kurulum tamamlanamadı.');
        return;
      }
      setSession(data.token, { kind: 'admin', ...data.admin, role: data.admin.role === 'staff' ? 'staff' : 'admin' });
      setNeedsSetup(false);
      showToast('Yönetici hesabı oluşturuldu.');
    } catch {
      setError('Bağlantı hatası.');
    } finally {
      setSubmitting(false);
    }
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
        setError(data.error || 'Giriş bilgileri hatalı.');
        return;
      }
      if (data.admin.role === 'staff') {
        setError('Personel hesapları, /personel adresindeki Personel Girişi ekranından giriş yapmalıdır.');
        return;
      }
      setSession(data.token, { kind: 'admin', ...data.admin, role: 'admin' });
      showToast('Yönetim paneline giriş yapıldı.');
    } catch {
      setError('Bağlantı hatası.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAdmin = async () => {
    setError(null);
    try {
      const cred = await signInWithGoogle();
      const token = await cred.user.getIdToken();
      await refreshProfile(token);
    } catch {
      setError('Google girişi tamamlanamadı.');
    }
  };

  if (!authReady || !statusLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F3EC] text-sm text-[#5C5149]">
        Yükleniyor...
      </div>
    );
  }

  if (principal?.role === 'staff') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F3EC] text-sm text-[#5C5149]">
        Personel paneline yönlendiriliyor...
      </div>
    );
  }

  if (!principal || principal.role !== 'admin') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F3EC] px-4 py-12">
        <button type="button" onClick={() => navigate('/')} className="mb-8">
          <CoffeeLogo />
        </button>

        <div className="w-full max-w-md rounded-2xl bg-[#EFE8DC] p-8 shadow-sm">
          <p className="text-xs font-medium tracking-wider text-[#795548]">Yönetim Paneli</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3B2418]">
            {needsSetup ? 'İlk Yönetici Kurulumu' : 'Yönetici Girişi'}
          </h1>
          <p className="mt-2 text-sm text-[#5C5149]">
            {needsSetup
              ? 'İlk yönetici hesabınızı oluşturarak Coffee Gonya yönetim panelini güvenle başlatın.'
              : 'Yönetici hesabınızla oturum açın. Personel hesapları, ayrı Personel Girişi ekranından giriş yapar.'}
          </p>

          <form onSubmit={needsSetup ? handleSetup : handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="adm-user" className="block text-sm font-medium text-[#3B2418]">
                Kullanıcı Adı
              </label>
              <input
                id="adm-user"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
              />
            </div>

            {needsSetup && (
              <div>
                <label htmlFor="adm-name" className="block text-sm font-medium text-[#3B2418]">
                  Ad Soyad
                </label>
                <input
                  id="adm-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
                />
              </div>
            )}

            <div>
              <label htmlFor="adm-pw" className="block text-sm font-medium text-[#3B2418]">
                {needsSetup ? 'Yönetici Şifresi (en az 8 karakter)' : 'Şifre'}
              </label>
              <input
                id="adm-pw"
                type="password"
                required
                minLength={needsSetup ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
              />
            </div>

            {error && <p className="text-sm text-red-700">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="h-11 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
            >
              {submitting
                ? 'İşleniyor...'
                : needsSetup
                  ? 'Yönetici Hesabını Oluştur'
                  : 'Giriş Yap'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[#795548]">
            <span className="h-px flex-1 bg-[#E8DCCB]" />
            <span>veya</span>
            <span className="h-px flex-1 bg-[#E8DCCB]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleAdmin}
            className="h-11 w-full rounded-xl border border-[#3B2418]/25 bg-white text-sm font-medium text-[#3B2418] hover:bg-[#F7F3EC]"
          >
            Yetkili Google Hesabı ile Giriş
          </button>

          <button
            type="button"
            onClick={() => navigate('/personel')}
            className="mt-4 block w-full text-center text-xs font-medium text-[#795548] hover:text-[#3B2418]"
          >
            Personel Girişi
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-3 block w-full text-center text-xs text-[#795548] hover:text-[#3B2418]"
          >
            Siteye Dön
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 bg-[#3B2418] text-[#E8DCCB] lg:w-64 lg:min-h-screen">
        <div className="flex items-center justify-between border-b border-[#E8DCCB]/15 px-5 py-5">
          <button type="button" onClick={() => navigate('/')}>
            <CoffeeLogo inverted />
          </button>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col lg:space-y-1" aria-label="Yönetim menüsü">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#C89B5C] text-[#26160E]'
                    : 'text-[#E8DCCB]/85 hover:bg-[#F7F3EC]/10 hover:text-[#F7F3EC]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-[#E8DCCB]/15 p-4 lg:block">
          <p className="text-xs text-[#E8DCCB]/65">{principal.fullName}</p>
          <p className="mt-0.5 text-[11px] font-medium text-[#C89B5C]">Yönetici</p>
          <button
            type="button"
            onClick={logout}
            className="mt-2 inline-flex w-full items-center gap-2 rounded-xl border border-[#E8DCCB]/20 px-3 py-2 text-xs text-[#E8DCCB] hover:bg-[#F7F3EC]/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Çıkış Yap
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 bg-[#F7F3EC] p-5 sm:p-8 lg:p-10">
        <div className="mb-8 flex items-center justify-between gap-4 border-b border-[#E8DCCB] pb-5">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#795548]">Coffee Gonya Yönetim</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#3B2418] sm:text-4xl">
              {SIDEBAR_ITEMS.find((i) => i.key === activeTab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-9 rounded-xl border border-[#3B2418]/25 px-4 text-xs font-medium text-[#3B2418] hover:bg-[#EFE8DC]"
            >
              Siteyi Görüntüle
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#3B2418]/25 px-3 text-xs font-medium text-[#3B2418] hover:bg-[#EFE8DC] lg:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
              Çıkış
            </button>
          </div>
        </div>

        {activeTab === 'dashboard' && <AdminDashboardTab />}
        {activeTab === 'menu' && <AdminMenuTab />}
        {activeTab === 'orders' && <AdminOrdersTab />}
        {activeTab === 'reservations' && <AdminReservationsTab />}
        {activeTab === 'customers' && <AdminCustomersTab />}
        {activeTab === 'loyalty' && <AdminLoyaltyTab />}
        {activeTab === 'campaigns' && <AdminCouponsTab />}
        {activeTab === 'staff' && <AdminStaffTab />}
        {activeTab === 'reviews' && <AdminReviewsTab />}
        {activeTab === 'gallery' && <AdminGalleryTab />}
        {activeTab === 'messages' && <AdminMessagesTab />}
        {activeTab === 'tables' && <AdminTablesTab />}
        {activeTab === 'settings' && <AdminSettingsTab />}
      </div>
    </div>
  );
}
