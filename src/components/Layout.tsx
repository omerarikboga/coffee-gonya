import React, { useState } from 'react';
import {
  Instagram,
  Menu,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatTRY } from '../utils/pricing';
import { CoffeeLogo } from './CoffeeLogo';
import { SmartImage } from './SmartImage';

const NAV_LINKS = [
  { label: 'Ana Sayfa', to: '/' },
  { label: 'Menü', to: '/menu' },
  { label: 'Rezervasyon', to: '/rezervasyon' },
  { label: 'Galeri', to: '/galeri' },
  { label: 'İletişim', to: '/iletisim' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    path,
    navigate,
    settings,
    cart,
    cartCount,
    cartSubtotalKurus,
    isCartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    clearCart,
    activeTable,
    principal,
    toast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isPanelUser = principal?.role === 'admin' || principal?.role === 'staff';
  const panelPath = principal?.role === 'staff' ? '/personel' : isPanelUser ? '/admin' : '/hesabim';

  const isStandaloneRoute = path.startsWith('/admin') || path.startsWith('/personel');
  if (isStandaloneRoute) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] text-[#242424]">
        {children}
        {toast && <ToastBanner toast={toast} />}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EC] text-[#242424]">
      {/* Sticky Single-Row Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 border-b border-[#E8DCCB] bg-[#F7F3EC]/95 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89B5C] rounded-lg"
            aria-label="Coffee Gonya Ana Sayfa"
          >
            <CoffeeLogo />
          </button>

          {/* Zone 2: Primary nav links */}
          <nav
            className="hidden items-center gap-7 lg:flex"
            aria-label="Ana menü"
          >
            {NAV_LINKS.map((link) => {
              const active = link.to === '/' ? path === '/' : path.startsWith(link.to);
              return (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => navigate(link.to)}
                  className={`whitespace-nowrap shrink-0 border-b-2 pb-1 text-sm font-medium transition-colors ${
                    active
                      ? 'border-[#C89B5C] text-[#3B2418]'
                      : 'border-transparent text-[#5C5149] hover:border-[#E8DCCB] hover:text-[#3B2418]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Sepet, ${cartCount} ürün`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E8DCCB] bg-[#EFE8DC] px-3.5 text-sm font-medium text-[#3B2418] transition-colors hover:border-[#C89B5C] hover:bg-[#E8DCCB] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sepet</span>
              <span className="font-semibold tabular-nums">({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(principal ? panelPath : '/giris')}
              className="hidden h-10 items-center gap-2 rounded-xl bg-[#3B2418] px-4 text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548] sm:inline-flex whitespace-nowrap shrink-0"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span>
                {principal
                  ? isPanelUser
                    ? principal.role === 'staff'
                      ? 'Personel Paneli'
                      : 'Yönetim'
                    : 'Hesabım'
                  : 'Giriş Yap'}
              </span>
            </button>

            <button
              type="button"
              aria-label="Menüyü aç"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8DCCB] text-[#3B2418] hover:bg-[#EFE8DC] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-[#E8DCCB] bg-[#F7F3EC] px-4 py-4 lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobil menü">
              {[...NAV_LINKS, { label: 'Hakkımızda', to: '/hakkimizda' }].map((link) => (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => {
                    navigate(link.to);
                    setMobileMenuOpen(false);
                  }}
                  className={`rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors ${
                    path === link.to
                      ? 'bg-[#3B2418] text-[#F7F3EC]'
                      : 'text-[#3B2418] hover:bg-[#EFE8DC]'
                  }`}
                >
                  {link.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  navigate(principal ? panelPath : '/giris');
                  setMobileMenuOpen(false);
                }}
                className="mt-2 rounded-xl border border-[#3B2418] px-4 py-3 text-left text-sm font-medium text-[#3B2418] hover:bg-[#EFE8DC]"
              >
                {principal
                  ? isPanelUser
                    ? principal.role === 'staff'
                      ? 'Personel Paneli'
                      : 'Yönetim Paneli'
                    : 'Hesabım'
                  : 'Giriş Yap / Kayıt Ol'}
              </button>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="mt-20 border-t border-[#3B2418]/10 bg-[#3B2418] text-[#E8DCCB]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
          <div className="space-y-4">
            <CoffeeLogo inverted />
            <p className="text-sm leading-relaxed text-[#E8DCCB]/80">
              {settings['hero_subtitle'] ||
                'Taze kavrulmuş nitelikli çekirdekler, el yapımı tatlılar ve sıcak bir buluşma noktası.'}
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a
                href={settings['instagram_url'] || 'https://instagram.com'}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8DCCB]/25 text-[#E8DCCB] transition-colors hover:border-[#C89B5C] hover:text-[#C89B5C]"
              >
                <Instagram className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div>
            <h3 className="font-display text-xl font-semibold text-[#F7F3EC]">Hızlı Bağlantılar</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#E8DCCB]/80">
              {[
                { label: 'Ana Sayfa', to: '/' },
                { label: 'Hakkımızda', to: '/hakkimizda' },
                { label: 'Dijital Menü', to: '/menu' },
                { label: 'Masa Rezervasyonu', to: '/rezervasyon' },
                { label: 'Galeri', to: '/galeri' },
                { label: 'Sipariş Takibi', to: '/siparis' },
                { label: 'İletişim', to: '/iletisim' },
              ].map((item) => (
                <li key={item.to}>
                  <button
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="transition-colors hover:text-[#C89B5C]"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-xl font-semibold text-[#F7F3EC]">İletişim</h3>
            <div className="mt-4 space-y-2.5 text-sm text-[#E8DCCB]/80">
              <p>{settings['address'] || 'Meram Yeni Yol Cad. No: 48, Konya'}</p>
              <p className="tabular-nums">{settings['phone'] || '+90 332 555 01 42'}</p>
              <p>{settings['email'] || 'merhaba@coffeegonya.com'}</p>
            </div>
          </div>

          <div>
            <h3 className="font-display text-xl font-semibold text-[#F7F3EC]">Çalışma Saatleri</h3>
            <div className="mt-4 space-y-2.5 text-sm text-[#E8DCCB]/80 tabular-nums">
              <div className="flex justify-between gap-4 border-b border-[#E8DCCB]/15 pb-2">
                <span>Hafta İçi</span>
                <span className="text-[#F7F3EC]">{settings['working_hours_weekday'] || '08:00 - 23:00'}</span>
              </div>
              <div className="flex justify-between gap-4 pb-2">
                <span>Hafta Sonu</span>
                <span className="text-[#F7F3EC]">{settings['working_hours_weekend'] || '09:00 - 00:00'}</span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="pt-2 text-xs text-[#E8DCCB]/60 underline-offset-4 hover:text-[#C89B5C] hover:underline"
              >
                Yönetim Paneli
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-[#E8DCCB]/10">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#E8DCCB]/60 sm:flex-row sm:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} {settings['cafe_name'] || 'Coffee Gonya'}. Tüm hakları saklıdır.</p>
            <p>Ödemeler işletmede veya kapıda ödeme yöntemiyle alınmaktadır.</p>
          </div>
        </div>
      </footer>

      {/* Cart Slide-Over Drawer */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#26160E]/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Alışveriş sepeti"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-[#F7F3EC] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E8DCCB] px-6 py-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Sepetiniz</h2>
                {activeTable && (
                  <p className="text-xs text-[#795548]">Aktif Masa: Masa {activeTable}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Sepeti kapat"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#3B2418] hover:bg-[#EFE8DC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingBag className="h-10 w-10 text-[#C89B5C] stroke-[1.5]" />
                  <p className="mt-4 font-display text-xl font-semibold text-[#3B2418]">
                    Sepetiniz şu an boş
                  </p>
                  <p className="mt-1 text-sm text-[#5C5149]">
                    Taze kahvelerimizi ve tatlılarımızı keşfetmek için menüye göz atın.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate('/menu');
                    }}
                    className="mt-6 rounded-xl bg-[#3B2418] px-6 py-2.5 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548]"
                  >
                    Menüyü Keşfet
                  </button>
                </div>
              ) : (
                <ul className="space-y-4">
                  {cart.map((item) => {
                    const exTotal = item.extras.reduce((s, e) => s + e.priceKurus, 0);
                    const lineTotal = (item.unitPriceKurus + exTotal) * item.quantity;
                    return (
                      <li
                        key={item.key}
                        className="flex gap-4 border-b border-[#E8DCCB] pb-4"
                      >
                        <SmartImage
                          src={item.imageUrl}
                          alt={item.name}
                          fallbackLabel={item.name}
                          className="h-20 w-20 shrink-0 rounded-xl object-cover bg-[#E8DCCB]"
                        />
                        <div className="flex flex-1 flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-semibold text-[#3B2418]">{item.name}</h3>
                              {item.extras.length > 0 && (
                                <p className="mt-0.5 text-xs text-[#795548]">
                                  {item.extras.map((e) => e.name).join(', ')}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-label={`${item.name} ürününü sil`}
                              onClick={() => removeFromCart(item.key)}
                              className="text-[#795548] hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            <div className="flex items-center rounded-lg border border-[#E8DCCB] bg-white/70">
                              <button
                                type="button"
                                aria-label={`${item.name} adet azalt`}
                                onClick={() => updateCartQty(item.key, -1)}
                                className="flex h-7 w-7 items-center justify-center text-[#3B2418] hover:bg-[#EFE8DC] rounded-l-lg"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center text-xs font-semibold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`${item.name} adet artır`}
                                onClick={() => updateCartQty(item.key, 1)}
                                className="flex h-7 w-7 items-center justify-center text-[#3B2418] hover:bg-[#EFE8DC] rounded-r-lg"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <span className="text-sm font-semibold text-[#3B2418] tabular-nums">
                              {formatTRY(lineTotal)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-[#E8DCCB] bg-[#EFE8DC]/70 px-6 py-5 space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#5C5149]">Ara Toplam</span>
                  <span className="text-base font-semibold text-[#3B2418] tabular-nums">
                    {formatTRY(cartSubtotalKurus)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="rounded-xl border border-[#3B2418]/25 px-4 py-3 text-xs font-medium text-[#5C5149] hover:border-[#3B2418] hover:text-[#3B2418]"
                  >
                    Boşalt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate('/siparis');
                    }}
                    className="flex-1 rounded-xl bg-[#3B2418] px-5 py-3 text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548]"
                  >
                    Siparişi Tamamla
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && <ToastBanner toast={toast} />}
    </div>
  );
}

function ToastBanner({ toast }: { toast: { message: string; tone: 'success' | 'error' | 'info' } }) {
  const styles =
    toast.tone === 'error'
      ? 'bg-[#7A271A] text-[#F7F3EC]'
      : toast.tone === 'info'
        ? 'bg-[#3B2418] text-[#F7F3EC]'
        : 'bg-[#3B2418] text-[#F7F3EC] border border-[#C89B5C]/40';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-medium shadow-xl ${styles}`}
    >
      {toast.message}
    </div>
  );
}
