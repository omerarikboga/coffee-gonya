import { FormEvent, useEffect, useState } from 'react';
import { Gift, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CustomerLoyalty, Order, Reservation } from '../types';
import {
  LOYALTY_TX_TYPE_LABELS,
  formatPoints,
  type LoyaltyTxType,
} from '../utils/loyalty';
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  RESERVATION_STATUS_LABELS,
  formatTRY,
} from '../utils/pricing';

export function AccountPage() {
  const { principal, navigate, apiFetch, logout, refreshProfile, showToast } = useApp();
  const [tab, setTab] = useState<'orders' | 'loyalty' | 'reservations' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loyalty, setLoyalty] = useState<CustomerLoyalty | null>(null);
  const [loyaltyLoading, setLoyaltyLoading] = useState(true);
  const [fullName, setFullName] = useState(principal?.fullName || '');
  const [phone, setPhone] = useState(principal?.phone || '');
  const [birthDate, setBirthDate] = useState(principal?.birthDate || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (!principal) {
      navigate('/giris');
      return;
    }
    if (principal.role === 'staff') {
      navigate('/personel');
      return;
    }
    setFullName(principal.fullName || '');
    setPhone(principal.phone || '');
    setBirthDate(principal.birthDate || '');

    apiFetch('/api/auth/my-orders')
      .then((res) => (res.ok ? res.json() : { orders: [] }))
      .then((data) => setOrders(data.orders ?? []));

    apiFetch('/api/auth/my-reservations')
      .then((res) => (res.ok ? res.json() : { reservations: [] }))
      .then((data) => setReservations(data.reservations ?? []));
  }, [principal, apiFetch, navigate]);

  // Puan bakiyesi, ödüller ve puan geçmişi (profil her yenilendiğinde güncel kalır)
  useEffect(() => {
    if (!principal || principal.kind !== 'user' || principal.role === 'staff') return;
    let cancelled = false;
    setLoyaltyLoading(true);
    apiFetch('/api/auth/loyalty')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setLoyalty(data);
      })
      .catch(() => {
        if (!cancelled) setLoyalty(null);
      })
      .finally(() => {
        if (!cancelled) setLoyaltyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [principal, apiFetch]);

  if (!principal || principal.role === 'staff') return null;

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ fullName, phone, birthDate: birthDate || null }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Profil güncellenemedi.', 'error');
      return;
    }
    await refreshProfile();
    showToast('Profil bilgileriniz güncellendi.');
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/auth/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Şifre değiştirilemedi.', 'error');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    showToast('Şifreniz güncellendi.');
  };

  const handleCancelRes = async (id: number) => {
    const res = await apiFetch(`/api/auth/my-reservations/${id}/cancel`, {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'İptal edilemedi.', 'error');
      return;
    }
    setReservations((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'cancelled' } : r)));
    showToast('Rezervasyonunuz iptal edildi.', 'info');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col items-start justify-between gap-4 border-b border-[#E8DCCB] pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#795548]">Müşteri Paneli</p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-[#3B2418]">
            Merhaba, {principal.fullName}
          </h1>
          <p className="mt-1 text-sm text-[#5C5149]">{principal.email}</p>
        </div>
        <div className="flex gap-2">
          {principal.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="h-10 rounded-xl bg-[#C89B5C] px-4 text-sm font-medium text-[#26160E]"
            >
              Yönetim Paneli
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#3B2418]/25 px-4 text-sm font-medium text-[#3B2418] hover:bg-[#EFE8DC]"
          >
            <LogOut className="h-4 w-4" />
            Çıkış Yap
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { key: 'orders', label: `Siparişlerim (${orders.length})` },
          {
            key: 'loyalty',
            label: loyalty ? `Puan & Ödüller (${loyalty.balance})` : 'Puan & Ödüller',
          },
          { key: 'reservations', label: `Rezervasyonlarım (${reservations.length})` },
          { key: 'profile', label: 'Profil & Şifre' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as typeof tab)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === item.key
                ? 'bg-[#3B2418] text-[#F7F3EC]'
                : 'bg-[#EFE8DC] text-[#3B2418] hover:bg-[#E8DCCB]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        <div className="mt-8 space-y-4">
          {orders.length === 0 ? (
            <p className="rounded-2xl bg-[#EFE8DC]/70 p-8 text-sm text-[#5C5149]">
              Henüz hesabınıza bağlı bir sipariş bulunmuyor.
            </p>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="rounded-2xl bg-[#EFE8DC]/70 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8DCCB] pb-3">
                  <div>
                    <span className="font-semibold text-[#3B2418] tabular-nums">{ord.orderNumber}</span>
                    <span className="mx-2 text-[#C89B5C]">·</span>
                    <span className="text-xs text-[#795548]">
                      {ORDER_TYPE_LABELS[ord.orderType] || ord.orderType}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-[#3B2418]">
                    {ORDER_STATUS_LABELS[ord.status] || ord.status}
                  </div>
                </div>
                <ul className="mt-3 space-y-1 text-sm text-[#5C5149]">
                  {ord.items?.map((item, idx) => (
                    <li key={idx} className="flex justify-between">
                      <span>
                        {item.quantity}x {item.productNameSnapshot}
                      </span>
                      <span className="tabular-nums">{formatTRY(item.lineTotalKurus)}</span>
                    </li>
                  ))}
                </ul>
                {(ord.discountKurus ?? 0) > 0 && (
                  <div className="mt-3 flex justify-between text-xs text-[#795548]">
                    <span>
                      Ödül İndirimi
                      {ord.rewardNameSnapshot ? ` (${ord.rewardNameSnapshot})` : ''}
                    </span>
                    <span className="tabular-nums text-emerald-700">
                      -{formatTRY(ord.discountKurus ?? 0)}
                    </span>
                  </div>
                )}
                <div className="mt-3 flex justify-between border-t border-[#E8DCCB] pt-3 text-sm font-semibold text-[#3B2418]">
                  <span>Toplam</span>
                  <span className="tabular-nums">{formatTRY(ord.totalKurus)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="mt-8 space-y-8">
          {loyaltyLoading && !loyalty ? (
            <p className="rounded-2xl bg-[#EFE8DC]/70 p-8 text-sm text-[#5C5149]">
              Puan bilgileriniz yükleniyor...
            </p>
          ) : !loyalty ? (
            <p className="rounded-2xl bg-[#EFE8DC]/70 p-8 text-sm text-[#5C5149]">
              Puan bilgileriniz şu anda yüklenemedi. Lütfen sayfayı yenileyip tekrar deneyin.
            </p>
          ) : (
            <>
              <div className="rounded-2xl bg-[#3B2418] p-6 text-[#F7F3EC] sm:p-8">
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                  <div>
                    <p className="text-xs font-medium tracking-wider text-[#C89B5C]">
                      Puan Bakiyeniz
                    </p>
                    <p className="mt-2 font-display text-5xl font-semibold tabular-nums">
                      {formatPoints(loyalty.balance)}
                    </p>
                    <p className="mt-2 max-w-xl text-sm text-[#E8DCCB]/85">
                      {loyalty.loyaltyEnabled
                        ? `Her 1 TL harcamaya ${loyalty.earnRate} puan kazanırsınız. Puanlar, siparişiniz teslim edildiğinde hesabınıza eklenir.`
                        : 'Sadakat programı şu anda geçici olarak kapalıdır.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/menu')}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#C89B5C] px-5 text-sm font-medium text-[#26160E]"
                  >
                    <Gift className="h-4 w-4" />
                    Sipariş Ver
                  </button>
                </div>
              </div>

              <section>
                <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Ödüller</h2>
                <p className="mt-1 text-sm text-[#5C5149]">
                  Yeterli puana ulaştığınızda ödülü sipariş sırasında kullanabilirsiniz.
                </p>
                {loyalty.rewards.length === 0 ? (
                  <p className="mt-4 rounded-2xl bg-[#EFE8DC]/70 p-8 text-sm text-[#5C5149]">
                    Şu anda tanımlı aktif bir ödül bulunmuyor.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {loyalty.rewards.map((r) => {
                      const progress = Math.min(
                        100,
                        Math.round((loyalty.balance / Math.max(1, r.pointsCost)) * 100),
                      );
                      return (
                        <div
                          key={r.id}
                          className={`rounded-2xl border p-5 ${
                            r.eligible
                              ? 'border-[#C89B5C] bg-[#EFE8DC]'
                              : 'border-[#E8DCCB] bg-[#EFE8DC]/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[#3B2418]">{r.name}</p>
                              {r.description && (
                                <p className="mt-1 text-xs text-[#5C5149]">{r.description}</p>
                              )}
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                r.eligible
                                  ? 'bg-[#3B2418] text-[#F7F3EC]'
                                  : 'bg-[#E8DCCB] text-[#3B2418]'
                              }`}
                            >
                              {r.eligible ? 'Kullanılabilir' : `${formatPoints(r.missingPoints)} daha`}
                            </span>
                          </div>
                          <div className="mt-4 flex items-center justify-between text-xs text-[#795548]">
                            <span>
                              {r.type === 'free_product'
                                ? `Ücretsiz ${r.productName ?? 'ürün'}`
                                : `${formatTRY(r.discountKurus)} indirim`}
                            </span>
                            <span className="font-semibold text-[#3B2418] tabular-nums">
                              {formatPoints(r.pointsCost)}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E8DCCB]">
                            <div
                              className="h-full rounded-full bg-[#C89B5C]"
                              style={{ width: `${r.eligible ? 100 : progress}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section>
                <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Puan Geçmişi</h2>
                {loyalty.transactions.length === 0 ? (
                  <p className="mt-4 rounded-2xl bg-[#EFE8DC]/70 p-8 text-sm text-[#5C5149]">
                    Henüz puan hareketiniz bulunmuyor. İlk siparişinizi verin, puan kazanmaya
                    başlayın.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-[#E8DCCB] rounded-2xl bg-[#EFE8DC]/70">
                    {loyalty.transactions.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-col justify-between gap-1 px-5 py-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#3B2418]">
                            {LOYALTY_TX_TYPE_LABELS[t.type as LoyaltyTxType] ?? t.type}
                          </p>
                          <p className="text-xs text-[#5C5149]">{t.description}</p>
                          <p className="mt-0.5 text-[11px] text-[#795548] tabular-nums">
                            {new Date(t.createdAt).toLocaleString('tr-TR')}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-semibold tabular-nums ${
                            t.points >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {t.points > 0 ? '+' : ''}
                          {t.points} puan
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {tab === 'reservations' && (
        <div className="mt-8 space-y-4">
          {reservations.length === 0 ? (
            <p className="rounded-2xl bg-[#EFE8DC]/70 p-8 text-sm text-[#5C5149]">
              Henüz rezervasyon geçmişiniz bulunmuyor.
            </p>
          ) : (
            reservations.map((r) => (
              <div
                key={r.id}
                className="flex flex-col justify-between gap-4 rounded-2xl bg-[#EFE8DC]/70 p-6 sm:flex-row sm:items-center"
              >
                <div className="text-sm space-y-1">
                  <p className="font-semibold text-[#3B2418] tabular-nums">
                    {r.reservationNumber} · {r.date} {r.time}
                  </p>
                  <p className="text-[#5C5149]">
                    {r.guestCount} Kişi · {RESERVATION_STATUS_LABELS[r.status] || r.status}
                  </p>
                </div>
                {r.status !== 'cancelled' && r.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => handleCancelRes(r.id)}
                    className="h-9 rounded-xl border border-red-300 px-4 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    İptal Et
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
          <form onSubmit={handleProfileSave} className="space-y-4 rounded-2xl bg-[#EFE8DC]/70 p-6">
            <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Profil Bilgileri</h2>
            <div>
              <label htmlFor="prof-name" className="block text-sm font-medium text-[#3B2418]">
                Ad Soyad
              </label>
              <input
                id="prof-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-sm font-medium text-[#3B2418]">
                Telefon
              </label>
              <input
                id="prof-phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-birth" className="block text-sm font-medium text-[#3B2418]">
                Doğum Tarihi (isteğe bağlı)
              </label>
              <input
                id="prof-birth"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm"
              />
              <p className="mt-1 text-xs text-[#795548]">
                Doğum gününüzde size özel kampanya ve kuponlardan yararlanmak için ekleyin.
              </p>
            </div>
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC]"
            >
              Bilgileri Güncelle
            </button>
          </form>

          <form onSubmit={handlePasswordChange} className="space-y-4 rounded-2xl bg-[#EFE8DC]/70 p-6">
            <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Şifre Değiştir</h2>
            <div>
              <label htmlFor="pw-curr" className="block text-sm font-medium text-[#3B2418]">
                Mevcut Şifre
              </label>
              <input
                id="pw-curr"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pw-new" className="block text-sm font-medium text-[#3B2418]">
                Yeni Şifre
              </label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC]"
            >
              Şifreyi Güncelle
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
