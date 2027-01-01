import { FormEvent, useCallback, useEffect, useState } from 'react';
import { History, Pencil, Plus, Power, Tag, Ticket, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type {
  Campaign,
  CampaignCoupon,
  CampaignDiscountType,
  CampaignRedemption,
} from '../../types';
import {
  CAMPAIGN_DISCOUNT_TYPE_LABELS,
  CAMPAIGN_DISCOUNT_TYPES,
  WEEKDAY_OPTIONS,
  describeCampaignBenefit,
  formatCampaignSchedule,
} from '../../utils/campaigns';
import { formatTRY, tlToKurus } from '../../utils/pricing';

interface ProductOption {
  id: number;
  name: string;
  priceKurus: number;
}

interface CustomerOption {
  id: number;
  fullName: string;
  email: string;
  phone: string;
}

interface CampaignFormState {
  id: number | null;
  name: string;
  description: string;
  code: string;
  discountType: CampaignDiscountType;
  percent: string;
  fixedTl: string;
  productId: string;
  productIds: number[];
  minOrderTl: string;
  usageLimit: string;
  usagePerUser: string;
  firstOrderOnly: boolean;
  birthdayOnly: boolean;
  autoApply: boolean;
  isPublic: boolean;
  isActive: boolean;
  validFrom: string;
  validUntil: string;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
}

const EMPTY_CAMPAIGN_FORM: CampaignFormState = {
  id: null,
  name: '',
  description: '',
  code: '',
  discountType: 'percentage',
  percent: '10',
  fixedTl: '50',
  productId: '',
  productIds: [],
  minOrderTl: '',
  usageLimit: '',
  usagePerUser: '',
  firstOrderOnly: false,
  birthdayOnly: false,
  autoApply: false,
  isPublic: true,
  isActive: true,
  validFrom: '',
  validUntil: '',
  daysOfWeek: [],
  startTime: '',
  endTime: '',
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** ISO tarihini datetime-local input değerine (yerel saat) çevirir. */
function toLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** datetime-local input değerini ISO tarihe çevirir. */
function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
}

function campaignToForm(campaign: Campaign): CampaignFormState {
  return {
    id: campaign.id,
    name: campaign.name,
    description: campaign.description,
    code: campaign.code,
    discountType: (CAMPAIGN_DISCOUNT_TYPES.includes(campaign.discountType)
      ? campaign.discountType
      : 'percentage') as CampaignDiscountType,
    percent:
      campaign.discountType === 'percentage' || campaign.discountType === 'second_item'
        ? String(campaign.discountValue)
        : '10',
    fixedTl: campaign.discountType === 'fixed' ? String(campaign.discountValue / 100) : '50',
    productId: campaign.productId ? String(campaign.productId) : '',
    productIds: campaign.productIds ?? [],
    minOrderTl: campaign.minOrderKurus > 0 ? String(campaign.minOrderKurus / 100) : '',
    usageLimit: campaign.usageLimit != null ? String(campaign.usageLimit) : '',
    usagePerUser: campaign.usagePerUser != null ? String(campaign.usagePerUser) : '',
    firstOrderOnly: campaign.firstOrderOnly,
    birthdayOnly: campaign.birthdayOnly,
    autoApply: campaign.autoApply,
    isPublic: campaign.isPublic,
    isActive: campaign.isActive,
    validFrom: toLocalInput(campaign.validFrom),
    validUntil: toLocalInput(campaign.validUntil),
    daysOfWeek: campaign.daysOfWeek ? campaign.daysOfWeek.split(',').map(Number).filter((n) => Number.isInteger(n)) : [],
    startTime: campaign.startTime || '',
    endTime: campaign.endTime || '',
  };
}

export function AdminCouponsTab() {
  const { apiFetch, showToast } = useApp();

  const [subTab, setSubTab] = useState<'campaigns' | 'coupons' | 'history'>('campaigns');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [coupons, setCoupons] = useState<CampaignCoupon[]>([]);
  const [redemptions, setRedemptions] = useState<CampaignRedemption[]>([]);

  const [campaignForm, setCampaignForm] = useState<CampaignFormState | null>(null);
  const [savingCampaign, setSavingCampaign] = useState(false);

  // Kupon formu
  const [couponCampaignId, setCouponCampaignId] = useState('');
  const [couponUserId, setCouponUserId] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponMaxUses, setCouponMaxUses] = useState('1');
  const [couponExpiresAt, setCouponExpiresAt] = useState('');
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [couponFilterCampaign, setCouponFilterCampaign] = useState('');

  // Kullanım geçmişi filtreleri
  const [historyCampaignId, setHistoryCampaignId] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');

  const loadCampaigns = useCallback(async () => {
    const res = await apiFetch('/api/admin/campaigns');
    if (res.ok) {
      const data = await res.json();
      setCampaigns(data.campaigns ?? []);
    }
  }, [apiFetch]);

  const loadCoupons = useCallback(async () => {
    const params = new URLSearchParams();
    if (couponFilterCampaign) params.set('campaignId', couponFilterCampaign);
    const res = await apiFetch(`/api/admin/coupons?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setCoupons(data.coupons ?? []);
    }
  }, [apiFetch, couponFilterCampaign]);

  const loadRedemptions = useCallback(async () => {
    const params = new URLSearchParams();
    if (historyCampaignId) params.set('campaignId', historyCampaignId);
    if (historyStatus) params.set('status', historyStatus);
    const res = await apiFetch(`/api/admin/campaigns/redemptions?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setRedemptions(data.redemptions ?? []);
    }
  }, [apiFetch, historyCampaignId, historyStatus]);

  useEffect(() => {
    void loadCampaigns();
    void loadCoupons();
    void loadRedemptions();
  }, [loadCampaigns, loadCoupons, loadRedemptions]);

  useEffect(() => {
    apiFetch('/api/admin/products')
      .then((res) => (res.ok ? res.json() : { products: [] }))
      .then((data) => setProducts(data.products ?? []))
      .catch(() => setProducts([]));
    apiFetch('/api/admin/customers')
      .then((res) => (res.ok ? res.json() : { customers: [] }))
      .then((data) => setCustomers(data.customers ?? []))
      .catch(() => setCustomers([]));
  }, [apiFetch]);

  // --- Kampanya formu ---
  const openNewCampaign = () => {
    setSubTab('campaigns');
    setCampaignForm({ ...EMPTY_CAMPAIGN_FORM });
  };

  const openEditCampaign = (campaign: Campaign) => {
    setSubTab('campaigns');
    setCampaignForm(campaignToForm(campaign));
  };

  const toggleProductId = (productId: number) => {
    setCampaignForm((prev) => {
      if (!prev) return prev;
      const exists = prev.productIds.includes(productId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== productId)
          : [...prev.productIds, productId],
      };
    });
  };

  const toggleDay = (day: number) => {
    setCampaignForm((prev) => {
      if (!prev) return prev;
      const exists = prev.daysOfWeek.includes(day);
      return {
        ...prev,
        daysOfWeek: exists
          ? prev.daysOfWeek.filter((d) => d !== day)
          : [...prev.daysOfWeek, day].sort((a, b) => a - b),
      };
    });
  };

  const saveCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!campaignForm) return;

    let discountValue = 0;
    if (campaignForm.discountType === 'fixed') {
      try {
        discountValue = tlToKurus(campaignForm.fixedTl);
      } catch {
        showToast('Geçerli bir indirim tutarı girin.', 'error');
        return;
      }
      if (discountValue < 100) {
        showToast('Sabit indirim tutarı en az 1 TL olmalıdır.', 'error');
        return;
      }
    } else if (campaignForm.discountType === 'percentage' || campaignForm.discountType === 'second_item') {
      discountValue = Number(campaignForm.percent);
      if (!Number.isInteger(discountValue) || discountValue < 1 || discountValue > 100) {
        showToast('Yüzde indirim 1 ile 100 arasında tam sayı olmalıdır.', 'error');
        return;
      }
    } else if (!campaignForm.productId) {
      showToast('Ücretsiz ürün kampanyası için bir ürün seçmelisiniz.', 'error');
      return;
    }

    let minOrderKurus = 0;
    if (campaignForm.minOrderTl.trim()) {
      try {
        minOrderKurus = tlToKurus(campaignForm.minOrderTl);
      } catch {
        showToast('Geçerli bir minimum sepet tutarı girin.', 'error');
        return;
      }
    }

    const parseLimit = (raw: string): number | null | 'error' => {
      const text = raw.trim();
      if (!text) return null;
      const value = Number(text);
      if (!Number.isInteger(value) || value < 1) return 'error';
      return value;
    };
    const usageLimit = parseLimit(campaignForm.usageLimit);
    const usagePerUser = parseLimit(campaignForm.usagePerUser);
    if (usageLimit === 'error' || usagePerUser === 'error') {
      showToast('Kullanım limitleri 1 veya daha büyük tam sayı olmalıdır.', 'error');
      return;
    }

    if (Boolean(campaignForm.startTime) !== Boolean(campaignForm.endTime)) {
      showToast('Başlangıç ve bitiş saatini birlikte girin.', 'error');
      return;
    }
    const payload = {
      name: campaignForm.name,
      description: campaignForm.description,
      code: campaignForm.code,
      discountType: campaignForm.discountType,
      discountValue,
      productId:
        campaignForm.discountType === 'free_product' && campaignForm.productId
          ? Number(campaignForm.productId)
          : null,
      productIds: campaignForm.discountType === 'free_product' ? [] : campaignForm.productIds,
      minOrderKurus,
      usageLimit,
      usagePerUser,
      firstOrderOnly: campaignForm.firstOrderOnly,
      birthdayOnly: campaignForm.birthdayOnly,
      autoApply: campaignForm.autoApply,
      isPublic: campaignForm.isPublic,
      isActive: campaignForm.isActive,
      validFrom: fromLocalInput(campaignForm.validFrom),
      validUntil: fromLocalInput(campaignForm.validUntil),
      daysOfWeek: campaignForm.daysOfWeek,
      startTime: campaignForm.startTime,
      endTime: campaignForm.endTime,
    };

    setSavingCampaign(true);
    try {
      const res = await apiFetch(
        campaignForm.id ? `/api/admin/campaigns/${campaignForm.id}` : '/api/admin/campaigns',
        { method: campaignForm.id ? 'PUT' : 'POST', body: JSON.stringify(payload) },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Kampanya kaydedilemedi.', 'error');
        return;
      }
      showToast(campaignForm.id ? 'Kampanya güncellendi.' : 'Yeni kampanya oluşturuldu.');
      setCampaignForm(null);
      await Promise.all([loadCampaigns(), loadCoupons(), loadRedemptions()]);
    } catch {
      showToast('Bağlantı hatası.', 'error');
    } finally {
      setSavingCampaign(false);
    }
  };

  const toggleCampaignActive = async (campaign: Campaign) => {
    const res = await apiFetch(`/api/admin/campaigns/${campaign.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !campaign.isActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast(campaign.isActive ? 'Kampanya pasifleştirildi.' : 'Kampanya aktifleştirildi.');
      await loadCampaigns();
    } else {
      showToast(data.error || 'Kampanya durumu güncellenemedi.', 'error');
    }
  };

  const deleteCampaign = async (campaign: Campaign) => {
    if (
      !window.confirm(
        `"${campaign.name}" kampanyası ve buna bağlı kuponlar silinsin mi? Geçmiş kullanım kayıtları korunur.`,
      )
    ) {
      return;
    }
    const res = await apiFetch(`/api/admin/campaigns/${campaign.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast('Kampanya silindi.', 'info');
      if (campaignForm?.id === campaign.id) setCampaignForm(null);
      await Promise.all([loadCampaigns(), loadCoupons(), loadRedemptions()]);
    } else {
      showToast(data.error || 'Kampanya silinemedi.', 'error');
    }
  };

  // --- Kupon oluşturma ---
  const createCoupon = async (e: FormEvent) => {
    e.preventDefault();
    if (!couponCampaignId) {
      showToast('Kupon için bir kampanya seçin.', 'error');
      return;
    }
    if (!couponUserId) {
      showToast('Kupon için bir müşteri seçin.', 'error');
      return;
    }
    const maxUses = Number(couponMaxUses);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000) {
      showToast('Kullanım limiti 1 ile 1000 arasında olmalıdır.', 'error');
      return;
    }
    setSavingCoupon(true);
    try {
      const res = await apiFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          campaignId: Number(couponCampaignId),
          userId: Number(couponUserId),
          code: couponCode.trim(),
          maxUses,
          expiresAt: fromLocalInput(couponExpiresAt),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Kupon oluşturulamadı.', 'error');
        return;
      }
      const createdCode = data.coupon?.code ?? '';
      showToast(`Kupon oluşturuldu: ${createdCode}`);
      setCouponCode('');
      setCouponMaxUses('1');
      setCouponExpiresAt('');
      await Promise.all([loadCoupons(), loadCampaigns()]);
    } catch {
      showToast('Bağlantı hatası.', 'error');
    } finally {
      setSavingCoupon(false);
    }
  };

  const toggleCouponActive = async (coupon: CampaignCoupon) => {
    const res = await apiFetch(`/api/admin/coupons/${coupon.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !coupon.isActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast(coupon.isActive ? 'Kupon pasifleştirildi.' : 'Kupon aktifleştirildi.');
      await loadCoupons();
    } else {
      showToast(data.error || 'Kupon güncellenemedi.', 'error');
    }
  };

  const deleteCoupon = async (coupon: CampaignCoupon) => {
    if (!window.confirm(`"${coupon.code}" kuponu silinsin mi?`)) return;
    const res = await apiFetch(`/api/admin/coupons/${coupon.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast('Kupon silindi.', 'info');
      await Promise.all([loadCoupons(), loadCampaigns()]);
    } else {
      showToast(data.error || 'Kupon silinemedi.', 'error');
    }
  };

  const productName = (id: number | null) =>
    id != null ? products.find((p) => p.id === id)?.name ?? `Ürün #${id}` : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'campaigns', label: 'Kampanyalar', icon: Tag },
            { key: 'coupons', label: 'Kişiye Özel Kuponlar', icon: Ticket },
            { key: 'history', label: 'Kullanım Geçmişi', icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSubTab(item.key)}
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors ${
                subTab === item.key
                  ? 'bg-[#3B2418] text-[#F7F3EC]'
                  : 'border border-[#E8DCCB] bg-white/70 text-[#3B2418] hover:bg-[#EFE8DC]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {subTab === 'campaigns' && (
        <section className="rounded-2xl bg-[#EFE8DC]/85 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#3B2418]">Kampanyalar</h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#5C5149]">
                Yüzde, sabit tutar, ücretsiz ürün veya ikinci ürüne indirim tanımlayın. Herkese açık
                kampanyalar ana sayfada listelenir ve kodla kullanılır; &ldquo;Sadece kupon&rdquo;
                seçilen kampanyalar yalnızca kişiye özel kupon kodlarıyla geçerlidir.
              </p>
            </div>
            {!campaignForm && (
              <button
                type="button"
                onClick={openNewCampaign}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#3B2418] px-4 text-xs font-medium text-[#F7F3EC] hover:bg-[#795548]"
              >
                <Plus className="h-4 w-4" />
                Yeni Kampanya
              </button>
            )}
          </div>

          {campaignForm && (
            <form onSubmit={saveCampaign} className="mt-4 rounded-xl border border-[#E8DCCB] bg-white/70 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#3B2418]">
                  {campaignForm.id ? 'Kampanyayı Düzenle' : 'Yeni Kampanya Tanımla'}
                </h3>
                <button
                  type="button"
                  onClick={() => setCampaignForm(null)}
                  aria-label="Formu kapat"
                  className="rounded-lg p-1 text-[#795548] hover:bg-[#EFE8DC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <label htmlFor="cmp-name" className="block text-xs font-medium text-[#3B2418]">
                    Kampanya Adı
                  </label>
                  <input
                    id="cmp-name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={campaignForm.name}
                    onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
                    placeholder="Örn. Hafta Sonu %20 İndirim"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="cmp-code" className="block text-xs font-medium text-[#3B2418]">
                    Kampanya Kodu
                  </label>
                  <input
                    id="cmp-code"
                    required
                    minLength={3}
                    maxLength={30}
                    value={campaignForm.code}
                    onChange={(e) => setCampaignForm({ ...campaignForm, code: e.target.value.toUpperCase() })}
                    placeholder="Örn. HAFTA20"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm font-mono uppercase"
                  />
                  <p className="mt-1 text-[11px] text-[#795548]">
                    3-30 karakter; harf, rakam, tire ve alt çizgi.
                  </p>
                </div>

                <div>
                  <label htmlFor="cmp-type" className="block text-xs font-medium text-[#3B2418]">
                    İndirim Türü
                  </label>
                  <select
                    id="cmp-type"
                    value={campaignForm.discountType}
                    onChange={(e) =>
                      setCampaignForm({
                        ...campaignForm,
                        discountType: e.target.value as CampaignDiscountType,
                      })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                  >
                    {CAMPAIGN_DISCOUNT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {CAMPAIGN_DISCOUNT_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>

                {campaignForm.discountType === 'percentage' || campaignForm.discountType === 'second_item' ? (
                  <div>
                    <label htmlFor="cmp-percent" className="block text-xs font-medium text-[#3B2418]">
                      İndirim Oranı (%)
                    </label>
                    <input
                      id="cmp-percent"
                      type="number"
                      required
                      min={1}
                      max={100}
                      step={1}
                      value={campaignForm.percent}
                      onChange={(e) => setCampaignForm({ ...campaignForm, percent: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                    />
                  </div>
                ) : campaignForm.discountType === 'fixed' ? (
                  <div>
                    <label htmlFor="cmp-fixed" className="block text-xs font-medium text-[#3B2418]">
                      İndirim Tutarı (TL)
                    </label>
                    <input
                      id="cmp-fixed"
                      type="number"
                      required
                      min={1}
                      step="0.01"
                      value={campaignForm.fixedTl}
                      onChange={(e) => setCampaignForm({ ...campaignForm, fixedTl: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="cmp-product" className="block text-xs font-medium text-[#3B2418]">
                      Ücretsiz Verilecek Ürün
                    </label>
                    <select
                      id="cmp-product"
                      required
                      value={campaignForm.productId}
                      onChange={(e) => setCampaignForm({ ...campaignForm, productId: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                    >
                      <option value="">Ürün seçin</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatTRY(p.priceKurus)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="cmp-min" className="block text-xs font-medium text-[#3B2418]">
                    Minimum Sepet Tutarı (TL)
                  </label>
                  <input
                    id="cmp-min"
                    type="number"
                    min={0}
                    step="0.01"
                    value={campaignForm.minOrderTl}
                    onChange={(e) => setCampaignForm({ ...campaignForm, minOrderTl: e.target.value })}
                    placeholder="Sınırsız"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="cmp-limit" className="block text-xs font-medium text-[#3B2418]">
                    Toplam Kullanım Limiti
                  </label>
                  <input
                    id="cmp-limit"
                    type="number"
                    min={1}
                    step={1}
                    value={campaignForm.usageLimit}
                    onChange={(e) => setCampaignForm({ ...campaignForm, usageLimit: e.target.value })}
                    placeholder="Sınırsız"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="cmp-per-user" className="block text-xs font-medium text-[#3B2418]">
                    Müşteri Başına Limit
                  </label>
                  <input
                    id="cmp-per-user"
                    type="number"
                    min={1}
                    step={1}
                    value={campaignForm.usagePerUser}
                    onChange={(e) => setCampaignForm({ ...campaignForm, usagePerUser: e.target.value })}
                    placeholder="Sınırsız"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label htmlFor="cmp-desc" className="block text-xs font-medium text-[#3B2418]">
                    Açıklama (isteğe bağlı)
                  </label>
                  <input
                    id="cmp-desc"
                    maxLength={500}
                    value={campaignForm.description}
                    onChange={(e) => setCampaignForm({ ...campaignForm, description: e.target.value })}
                    placeholder="Ana sayfa kartında ve ödeme ekranında görünecek kısa açıklama"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="cmp-from" className="block text-xs font-medium text-[#3B2418]">
                    Başlangıç
                  </label>
                  <input
                    id="cmp-from"
                    type="datetime-local"
                    value={campaignForm.validFrom}
                    onChange={(e) => setCampaignForm({ ...campaignForm, validFrom: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cmp-until" className="block text-xs font-medium text-[#3B2418]">
                    Bitiş
                  </label>
                  <input
                    id="cmp-until"
                    type="datetime-local"
                    value={campaignForm.validUntil}
                    onChange={(e) => setCampaignForm({ ...campaignForm, validUntil: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cmp-start" className="block text-xs font-medium text-[#3B2418]">
                      Başlangıç Saati
                    </label>
                    <input
                      id="cmp-start"
                      type="time"
                      value={campaignForm.startTime}
                      onChange={(e) => setCampaignForm({ ...campaignForm, startTime: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="cmp-end" className="block text-xs font-medium text-[#3B2418]">
                      Bitiş Saati
                    </label>
                    <input
                      id="cmp-end"
                      type="time"
                      value={campaignForm.endTime}
                      onChange={(e) => setCampaignForm({ ...campaignForm, endTime: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <span className="block text-xs font-medium text-[#3B2418]">
                    Geçerli Günler <span className="font-normal text-[#795548]">(hiçbiri seçilmezse her gün)</span>
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {WEEKDAY_OPTIONS.map((day) => {
                      const active = campaignForm.daysOfWeek.includes(day.value);
                      return (
                        <button
                          key={day.value}
                          type="button"
                          onClick={() => toggleDay(day.value)}
                          aria-pressed={active}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                              : 'border-[#E8DCCB] bg-white text-[#3B2418] hover:border-[#C89B5C]'
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {campaignForm.discountType !== 'free_product' && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="block text-xs font-medium text-[#3B2418]">
                        Ürün Kapsamı{' '}
                        <span className="font-normal text-[#795548]">
                          (hiçbiri seçilmezse tüm ürünler)
                        </span>
                      </span>
                      {campaignForm.productIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setCampaignForm({ ...campaignForm, productIds: [] })}
                          className="text-xs text-[#795548] underline hover:text-[#3B2418]"
                        >
                          Seçimi Temizle ({campaignForm.productIds.length})
                        </button>
                      )}
                    </div>
                    <div className="mt-2 grid max-h-44 grid-cols-1 gap-1 overflow-y-auto rounded-xl border border-[#E8DCCB] bg-white/80 p-2 sm:grid-cols-2 lg:grid-cols-3">
                      {products.map((p) => (
                        <label
                          key={p.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs text-[#3B2418] hover:bg-[#EFE8DC]"
                        >
                          <input
                            type="checkbox"
                            checked={campaignForm.productIds.includes(p.id)}
                            onChange={() => toggleProductId(p.id)}
                            className="h-3.5 w-3.5 rounded border-[#E8DCCB] accent-[#3B2418]"
                          />
                          <span className="truncate">{p.name}</span>
                          <span className="ml-auto shrink-0 text-[#795548] tabular-nums">
                            {formatTRY(p.priceKurus)}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2 lg:col-span-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[#3B2418]">
                    <input
                      type="checkbox"
                      checked={campaignForm.isActive}
                      onChange={(e) => setCampaignForm({ ...campaignForm, isActive: e.target.checked })}
                      className="h-4 w-4 rounded border-[#E8DCCB] accent-[#3B2418]"
                    />
                    Kampanya aktif
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[#3B2418]">
                    <input
                      type="checkbox"
                      checked={campaignForm.isPublic}
                      onChange={(e) =>
                        setCampaignForm({
                          ...campaignForm,
                          isPublic: e.target.checked,
                          autoApply: e.target.checked ? campaignForm.autoApply : false,
                        })
                      }
                      className="h-4 w-4 rounded border-[#E8DCCB] accent-[#3B2418]"
                    />
                    Herkese açık (kodla kullanılır, ana sayfada gösterilir)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[#3B2418]">
                    <input
                      type="checkbox"
                      checked={campaignForm.autoApply}
                      disabled={!campaignForm.isPublic}
                      onChange={(e) => setCampaignForm({ ...campaignForm, autoApply: e.target.checked })}
                      className="h-4 w-4 rounded border-[#E8DCCB] accent-[#3B2418] disabled:opacity-40"
                    />
                    Kod girmeden otomatik uygula
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[#3B2418]">
                    <input
                      type="checkbox"
                      checked={campaignForm.firstOrderOnly}
                      onChange={(e) =>
                        setCampaignForm({ ...campaignForm, firstOrderOnly: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-[#E8DCCB] accent-[#3B2418]"
                    />
                    Sadece ilk sipariş
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[#3B2418]">
                    <input
                      type="checkbox"
                      checked={campaignForm.birthdayOnly}
                      onChange={(e) =>
                        setCampaignForm({ ...campaignForm, birthdayOnly: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-[#E8DCCB] accent-[#3B2418]"
                    />
                    Sadece doğum gününde
                  </label>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="submit"
                  disabled={savingCampaign}
                  className="h-10 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
                >
                  {savingCampaign
                    ? 'Kaydediliyor...'
                    : campaignForm.id
                      ? 'Kampanyayı Güncelle'
                      : 'Kampanyayı Ekle'}
                </button>
                <button
                  type="button"
                  onClick={() => setCampaignForm(null)}
                  className="h-10 rounded-xl border border-[#3B2418]/25 px-4 text-sm font-medium text-[#3B2418] hover:bg-[#EFE8DC]"
                >
                  Vazgeç
                </button>
              </div>
            </form>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Kampanya</th>
                  <th className="py-2 pr-3 font-medium">Kod / İndirim</th>
                  <th className="py-2 pr-3 font-medium">Koşullar</th>
                  <th className="py-2 pr-3 font-medium">Kullanım</th>
                  <th className="py-2 pr-3 font-medium">Durum</th>
                  <th className="py-2 text-right font-medium">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCB]/70">
                {campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-sm text-[#5C5149]">
                      Henüz kampanya tanımlanmamış. &ldquo;Yeni Kampanya&rdquo; ile ilk kampanyanızı
                      oluşturun.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((campaign) => {
                    const benefit = describeCampaignBenefit({
                      discountType: campaign.discountType,
                      discountValue: campaign.discountValue,
                      productName: campaign.productName ?? productName(campaign.productId),
                    });
                    const schedule = formatCampaignSchedule(campaign);
                    const productCount =
                      campaign.discountType === 'free_product' ? 0 : campaign.productIds?.length ?? 0;
                    return (
                      <tr key={campaign.id} className={!campaign.isActive ? 'opacity-60' : undefined}>
                        <td className="max-w-[220px] py-3 pr-3">
                          <p className="font-medium text-[#3B2418]">{campaign.name}</p>
                          {campaign.description && (
                            <p className="mt-0.5 text-xs text-[#795548]">{campaign.description}</p>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-xs text-[#5C5149]">
                          <span className="rounded-md bg-[#E8DCCB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#3B2418]">
                            {campaign.code}
                          </span>
                          <p className="mt-1">{benefit}</p>
                          {productCount > 0 && (
                            <p className="mt-0.5 text-[11px] text-[#795548]">
                              {productCount} ürün kapsamında
                            </p>
                          )}
                        </td>
                        <td className="max-w-[230px] py-3 pr-3 text-xs text-[#5C5149]">
                          {schedule || <span className="text-[#795548]">Tüm siparişler</span>}
                        </td>
                        <td className="py-3 pr-3 text-xs text-[#5C5149] tabular-nums">
                          <p>
                            {campaign.redemptionCount ?? 0}
                            {campaign.usageLimit != null ? ` / ${campaign.usageLimit}` : ' kullanım'}
                          </p>
                          {campaign.usagePerUser != null && (
                            <p className="text-[11px] text-[#795548]">
                              Kişi başı {campaign.usagePerUser}
                            </p>
                          )}
                          {(campaign.couponCount ?? 0) > 0 && (
                            <p className="text-[11px] text-[#795548]">
                              {campaign.couponCount} özel kupon
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap gap-1">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                campaign.isActive
                                  ? 'bg-[#3B2418] text-[#F7F3EC]'
                                  : 'bg-[#E8DCCB] text-[#795548]'
                              }`}
                            >
                              {campaign.isActive ? 'Aktif' : 'Pasif'}
                            </span>
                            {!campaign.isPublic && (
                              <span className="rounded-full bg-[#C89B5C]/30 px-2.5 py-1 text-[11px] font-medium text-[#3B2418]">
                                Sadece kupon
                              </span>
                            )}
                            {campaign.autoApply && (
                              <span className="rounded-full bg-[#C89B5C]/30 px-2.5 py-1 text-[11px] font-medium text-[#3B2418]">
                                Otomatik
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditCampaign(campaign)}
                              title="Düzenle"
                              aria-label={`${campaign.name} kampanyasını düzenle`}
                              className="rounded-lg p-1.5 text-[#3B2418] hover:bg-[#E8DCCB]"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCampaignActive(campaign)}
                              title={campaign.isActive ? 'Pasifleştir' : 'Aktifleştir'}
                              aria-label={`${campaign.name} kampanyasını ${campaign.isActive ? 'pasifleştir' : 'aktifleştir'}`}
                              className="rounded-lg p-1.5 text-[#3B2418] hover:bg-[#E8DCCB]"
                            >
                              <Power className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCampaign(campaign)}
                              title="Sil"
                              aria-label={`${campaign.name} kampanyasını sil`}
                              className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'coupons' && (
        <div className="space-y-6">
          <form onSubmit={createCoupon} className="rounded-2xl bg-[#EFE8DC]/85 p-5">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[#795548]" />
              <h2 className="text-sm font-semibold text-[#3B2418]">Kişiye Özel Kupon Oluştur</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#5C5149]">
              Seçtiğiniz müşteriye özel, yalnızca onun hesabıyla kullanabileceği bir kupon kodu
              üretilir. Kupon, seçtiğiniz kampanyanın indirim ve koşullarını uygular.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="cpn-campaign" className="block text-xs font-medium text-[#3B2418]">
                  Kampanya
                </label>
                <select
                  id="cpn-campaign"
                  required
                  value={couponCampaignId}
                  onChange={(e) => setCouponCampaignId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                >
                  <option value="">Kampanya seçin</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code}){c.isActive ? '' : ' – pasif'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cpn-user" className="block text-xs font-medium text-[#3B2418]">
                  Müşteri
                </label>
                <select
                  id="cpn-user"
                  required
                  value={couponUserId}
                  onChange={(e) => setCouponUserId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                >
                  <option value="">Müşteri seçin</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cpn-code" className="block text-xs font-medium text-[#3B2418]">
                  Kupon Kodu (boşsa otomatik üretilir)
                </label>
                <input
                  id="cpn-code"
                  maxLength={30}
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Örn. OMER-2027"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm font-mono uppercase"
                />
              </div>

              <div>
                <label htmlFor="cpn-max" className="block text-xs font-medium text-[#3B2418]">
                  Kupon Kullanım Limiti
                </label>
                <input
                  id="cpn-max"
                  type="number"
                  required
                  min={1}
                  max={1000}
                  step={1}
                  value={couponMaxUses}
                  onChange={(e) => setCouponMaxUses(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="cpn-exp" className="block text-xs font-medium text-[#3B2418]">
                  Son Kullanım Tarihi (isteğe bağlı)
                </label>
                <input
                  id="cpn-exp"
                  type="datetime-local"
                  value={couponExpiresAt}
                  onChange={(e) => setCouponExpiresAt(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingCoupon}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {savingCoupon ? 'Oluşturuluyor...' : 'Kupon Oluştur'}
                </button>
              </div>
            </div>
          </form>

          <section className="rounded-2xl bg-[#EFE8DC]/85 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#3B2418]">Tanımlı Kuponlar</h2>
              <select
                aria-label="Kampanyaya göre filtrele"
                value={couponFilterCampaign}
                onChange={(e) => setCouponFilterCampaign(e.target.value)}
                className="h-9 rounded-xl border border-[#E8DCCB] bg-white px-3 text-xs text-[#3B2418]"
              >
                <option value="">Tüm Kampanyalar</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Kupon Kodu</th>
                    <th className="py-2 pr-3 font-medium">Kampanya</th>
                    <th className="py-2 pr-3 font-medium">Müşteri</th>
                    <th className="py-2 pr-3 font-medium">Kullanım</th>
                    <th className="py-2 pr-3 font-medium">Son Kullanım</th>
                    <th className="py-2 pr-3 font-medium">Durum</th>
                    <th className="py-2 text-right font-medium">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DCCB]/70">
                  {coupons.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-sm text-[#5C5149]">
                        Henüz kişiye özel kupon oluşturulmamış.
                      </td>
                    </tr>
                  ) : (
                    coupons.map((coupon) => {
                      const expired = Boolean(
                        coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now(),
                      );
                      const exhausted = coupon.usedCount >= coupon.maxUses;
                      return (
                        <tr key={coupon.id} className={!coupon.isActive || expired ? 'opacity-60' : undefined}>
                          <td className="py-3 pr-3">
                            <span className="rounded-md bg-[#E8DCCB] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#3B2418]">
                              {coupon.code}
                            </span>
                          </td>
                          <td className="py-3 pr-3 text-xs text-[#5C5149]">
                            {coupon.campaignName ?? '-'}
                            {coupon.campaignCode && (
                              <p className="text-[11px] text-[#795548]">{coupon.campaignCode}</p>
                            )}
                          </td>
                          <td className="py-3 pr-3 text-xs text-[#5C5149]">
                            <p className="font-medium text-[#3B2418]">{coupon.customerName ?? '-'}</p>
                            <p className="text-[11px] text-[#795548]">{coupon.customerEmail}</p>
                          </td>
                          <td className="py-3 pr-3 text-xs tabular-nums text-[#5C5149]">
                            {coupon.usedCount} / {coupon.maxUses}
                          </td>
                          <td className="py-3 pr-3 text-xs text-[#5C5149]">
                            {coupon.expiresAt ? formatDateTime(coupon.expiresAt) : 'Süresiz'}
                          </td>
                          <td className="py-3 pr-3">
                            {expired ? (
                              <span className="rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-medium text-red-800">
                                Süresi doldu
                              </span>
                            ) : exhausted ? (
                              <span className="rounded-full bg-[#E8DCCB] px-2.5 py-1 text-[11px] font-medium text-[#795548]">
                                Kullanıldı
                              </span>
                            ) : (
                              <span
                                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                  coupon.isActive
                                    ? 'bg-[#3B2418] text-[#F7F3EC]'
                                    : 'bg-[#E8DCCB] text-[#795548]'
                                }`}
                              >
                                {coupon.isActive ? 'Aktif' : 'Pasif'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleCouponActive(coupon)}
                                title={coupon.isActive ? 'Pasifleştir' : 'Aktifleştir'}
                                aria-label={`${coupon.code} kuponunu ${coupon.isActive ? 'pasifleştir' : 'aktifleştir'}`}
                                className="rounded-lg p-1.5 text-[#3B2418] hover:bg-[#E8DCCB]"
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCoupon(coupon)}
                                title="Sil"
                                aria-label={`${coupon.code} kuponunu sil`}
                                className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'history' && (
        <section className="rounded-2xl bg-[#EFE8DC]/85 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#3B2418]">Kampanya ve Kupon Kullanım Geçmişi</h2>
              <p className="mt-1 text-xs text-[#5C5149]">
                Siparişlerde kullanılan kampanya ve kuponlar burada listelenir. İptal edilen
                siparişlerin kullanımları &ldquo;İptal&rdquo; olarak işaretlenir ve limitlere sayılmaz.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Kampanyaya göre filtrele"
                value={historyCampaignId}
                onChange={(e) => setHistoryCampaignId(e.target.value)}
                className="h-9 rounded-xl border border-[#E8DCCB] bg-white px-3 text-xs text-[#3B2418]"
              >
                <option value="">Tüm Kampanyalar</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Duruma göre filtrele"
                value={historyStatus}
                onChange={(e) => setHistoryStatus(e.target.value)}
                className="h-9 rounded-xl border border-[#E8DCCB] bg-white px-3 text-xs text-[#3B2418]"
              >
                <option value="">Tüm Durumlar</option>
                <option value="active">Aktif</option>
                <option value="cancelled">İptal</option>
              </select>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Tarih</th>
                  <th className="py-2 pr-3 font-medium">Kampanya / Kod</th>
                  <th className="py-2 pr-3 font-medium">Müşteri</th>
                  <th className="py-2 pr-3 font-medium">Sipariş</th>
                  <th className="py-2 pr-3 font-medium">İndirim</th>
                  <th className="py-2 pr-3 font-medium">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCB]/70">
                {redemptions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-sm text-[#5C5149]">
                      Filtrelere uygun kullanım kaydı bulunamadı.
                    </td>
                  </tr>
                ) : (
                  redemptions.map((row) => (
                    <tr key={row.id} className={row.status === 'cancelled' ? 'opacity-60' : undefined}>
                      <td className="whitespace-nowrap py-3 pr-3 text-xs text-[#5C5149] tabular-nums">
                        {formatDateTime(row.createdAt)}
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#5C5149]">
                        <p className="font-medium text-[#3B2418]">{row.campaignNameSnapshot || '-'}</p>
                        <span className="mt-0.5 inline-block rounded-md bg-[#E8DCCB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#3B2418]">
                          {row.codeSnapshot}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#5C5149]">
                        {row.customerName ? (
                          <>
                            <p className="font-medium text-[#3B2418]">{row.customerName}</p>
                            <p className="text-[11px] text-[#795548]">{row.customerEmail}</p>
                          </>
                        ) : (
                          <span className="text-[#795548]">Misafir</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#5C5149] tabular-nums">
                        {row.orderNumber ?? '-'}
                      </td>
                      <td className="py-3 pr-3 text-xs font-medium text-emerald-700 tabular-nums">
                        -{formatTRY(row.discountKurus)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            row.status === 'active'
                              ? 'bg-[#3B2418] text-[#F7F3EC]'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {row.status === 'active' ? 'Aktif' : 'İptal'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
