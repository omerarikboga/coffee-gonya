import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Gift, Search, ShoppingBag, Tag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  CampaignValidationResult,
  CustomerLoyalty,
  CustomerReward,
  Order,
} from '../types';
import {
  calculateEarnedPoints,
  calculateRewardDiscount,
  formatPoints,
} from '../utils/loyalty';
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  calculateOrderTotals,
  formatTRY,
  type OrderType,
} from '../utils/pricing';

export function CheckoutPage() {
  const {
    cart,
    clearCart,
    settings,
    activeTable,
    principal,
    apiFetch,
    refreshProfile,
    navigate,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'checkout' | 'track'>(cart.length > 0 ? 'checkout' : 'track');
  const [orderType, setOrderType] = useState<OrderType>(activeTable ? 'dine_in' : 'pickup');
  const [customerName, setCustomerName] = useState(principal?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(principal?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(principal?.email || '');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);

  // Sadakat / puan durumu
  const [loyalty, setLoyalty] = useState<CustomerLoyalty | null>(null);
  const [selectedRewardId, setSelectedRewardId] = useState<number | null>(null);

  // Kampanya / kupon durumu
  const [couponInput, setCouponInput] = useState('');
  const [couponCheck, setCouponCheck] = useState<{
    key: string;
    result: CampaignValidationResult | null;
    error: string | null;
  } | null>(null);

  // Tracking state
  const [trackCode, setTrackCode] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const memberId = principal?.kind === 'user' ? principal.id : null;

  useEffect(() => {
    if (principal) {
      setCustomerName((v) => v || principal.fullName || '');
      setCustomerPhone((v) => v || principal.phone || '');
      setCustomerEmail((v) => v || principal.email || '');
    }
  }, [principal]);

  const loadLoyalty = useCallback(async () => {
    if (!memberId) {
      setLoyalty(null);
      return;
    }
    try {
      const res = await apiFetch('/api/auth/loyalty');
      if (res.ok) {
        setLoyalty(await res.json());
      }
    } catch {
      // sadakat bilgisi alınamazsa sipariş akışı etkilenmez
    }
  }, [apiFetch, memberId]);

  useEffect(() => {
    void loadLoyalty();
  }, [loadLoyalty]);

  const deliveryFeeKurus = Number(settings['delivery_fee_kurus'] ?? '3500');
  const minimumOrderKurus = Number(settings['minimum_order_kurus'] ?? '18000');

  const totals = calculateOrderTotals(
    cart.map((item) => ({
      unitPriceKurus: item.unitPriceKurus,
      extrasPriceKurus: item.extras.reduce((s, e) => s + e.priceKurus, 0),
      quantity: item.quantity,
    })),
    orderType,
    deliveryFeeKurus,
    minimumOrderKurus,
  );

  const cartRewardItems = cart.map((item) => ({
    productId: item.productId,
    unitPriceKurus: item.unitPriceKurus,
    quantity: item.quantity,
  }));

  const rewardDiscountFor = (reward: CustomerReward) =>
    calculateRewardDiscount(reward, cartRewardItems, totals.subtotalKurus);

  const rewardUsable = (reward: CustomerReward) =>
    Boolean(loyalty) &&
    (loyalty as CustomerLoyalty).balance >= reward.pointsCost &&
    rewardDiscountFor(reward) > 0;

  const selectedReward = loyalty && selectedRewardId
    ? loyalty.rewards.find((r) => r.id === selectedRewardId) ?? null
    : null;
  const activeReward = selectedReward && rewardUsable(selectedReward) ? selectedReward : null;
  const discountKurus = activeReward
    ? calculateRewardDiscount(activeReward, cartRewardItems, totals.subtotalKurus)
    : 0;

  const normalizedCouponInput = couponInput.trim().toUpperCase();
  const cartSignature = cart
    .map((item) => `${item.key}:${item.quantity}`)
    .join('|');
  const couponCheckKey = `${normalizedCouponInput}|${cartSignature}|${discountKurus}`;
  const couponCheckMatches = couponCheck?.key === couponCheckKey;
  const activeCampaignPreview = couponCheckMatches ? couponCheck?.result ?? null : null;
  const couponError = couponCheckMatches ? couponCheck?.error ?? null : null;
  const couponChecking = cart.length > 0 && !couponCheckMatches;
  const campaignDiscountKurus =
    !couponError && activeCampaignPreview ? activeCampaignPreview.discountKurus : 0;

  const finalTotalKurus = Math.max(
    0,
    totals.totalKurus - discountKurus - campaignDiscountKurus,
  );
  const estimatedEarnedPoints =
    loyalty && loyalty.loyaltyEnabled && memberId
      ? calculateEarnedPoints(
          Math.max(0, totals.subtotalKurus - discountKurus - campaignDiscountKurus),
          loyalty.earnRate,
        )
      : 0;

  // Sepet, seçili ödül veya kupon kodu değiştikçe kampanya/kupon önizlemesini doğrula.
  // Kod boşsa sunucu otomatik uygulanan kampanyaları değerlendirir.
  useEffect(() => {
    if (cart.length === 0) {
      setCouponCheck(null);
      return;
    }
    let cancelled = false;
    const key = couponCheckKey;
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch('/api/campaigns/validate', {
          method: 'POST',
          body: JSON.stringify({
            code: normalizedCouponInput,
            rewardDiscountKurus: discountKurus,
            items: cart.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              extraIds: item.extras.map((ex) => ex.id),
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setCouponCheck({
            key,
            result: null,
            error: normalizedCouponInput ? data.error || 'Kupon uygulanamadı.' : null,
          });
          return;
        }
        setCouponCheck({ key, result: data as CampaignValidationResult, error: null });
      } catch {
        if (!cancelled) {
          setCouponCheck({
            key,
            result: null,
            error: normalizedCouponInput ? 'Kupon kontrol edilemedi.' : null,
          });
        }
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [apiFetch, cart, couponCheckKey, discountKurus, normalizedCouponInput]);

  // Sepet değişip seçili ödül artık uygun değilse seçimi temizle
  useEffect(() => {
    if (selectedRewardId && !activeReward) {
      setSelectedRewardId(null);
    }
  }, [selectedRewardId, activeReward]);

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (cart.length === 0) {
      setError('Sepetiniz boş.');
      return;
    }
    if (!totals.meetsMinimumOrder) {
      setError(
        `Paket servis için minimum sepet tutarı ${formatTRY(minimumOrderKurus)} (${formatTRY(totals.minimumShortfallKurus)} eksik).`,
      );
      return;
    }
    if (couponError) {
      setError(couponError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          orderType,
          tableNumber: orderType === 'dine_in' ? activeTable : null,
          address: orderType === 'delivery' ? address : '',
          note,
          rewardId: activeReward ? activeReward.id : null,
          couponCode: normalizedCouponInput,
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            extraIds: item.extras.map((ex) => ex.id),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sipariş oluşturulamadı.');
        return;
      }
      setCompletedOrder(data.order);
      clearCart();
      setSelectedRewardId(null);
      setCouponInput('');
      setCouponCheck(null);
      showToast('Siparişiniz başarıyla oluşturuldu.');
      // Puan bakiyesi ve profil (header/hesap sayfası) güncel kalsın
      await Promise.allSettled([refreshProfile(), loadLoyalty()]);
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedOrder(null);
    try {
      const res = await fetch(
        `/api/orders/track?number=${encodeURIComponent(trackCode)}&phone=${encodeURIComponent(trackPhone)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setTrackError(data.error || 'Sipariş bulunamadı.');
        return;
      }
      setTrackedOrder(data.order);
    } catch {
      setTrackError('Sorgulama hatası.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-[#E8DCCB] pb-8">
        <p className="text-xs font-medium tracking-wider text-[#795548]">Online Sipariş</p>
        <h1 className="mt-1 font-display text-4xl font-semibold text-[#3B2418] sm:text-5xl">
          Sipariş ve Takip
        </h1>

        <div className="mt-6 inline-flex rounded-xl bg-[#EFE8DC] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('checkout');
              setCompletedOrder(null);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'checkout' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
            }`}
          >
            Sipariş Oluştur ({cart.reduce((s, i) => s + i.quantity, 0)})
          </button>
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'track' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
            }`}
          >
            Sipariş Takibi
          </button>
        </div>
      </div>

      {tab === 'checkout' ? (
        completedOrder ? (
          <div className="mt-10 rounded-2xl bg-[#EFE8DC] p-8 sm:p-10">
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-[#3B2418]" />
              <h2 className="mt-4 font-display text-3xl font-semibold text-[#3B2418]">
                Siparişiniz Alındı
              </h2>
              <p className="mt-2 text-sm text-[#5C5149]">
                Sipariş numaranız: <strong className="text-[#3B2418] tabular-nums">{completedOrder.orderNumber}</strong>
              </p>
            </div>

            <div className="mx-auto mt-6 max-w-lg rounded-xl bg-[#F7F3EC] p-6 text-sm space-y-3">
              <div className="flex justify-between">
                <span className="text-[#795548]">Sipariş Türü</span>
                <span className="font-medium text-[#3B2418]">
                  {ORDER_TYPE_LABELS[completedOrder.orderType] || completedOrder.orderType}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Durum</span>
                <span className="font-semibold text-[#3B2418]">
                  {ORDER_STATUS_LABELS[completedOrder.status] || completedOrder.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Ödeme Yöntemi</span>
                <span className="font-medium text-[#3B2418]">
                  {completedOrder.paymentMethod === 'cash_on_delivery'
                    ? 'Kapıda Ödeme'
                    : 'İşletmede Ödeme'}
                </span>
              </div>
              <div className="border-t border-[#E8DCCB] pt-3 space-y-1.5">
                {completedOrder.items?.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[#5C5149]">
                    <span>
                      {item.quantity}x {item.productNameSnapshot}
                    </span>
                    <span className="tabular-nums">{formatTRY(item.lineTotalKurus)}</span>
                  </div>
                ))}
              </div>
              {(completedOrder.discountKurus ?? 0) > 0 && (
                <div className="flex justify-between border-t border-[#E8DCCB] pt-3 text-emerald-700">
                  <span>
                    Ödül İndirimi
                    {completedOrder.rewardNameSnapshot
                      ? ` (${completedOrder.rewardNameSnapshot})`
                      : ''}
                  </span>
                  <span className="tabular-nums">-{formatTRY(completedOrder.discountKurus ?? 0)}</span>
                </div>
              )}
              {(completedOrder.campaignDiscountKurus ?? 0) > 0 && (
                <div className="flex justify-between border-t border-[#E8DCCB] pt-3 text-emerald-700">
                  <span>
                    Kampanya İndirimi
                    {completedOrder.campaignNameSnapshot
                      ? ` (${completedOrder.campaignNameSnapshot}${completedOrder.campaignCodeSnapshot ? ` · ${completedOrder.campaignCodeSnapshot}` : ''})`
                      : ''}
                  </span>
                  <span className="tabular-nums">
                    -{formatTRY(completedOrder.campaignDiscountKurus ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E8DCCB] pt-3 text-base font-semibold text-[#3B2418]">
                <span>Genel Toplam</span>
                <span className="tabular-nums">{formatTRY(completedOrder.totalKurus)}</span>
              </div>
              {loyalty && loyalty.loyaltyEnabled && memberId && (
                (() => {
                  const earned = calculateEarnedPoints(
                    Math.max(
                      0,
                      completedOrder.subtotalKurus -
                        (completedOrder.discountKurus ?? 0) -
                        (completedOrder.campaignDiscountKurus ?? 0),
                    ),
                    loyalty.earnRate,
                  );
                  if (earned <= 0) return null;
                  return (
                    <p className="text-xs text-[#795548]">
                      Siparişiniz teslim edildiğinde hesabınıza{' '}
                      <strong className="text-[#3B2418] tabular-nums">+{earned} puan</strong>{' '}
                      eklenecek.
                    </p>
                  );
                })()
              )}
            </div>

            <div className="mt-7 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/menu')}
                className="h-11 rounded-xl bg-[#3B2418] px-6 text-sm font-medium text-[#F7F3EC]"
              >
                Menüye Dön
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrackCode(completedOrder.orderNumber);
                  setTrackPhone(customerPhone.slice(-4));
                  setTab('track');
                }}
                className="h-11 rounded-xl border border-[#3B2418]/30 px-6 text-sm font-medium text-[#3B2418]"
              >
                Durumu Takip Et
              </button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="mt-12 rounded-2xl bg-[#EFE8DC]/70 p-12 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#C89B5C]" />
            <h2 className="mt-4 font-display text-2xl font-semibold text-[#3B2418]">
              Sepetiniz boş
            </h2>
            <p className="mt-2 text-sm text-[#5C5149]">
              Sipariş vermek için önce menümüzden ürün ekleyin.
            </p>
            <button
              type="button"
              onClick={() => navigate('/menu')}
              className="mt-6 h-11 rounded-xl bg-[#3B2418] px-6 text-sm font-medium text-[#F7F3EC]"
            >
              Menüyü Keşfet
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div>
                <span className="block text-sm font-medium text-[#3B2418]">Sipariş Türü</span>
                <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setOrderType('pickup')}
                    className={`rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                      orderType === 'pickup'
                        ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                        : 'border-[#E8DCCB] bg-white/80 text-[#3B2418]'
                    }`}
                  >
                    Gel-Al
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderType('delivery')}
                    className={`rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                      orderType === 'delivery'
                        ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                        : 'border-[#E8DCCB] bg-white/80 text-[#3B2418]'
                    }`}
                  >
                    Paket Servis
                  </button>
                  {activeTable && (
                    <button
                      type="button"
                      onClick={() => setOrderType('dine_in')}
                      className={`rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                        orderType === 'dine_in'
                          ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                          : 'border-[#E8DCCB] bg-white/80 text-[#3B2418]'
                      }`}
                    >
                      Masa {activeTable}
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E8DCCB] bg-[#EFE8DC]/70 p-5">
                <div className="flex items-center gap-2">
                  <Gift className="h-4 w-4 text-[#795548]" />
                  <h2 className="text-sm font-semibold text-[#3B2418]">Puan &amp; Ödül</h2>
                </div>
                {!memberId ? (
                  <div className="mt-3">
                    <p className="text-xs leading-relaxed text-[#5C5149]">
                      Puan kazanmak ve biriken puanlarınızı ödül için kullanmak üzere müşteri
                      hesabınızla giriş yapın. Sepetiniz giriş yaptıktan sonra da korunur.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/giris')}
                      className="mt-3 h-9 rounded-xl border border-[#3B2418]/25 bg-white px-4 text-xs font-medium text-[#3B2418] hover:bg-[#E8DCCB]"
                    >
                      Giriş Yap / Üye Ol
                    </button>
                  </div>
                ) : !loyalty ? (
                  <p className="mt-3 text-xs text-[#5C5149]">Puan bilgileriniz yükleniyor...</p>
                ) : !loyalty.loyaltyEnabled ? (
                  <p className="mt-3 text-xs text-[#5C5149]">
                    Sadakat programı şu anda geçici olarak kapalı. Puan kazanımı ve ödül kullanımı
                    devre dışı.
                  </p>
                ) : (
                  <>
                    <p className="mt-2 text-xs leading-relaxed text-[#5C5149]">
                      Puan bakiyeniz:{' '}
                      <strong className="text-[#3B2418] tabular-nums">
                        {formatPoints(loyalty.balance)}
                      </strong>
                      {estimatedEarnedPoints > 0 && (
                        <>
                          {' '}
                          · Bu sipariş teslim edildiğinde tahmini{' '}
                          <strong className="text-[#3B2418] tabular-nums">
                            +{estimatedEarnedPoints} puan
                          </strong>{' '}
                          kazanırsınız.
                        </>
                      )}
                    </p>
                    <div className="mt-3 space-y-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRewardId(null)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${
                          !activeReward
                            ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                            : 'border-[#E8DCCB] bg-white/80 text-[#3B2418] hover:border-[#C89B5C]'
                        }`}
                      >
                        <span>Ödül kullanma</span>
                        {!activeReward && <span className="text-xs">Seçili</span>}
                      </button>
                      {loyalty.rewards.length === 0 && (
                        <p className="text-xs text-[#795548]">
                          Şu anda tanımlı aktif bir ödül bulunmuyor.
                        </p>
                      )}
                      {loyalty.rewards.map((r) => {
                        const hasBalance = loyalty.balance >= r.pointsCost;
                        const applicable = rewardDiscountFor(r) > 0;
                        const usable = hasBalance && applicable;
                        const selected = activeReward?.id === r.id;
                        const reason = !hasBalance
                          ? `${formatPoints(r.missingPoints)} daha gerekli`
                          : !applicable
                            ? r.type === 'free_product'
                              ? `Sepetinizde ${r.productName ?? 'ilgili ürün'} bulunmalı`
                              : 'Bu siparişte kullanılamaz'
                            : '';
                        return (
                          <button
                            key={r.id}
                            type="button"
                            disabled={!usable}
                            onClick={() => setSelectedRewardId(selected ? null : r.id)}
                            className={`flex w-full items-start justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${
                              selected
                                ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                                : usable
                                  ? 'border-[#E8DCCB] bg-white/80 text-[#3B2418] hover:border-[#C89B5C]'
                                  : 'cursor-not-allowed border-[#E8DCCB] bg-white/40 text-[#795548]'
                            }`}
                          >
                            <span className="flex flex-col">
                              <span className="font-medium">{r.name}</span>
                              <span
                                className={`text-xs ${
                                  selected ? 'text-[#E8DCCB]' : 'text-[#795548]'
                                }`}
                              >
                                {r.type === 'free_product'
                                  ? `Ücretsiz ${r.productName ?? 'ürün'}`
                                  : `${formatTRY(r.discountKurus)} indirim`}{' '}
                                · {formatPoints(r.pointsCost)}
                                {reason ? ` · ${reason}` : ''}
                              </span>
                            </span>
                            {usable && (
                              <span className="shrink-0 text-xs font-semibold tabular-nums">
                                {selected ? 'Seçili' : `-${formatTRY(rewardDiscountFor(r))}`}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-2xl border border-[#E8DCCB] bg-[#EFE8DC]/70 p-5">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-[#795548]" />
                  <h2 className="text-sm font-semibold text-[#3B2418]">Kampanya / Kupon Kodu</h2>
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    id="coupon-code"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    maxLength={30}
                    autoComplete="off"
                    placeholder="Örn. ILK15"
                    aria-label="Kampanya veya kupon kodu"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm uppercase tracking-wide focus:border-[#3B2418] focus:outline-none"
                  />
                  {couponInput && (
                    <button
                      type="button"
                      onClick={() => setCouponInput('')}
                      className="h-10 shrink-0 rounded-xl border border-[#3B2418]/25 bg-white px-3.5 text-xs font-medium text-[#3B2418] hover:bg-[#E8DCCB]"
                    >
                      Temizle
                    </button>
                  )}
                </div>
                {couponError ? (
                  <p className="mt-2 text-xs text-red-700">{couponError}</p>
                ) : couponChecking ? (
                  <p className="mt-2 text-xs text-[#795548]">Kupon kontrol ediliyor...</p>
                ) : activeCampaignPreview?.campaign && campaignDiscountKurus > 0 ? (
                  <p className="mt-2 text-xs text-emerald-700">
                    {activeCampaignPreview.autoApplied
                      ? 'Otomatik kampanya uygulanacak: '
                      : 'Kupon uygulandı: '}
                    <strong>{activeCampaignPreview.campaign.name}</strong> (−
                    {formatTRY(campaignDiscountKurus)})
                  </p>
                ) : normalizedCouponInput === '' ? (
                  <p className="mt-2 text-xs leading-relaxed text-[#5C5149]">
                    Geçerli bir kampanya veya kupon kodunuz varsa yukarıya girin. Kod girmeden
                    geçerli otomatik kampanyalar da siparişinize uygulanır.
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ord-name" className="block text-sm font-medium text-[#3B2418]">
                    Ad Soyad
                  </label>
                  <input
                    id="ord-name"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ord-phone" className="block text-sm font-medium text-[#3B2418]">
                    Telefon Numarası
                  </label>
                  <input
                    id="ord-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ord-email" className="block text-sm font-medium text-[#3B2418]">
                  E-posta (isteğe bağlı)
                </label>
                <input
                  id="ord-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                />
              </div>

              {orderType === 'delivery' && (
                <div>
                  <label htmlFor="ord-address" className="block text-sm font-medium text-[#3B2418]">
                    Teslimat Adresi
                  </label>
                  <textarea
                    id="ord-address"
                    required
                    minLength={10}
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Mahalle, sokak, bina ve daire bilgisi"
                    className="mt-1.5 w-full rounded-xl border border-[#E8DCCB] bg-white/85 p-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="ord-note" className="block text-sm font-medium text-[#3B2418]">
                  Sipariş Notu (isteğe bağlı)
                </label>
                <textarea
                  id="ord-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Şeker tercihi, kapı zili notu vb."
                  className="mt-1.5 w-full rounded-xl border border-[#E8DCCB] bg-white/85 p-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-[#E8DCCB] bg-[#EFE8DC]/70 p-4 text-xs leading-relaxed text-[#5C5149]">
                <strong className="text-[#3B2418]">Ödeme Yöntemi: </strong>
                {orderType === 'delivery'
                  ? 'Kapıda Ödeme (Nakit veya Kart)'
                  : 'İşletmede Ödeme (Kasada Nakit veya Kart)'}
                . Online kart ödeme entegrasyonu aktif değildir; herhangi bir kart bilgisi talep edilmez.
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !totals.meetsMinimumOrder}
                className="h-12 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548] disabled:opacity-50 tabular-nums"
              >
                {submitting
                  ? 'Sipariş Oluşturuluyor...'
                  : `Siparişi Onayla · ${formatTRY(finalTotalKurus)}`}
              </button>
            </div>

            {/* Order Summary */}
            <aside className="h-fit rounded-2xl bg-[#EFE8DC]/80 p-7 lg:col-span-5">
              <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Sipariş Özeti</h2>
              <ul className="mt-5 space-y-3 border-b border-[#E8DCCB] pb-5 text-sm">
                {cart.map((item) => {
                  const exSum = item.extras.reduce((s, e) => s + e.priceKurus, 0);
                  return (
                    <li key={item.key} className="flex justify-between gap-3">
                      <div>
                        <p className="font-medium text-[#3B2418]">
                          {item.quantity}x {item.name}
                        </p>
                        {item.extras.length > 0 && (
                          <p className="text-xs text-[#795548]">
                            {item.extras.map((e) => e.name).join(', ')}
                          </p>
                        )}
                      </div>
                      <span className="font-medium text-[#3B2418] tabular-nums shrink-0">
                        {formatTRY((item.unitPriceKurus + exSum) * item.quantity)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-[#5C5149]">
                  <span>Ara Toplam</span>
                  <span className="tabular-nums">{formatTRY(totals.subtotalKurus)}</span>
                </div>
                {discountKurus > 0 && activeReward && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Ödül İndirimi ({activeReward.name})</span>
                    <span className="tabular-nums">-{formatTRY(discountKurus)}</span>
                  </div>
                )}
                {campaignDiscountKurus > 0 && activeCampaignPreview?.campaign && (
                  <div className="flex justify-between text-emerald-700">
                    <span>
                      Kampanya İndirimi ({activeCampaignPreview.campaign.name}
                      {activeCampaignPreview.autoApplied ? ' · Otomatik' : ''})
                    </span>
                    <span className="tabular-nums">-{formatTRY(campaignDiscountKurus)}</span>
                  </div>
                )}
                {orderType === 'delivery' && (
                  <div className="flex justify-between text-[#5C5149]">
                    <span>Teslimat Ücreti</span>
                    <span className="tabular-nums">{formatTRY(totals.deliveryFeeKurus)}</span>
                  </div>
                )}
                {!totals.meetsMinimumOrder && (
                  <p className="pt-1 text-xs text-red-700">
                    Minimum paket servis tutarı {formatTRY(minimumOrderKurus)}. Sepetinize{' '}
                    {formatTRY(totals.minimumShortfallKurus)} daha ekleyin.
                  </p>
                )}
                <div className="flex justify-between border-t border-[#E8DCCB] pt-3 text-base font-semibold text-[#3B2418]">
                  <span>Genel Toplam</span>
                  <span className="tabular-nums">{formatTRY(finalTotalKurus)}</span>
                </div>
                {estimatedEarnedPoints > 0 && (
                  <p className="pt-1 text-xs text-[#795548]">
                    Teslim edildiğinde{' '}
                    <strong className="text-[#3B2418] tabular-nums">
                      +{estimatedEarnedPoints} puan
                    </strong>{' '}
                    kazanacaksınız.
                  </p>
                )}
              </div>
            </aside>
          </form>
        )
      ) : (
        <div className="mt-10 max-w-xl">
          <form onSubmit={handleTrack} className="space-y-4 rounded-2xl bg-[#EFE8DC]/70 p-6 sm:p-8">
            <div>
              <label htmlFor="track-order-no" className="block text-sm font-medium text-[#3B2418]">
                Sipariş Numarası
              </label>
              <input
                id="track-order-no"
                required
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="Örn. CG-261225-1045"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm uppercase focus:border-[#3B2418] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="track-order-phone" className="block text-sm font-medium text-[#3B2418]">
                Telefon Numaranızın Son 4 Hanesi
              </label>
              <input
                id="track-order-phone"
                required
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder="Örn. 9012"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548]"
            >
              <Search className="h-4 w-4" />
              Siparişi Sorgula
            </button>
          </form>

          {trackError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {trackError}
            </div>
          )}

          {trackedOrder && (
            <div className="mt-6 rounded-2xl border border-[#E8DCCB] bg-white/80 p-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#795548]">Sipariş No</span>
                <span className="font-semibold text-[#3B2418] tabular-nums">
                  {trackedOrder.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Durum</span>
                <span className="font-semibold text-[#3B2418]">
                  {ORDER_STATUS_LABELS[trackedOrder.status] || trackedOrder.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Tür</span>
                <span className="text-[#3B2418]">
                  {ORDER_TYPE_LABELS[trackedOrder.orderType] || trackedOrder.orderType}
                  {trackedOrder.tableNumber ? ` (Masa ${trackedOrder.tableNumber})` : ''}
                </span>
              </div>
              <div className="border-t border-[#E8DCCB] pt-3 space-y-1">
                {trackedOrder.items?.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[#5C5149]">
                    <span>
                      {item.quantity}x {item.productNameSnapshot}
                    </span>
                    <span className="tabular-nums">{formatTRY(item.lineTotalKurus)}</span>
                  </div>
                ))}
              </div>
              {(trackedOrder.discountKurus ?? 0) > 0 && (
                <div className="flex justify-between border-t border-[#E8DCCB] pt-3 text-emerald-700">
                  <span>
                    Ödül İndirimi
                    {trackedOrder.rewardNameSnapshot ? ` (${trackedOrder.rewardNameSnapshot})` : ''}
                  </span>
                  <span className="tabular-nums">-{formatTRY(trackedOrder.discountKurus ?? 0)}</span>
                </div>
              )}
              {(trackedOrder.campaignDiscountKurus ?? 0) > 0 && (
                <div className="flex justify-between border-t border-[#E8DCCB] pt-3 text-emerald-700">
                  <span>
                    Kampanya İndirimi
                    {trackedOrder.campaignNameSnapshot
                      ? ` (${trackedOrder.campaignNameSnapshot})`
                      : ''}
                  </span>
                  <span className="tabular-nums">
                    -{formatTRY(trackedOrder.campaignDiscountKurus ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E8DCCB] pt-3 text-base font-semibold text-[#3B2418]">
                <span>Toplam</span>
                <span className="tabular-nums">{formatTRY(trackedOrder.totalKurus)}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
