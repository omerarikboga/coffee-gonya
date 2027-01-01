import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Gift, History, Pencil, Plus, Save, Trash2, UserPlus, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { LoyaltyTransaction, Product, Reward } from '../../types';
import {
  LOYALTY_TX_TYPES,
  LOYALTY_TX_TYPE_LABELS,
  REWARD_TYPE_LABELS,
  formatPoints,
  type LoyaltyTxType,
  type RewardType,
} from '../../utils/loyalty';
import { formatTRY, tlToKurus } from '../../utils/pricing';

interface LoyaltyCustomer {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  status: string;
  points: number;
  totalEarned: number;
  totalSpent: number;
  txCount: number;
  lastTransactionAt: string | null;
}

interface RewardFormState {
  id: number | null;
  name: string;
  description: string;
  pointsCost: string;
  type: RewardType;
  discountTl: string;
  productId: string;
  isActive: boolean;
  sortOrder: string;
}

const EMPTY_REWARD_FORM: RewardFormState = {
  id: null,
  name: '',
  description: '',
  pointsCost: '100',
  type: 'discount',
  discountTl: '10',
  productId: '',
  isActive: true,
  sortOrder: '0',
};

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('tr-TR');
}

function rewardBenefitLabel(reward: Reward): string {
  if (reward.type === 'free_product') {
    return `Ücretsiz ${reward.productName ?? 'ürün'}`;
  }
  return `${formatTRY(reward.discountKurus)} indirim`;
}

export function AdminLoyaltyTab() {
  const { apiFetch, showToast } = useApp();

  // Puan kazanım ayarları
  const [enabled, setEnabled] = useState(true);
  const [earnRate, setEarnRate] = useState('1');
  const [savingSettings, setSavingSettings] = useState(false);

  // Ödüller
  const [rewardList, setRewardList] = useState<Reward[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [rewardForm, setRewardForm] = useState<RewardFormState | null>(null);
  const [savingReward, setSavingReward] = useState(false);

  // Müşteri puanları
  const [customers, setCustomers] = useState<LoyaltyCustomer[]>([]);
  const [adjustTarget, setAdjustTarget] = useState<LoyaltyCustomer | null>(null);
  const [adjustDirection, setAdjustDirection] = useState<'add' | 'deduct'>('add');
  const [adjustAmount, setAdjustAmount] = useState('50');
  const [adjustNote, setAdjustNote] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Puan geçmişi
  const [transactions, setTransactions] = useState<LoyaltyTransaction[]>([]);
  const [txTypeFilter, setTxTypeFilter] = useState('');
  const [txCustomerFilter, setTxCustomerFilter] = useState<number | null>(null);

  const loadSettings = useCallback(async () => {
    const res = await apiFetch('/api/admin/loyalty/settings');
    if (res.ok) {
      const data = await res.json();
      setEnabled(Boolean(data.enabled));
      setEarnRate(String(data.earnRate ?? 1));
    }
  }, [apiFetch]);

  const loadRewards = useCallback(async () => {
    const res = await apiFetch('/api/admin/loyalty/rewards');
    if (res.ok) {
      const data = await res.json();
      setRewardList(data.rewards ?? []);
    }
  }, [apiFetch]);

  const loadCustomers = useCallback(async () => {
    const res = await apiFetch('/api/admin/loyalty/customers');
    if (res.ok) {
      const data = await res.json();
      setCustomers(data.customers ?? []);
    }
  }, [apiFetch]);

  const loadTransactions = useCallback(async () => {
    const params = new URLSearchParams();
    if (txTypeFilter) params.set('type', txTypeFilter);
    if (txCustomerFilter) params.set('userId', String(txCustomerFilter));
    const res = await apiFetch(`/api/admin/loyalty/transactions?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setTransactions(data.transactions ?? []);
    }
  }, [apiFetch, txTypeFilter, txCustomerFilter]);

  useEffect(() => {
    void loadSettings();
    void loadRewards();
    void loadCustomers();
  }, [loadSettings, loadRewards, loadCustomers]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    apiFetch('/api/admin/products')
      .then((res) => (res.ok ? res.json() : { products: [] }))
      .then((data) => setProducts(data.products ?? []))
      .catch(() => setProducts([]));
  }, [apiFetch]);

  // --- Ayarlar ---
  const saveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const rate = Number(earnRate);
    if (!Number.isInteger(rate) || rate < 0 || rate > 100) {
      showToast('Puan kazanım oranı 0 ile 100 arasında tam sayı olmalıdır.', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      const res = await apiFetch('/api/admin/loyalty/settings', {
        method: 'PUT',
        body: JSON.stringify({ enabled, earnRate: rate }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Ayar kaydedilemedi.', 'error');
        return;
      }
      showToast(data.message || 'Sadakat ayarları kaydedildi.');
    } catch {
      showToast('Bağlantı hatası.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // --- Ödüller ---
  const openNewReward = () => {
    setRewardForm({
      ...EMPTY_REWARD_FORM,
      productId: products[0] ? String(products[0].id) : '',
      sortOrder: String(rewardList.length + 1),
    });
  };

  const openEditReward = (reward: Reward) => {
    setRewardForm({
      id: reward.id,
      name: reward.name,
      description: reward.description,
      pointsCost: String(reward.pointsCost),
      type: reward.type === 'free_product' ? 'free_product' : 'discount',
      discountTl: reward.discountKurus > 0 ? String(reward.discountKurus / 100) : '',
      productId: reward.productId ? String(reward.productId) : '',
      isActive: reward.isActive,
      sortOrder: String(reward.sortOrder),
    });
  };

  const saveReward = async (e: FormEvent) => {
    e.preventDefault();
    if (!rewardForm) return;

    const pointsCost = Number(rewardForm.pointsCost);
    if (!Number.isInteger(pointsCost) || pointsCost < 1) {
      showToast('Gerekli puan en az 1 olmalıdır.', 'error');
      return;
    }

    let discountKurus = 0;
    if (rewardForm.type === 'discount') {
      try {
        discountKurus = tlToKurus(rewardForm.discountTl);
      } catch {
        showToast('Geçerli bir indirim tutarı girin.', 'error');
        return;
      }
      if (discountKurus < 100) {
        showToast('İndirim tutarı en az 1 TL olmalıdır.', 'error');
        return;
      }
    } else if (!rewardForm.productId) {
      showToast('Ücretsiz ürün ödülü için bir ürün seçmelisiniz.', 'error');
      return;
    }

    const payload = {
      name: rewardForm.name,
      description: rewardForm.description,
      pointsCost,
      type: rewardForm.type,
      discountKurus: rewardForm.type === 'discount' ? discountKurus : 0,
      productId: rewardForm.type === 'free_product' ? Number(rewardForm.productId) : null,
      isActive: rewardForm.isActive,
      sortOrder: Math.max(0, Math.floor(Number(rewardForm.sortOrder) || 0)),
    };

    setSavingReward(true);
    try {
      const res = await apiFetch(
        rewardForm.id ? `/api/admin/loyalty/rewards/${rewardForm.id}` : '/api/admin/loyalty/rewards',
        { method: rewardForm.id ? 'PUT' : 'POST', body: JSON.stringify(payload) },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Ödül kaydedilemedi.', 'error');
        return;
      }
      setRewardForm(null);
      showToast(rewardForm.id ? 'Ödül güncellendi.' : 'Yeni ödül eklendi.');
      await loadRewards();
    } catch {
      showToast('Bağlantı hatası.', 'error');
    } finally {
      setSavingReward(false);
    }
  };

  const toggleRewardActive = async (reward: Reward) => {
    if (reward.type === 'free_product' && !reward.productId) {
      showToast('Ödülün ürünü silinmiş. Lütfen ödülü düzenleyip yeni bir ürün seçin.', 'error');
      return;
    }
    const res = await apiFetch(`/api/admin/loyalty/rewards/${reward.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: reward.name,
        description: reward.description,
        pointsCost: reward.pointsCost,
        type: reward.type,
        discountKurus: reward.discountKurus,
        productId: reward.productId,
        isActive: !reward.isActive,
        sortOrder: reward.sortOrder,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast(reward.isActive ? 'Ödül pasif yapıldı.' : 'Ödül aktifleştirildi.');
      await loadRewards();
    } else {
      showToast(data.error || 'Ödül güncellenemedi.', 'error');
    }
  };

  const deleteReward = async (reward: Reward) => {
    if (!window.confirm(`"${reward.name}" ödülü silinsin mi? Geçmiş işlem kayıtları korunur.`)) {
      return;
    }
    const res = await apiFetch(`/api/admin/loyalty/rewards/${reward.id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Ödül silindi.', 'info');
      await loadRewards();
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Ödül silinemedi.', 'error');
    }
  };

  // --- Manuel puan işlemi ---
  const submitAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const amount = Number(adjustAmount);
    if (!Number.isInteger(amount) || amount < 1) {
      showToast('Puan miktarı en az 1 olmalıdır.', 'error');
      return;
    }
    if (adjustNote.trim().length < 2) {
      showToast('Lütfen işlem açıklaması yazın.', 'error');
      return;
    }
    setSavingAdjust(true);
    try {
      const res = await apiFetch(`/api/admin/loyalty/customers/${adjustTarget.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({
          direction: adjustDirection,
          amount,
          description: adjustNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Puan işlemi yapılamadı.', 'error');
        return;
      }
      showToast(
        `${adjustTarget.fullName}: ${amount} puan ${adjustDirection === 'add' ? 'eklendi' : 'düşüldü'}. Yeni bakiye: ${data.user?.points ?? '?'} puan.`,
      );
      setAdjustTarget(null);
      setAdjustNote('');
      await Promise.all([loadCustomers(), loadTransactions()]);
    } catch {
      showToast('Bağlantı hatası.', 'error');
    } finally {
      setSavingAdjust(false);
    }
  };

  const showCustomerHistory = (customerId: number) => {
    setTxCustomerFilter(customerId);
    document.getElementById('loyalty-transactions')?.scrollIntoView({ behavior: 'smooth' });
  };

  const selectedFilterCustomer = customers.find((c) => c.id === txCustomerFilter) ?? null;
  const earnRateNumber = Number(earnRate);
  const exampleEarned =
    Number.isFinite(earnRateNumber) && earnRateNumber > 0
      ? Math.floor(150 * earnRateNumber)
      : 0;

  return (
    <div className="space-y-8">
      {/* 1. Puan kazanım ayarı */}
      <form onSubmit={saveSettings} className="rounded-2xl bg-[#EFE8DC]/85 p-5">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4 text-[#795548]" />
          <h2 className="text-sm font-semibold text-[#3B2418]">Puan Kazanım Ayarı</h2>
        </div>
        <p className="mt-1 text-xs text-[#5C5149]">
          Puanlar, giriş yapmış müşterilerin siparişleri <strong>Teslim Edildi</strong> durumuna
          geçtiğinde otomatik olarak hesaba eklenir. Puan hesabında teslimat ücreti ve ödül
          indirimi hariç tutulur.
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#3B2418]">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-[#E8DCCB] accent-[#3B2418]"
            />
            Sadakat ve puan sistemi aktif
          </label>

          <div>
            <label htmlFor="loyalty-earn-rate" className="block text-xs font-medium text-[#3B2418]">
              Her 1 TL harcamaya kazanılan puan
            </label>
            <input
              id="loyalty-earn-rate"
              type="number"
              min={0}
              max={100}
              step={1}
              required
              value={earnRate}
              onChange={(e) => setEarnRate(e.target.value)}
              className="mt-1 h-10 w-40 rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
            />
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingSettings ? 'Kaydediliyor...' : 'Ayarı Kaydet'}
          </button>
        </div>

        <p className="mt-3 text-xs text-[#795548]">
          Örnek: 150 TL&apos;lik bir sipariş teslim edildiğinde müşteri{' '}
          <strong className="text-[#3B2418] tabular-nums">{exampleEarned} puan</strong> kazanır.
        </p>
      </form>

      {/* 2. Ödüller */}
      <section className="rounded-2xl bg-[#EFE8DC]/85 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#3B2418]">Ödüller</h2>
            <p className="mt-1 text-xs text-[#5C5149]">
              Müşteriler yeterli puana ulaştığında ödülü sipariş sırasında kullanabilir. Ödüller
              sabit indirim veya ücretsiz ürün olarak tanımlanabilir.
            </p>
          </div>
          {!rewardForm && (
            <button
              type="button"
              onClick={openNewReward}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#3B2418] px-4 text-xs font-medium text-[#F7F3EC] hover:bg-[#795548]"
            >
              <Plus className="h-4 w-4" />
              Yeni Ödül
            </button>
          )}
        </div>

        {rewardForm && (
          <form onSubmit={saveReward} className="mt-4 rounded-xl border border-[#E8DCCB] bg-white/70 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3B2418]">
                {rewardForm.id ? 'Ödülü Düzenle' : 'Yeni Ödül Tanımla'}
              </h3>
              <button
                type="button"
                onClick={() => setRewardForm(null)}
                aria-label="Formu kapat"
                className="rounded-lg p-1 text-[#795548] hover:bg-[#EFE8DC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <label htmlFor="reward-name" className="block text-xs font-medium text-[#3B2418]">
                  Ödül Adı
                </label>
                <input
                  id="reward-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={rewardForm.name}
                  onChange={(e) => setRewardForm({ ...rewardForm, name: e.target.value })}
                  placeholder="Örn. Ücretsiz Latte"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="reward-points" className="block text-xs font-medium text-[#3B2418]">
                  Gerekli Puan
                </label>
                <input
                  id="reward-points"
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  step={1}
                  value={rewardForm.pointsCost}
                  onChange={(e) => setRewardForm({ ...rewardForm, pointsCost: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="reward-type" className="block text-xs font-medium text-[#3B2418]">
                  Ödül Türü
                </label>
                <select
                  id="reward-type"
                  value={rewardForm.type}
                  onChange={(e) =>
                    setRewardForm({ ...rewardForm, type: e.target.value as RewardType })
                  }
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                >
                  <option value="discount">{REWARD_TYPE_LABELS.discount}</option>
                  <option value="free_product">{REWARD_TYPE_LABELS.free_product}</option>
                </select>
              </div>

              {rewardForm.type === 'discount' ? (
                <div>
                  <label htmlFor="reward-discount" className="block text-xs font-medium text-[#3B2418]">
                    İndirim Tutarı (TL)
                  </label>
                  <input
                    id="reward-discount"
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={rewardForm.discountTl}
                    onChange={(e) => setRewardForm({ ...rewardForm, discountTl: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="reward-product" className="block text-xs font-medium text-[#3B2418]">
                    Ücretsiz Ürün
                  </label>
                  <select
                    id="reward-product"
                    required
                    value={rewardForm.productId}
                    onChange={(e) => setRewardForm({ ...rewardForm, productId: e.target.value })}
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
                <label htmlFor="reward-sort" className="block text-xs font-medium text-[#3B2418]">
                  Sıra
                </label>
                <input
                  id="reward-sort"
                  type="number"
                  min={0}
                  max={999}
                  step={1}
                  value={rewardForm.sortOrder}
                  onChange={(e) => setRewardForm({ ...rewardForm, sortOrder: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="reward-desc" className="block text-xs font-medium text-[#3B2418]">
                  Açıklama (isteğe bağlı)
                </label>
                <input
                  id="reward-desc"
                  maxLength={400}
                  value={rewardForm.description}
                  onChange={(e) => setRewardForm({ ...rewardForm, description: e.target.value })}
                  placeholder="Müşteri panelinde görünecek kısa açıklama"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-[#3B2418]">
                <input
                  type="checkbox"
                  checked={rewardForm.isActive}
                  onChange={(e) => setRewardForm({ ...rewardForm, isActive: e.target.checked })}
                  className="h-4 w-4 rounded border-[#E8DCCB] accent-[#3B2418]"
                />
                Ödül aktif
              </label>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={savingReward}
                className="h-10 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
              >
                {savingReward ? 'Kaydediliyor...' : rewardForm.id ? 'Ödülü Güncelle' : 'Ödülü Ekle'}
              </button>
              <button
                type="button"
                onClick={() => setRewardForm(null)}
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
                <th className="py-2 pr-3 font-medium">Ödül</th>
                <th className="py-2 pr-3 font-medium">Tür / Karşılık</th>
                <th className="py-2 pr-3 font-medium">Gerekli Puan</th>
                <th className="py-2 pr-3 font-medium">Durum</th>
                <th className="py-2 text-right font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCCB]/70">
              {rewardList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-[#5C5149]">
                    Henüz ödül tanımlanmamış. &ldquo;Yeni Ödül&rdquo; ile ilk ödülünüzü ekleyin.
                  </td>
                </tr>
              ) : (
                rewardList.map((reward) => {
                  const productMissing = reward.type === 'free_product' && !reward.productId;
                  return (
                    <tr key={reward.id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-[#3B2418]">{reward.name}</p>
                        {reward.description && (
                          <p className="text-xs text-[#795548]">{reward.description}</p>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#5C5149]">
                        <span className="mr-1.5 rounded-full bg-[#E8DCCB] px-2 py-0.5 text-[11px] font-medium text-[#3B2418]">
                          {REWARD_TYPE_LABELS[reward.type as RewardType] ?? reward.type}
                        </span>
                        {rewardBenefitLabel(reward)}
                        {productMissing && (
                          <p className="mt-1 text-[11px] text-red-700">
                            Ürün silinmiş, lütfen ödülü düzenleyin.
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 tabular-nums">{formatPoints(reward.pointsCost)}</td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            reward.isActive
                              ? 'bg-[#3B2418] text-[#F7F3EC]'
                              : 'bg-[#E8DCCB] text-[#795548]'
                          }`}
                        >
                          {reward.isActive ? 'Aktif' : 'Pasif'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void toggleRewardActive(reward)}
                            className="rounded-lg border border-[#3B2418]/25 px-2.5 py-1 text-xs text-[#3B2418] hover:bg-[#E8DCCB]"
                          >
                            {reward.isActive ? 'Pasif Yap' : 'Aktifleştir'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditReward(reward)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#3B2418]/25 px-2.5 py-1 text-xs text-[#3B2418] hover:bg-[#E8DCCB]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Düzenle
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteReward(reward)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Sil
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

      {/* 3. Müşteri puanları */}
      <section className="rounded-2xl bg-[#EFE8DC]/85 p-5">
        <h2 className="text-sm font-semibold text-[#3B2418]">Müşteri Puanları</h2>
        <p className="mt-1 text-xs text-[#5C5149]">
          Müşterilerin güncel puan bakiyelerini görüntüleyin; hediye, düzeltme veya iptal için
          manuel puan ekleyin ya da düşün.
        </p>

        {adjustTarget && (
          <form
            onSubmit={submitAdjust}
            className="mt-4 rounded-xl border border-[#C89B5C] bg-white/80 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#3B2418]">
                {adjustTarget.fullName} · Güncel bakiye: {formatPoints(adjustTarget.points)}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                aria-label="Puan işlemini kapat"
                className="rounded-lg p-1 text-[#795548] hover:bg-[#EFE8DC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="adjust-direction" className="block text-xs font-medium text-[#3B2418]">
                  İşlem
                </label>
                <select
                  id="adjust-direction"
                  value={adjustDirection}
                  onChange={(e) => setAdjustDirection(e.target.value as 'add' | 'deduct')}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                >
                  <option value="add">Puan Ekle</option>
                  <option value="deduct">Puan Düş</option>
                </select>
              </div>
              <div>
                <label htmlFor="adjust-amount" className="block text-xs font-medium text-[#3B2418]">
                  Puan Miktarı
                </label>
                <input
                  id="adjust-amount"
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  step={1}
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="adjust-note" className="block text-xs font-medium text-[#3B2418]">
                  Açıklama
                </label>
                <input
                  id="adjust-note"
                  required
                  minLength={2}
                  maxLength={200}
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="Örn. Kampanya ödülü / Hatalı puan düzeltmesi"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
                />
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={savingAdjust}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {savingAdjust
                  ? 'İşleniyor...'
                  : adjustDirection === 'add'
                    ? 'Puanı Ekle'
                    : 'Puanı Düş'}
              </button>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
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
                <th className="py-2 pr-3 font-medium">Müşteri</th>
                <th className="py-2 pr-3 font-medium">Puan Bakiyesi</th>
                <th className="py-2 pr-3 font-medium">Toplam Kazanılan</th>
                <th className="py-2 pr-3 font-medium">Toplam Harcanan</th>
                <th className="py-2 text-right font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCCB]/70">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-[#5C5149]">
                    Henüz kayıtlı müşteri bulunmuyor.
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr key={customer.id}>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-[#3B2418]">{customer.fullName}</p>
                      <p className="text-xs text-[#795548]">
                        {customer.email}
                        {customer.phone ? ` · ${customer.phone}` : ''}
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="font-semibold text-[#3B2418] tabular-nums">
                        {formatPoints(customer.points)}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs text-[#5C5149] tabular-nums">
                      +{formatPoints(customer.totalEarned)}
                    </td>
                    <td className="py-3 pr-3 text-xs text-[#5C5149] tabular-nums">
                      -{formatPoints(customer.totalSpent)}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(customer);
                            setAdjustDirection('add');
                            setAdjustAmount('50');
                            setAdjustNote('');
                          }}
                          className="rounded-lg bg-[#3B2418] px-2.5 py-1 text-xs text-[#F7F3EC] hover:bg-[#795548]"
                        >
                          Puan Ekle / Düş
                        </button>
                        <button
                          type="button"
                          onClick={() => showCustomerHistory(customer.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#3B2418]/25 px-2.5 py-1 text-xs text-[#3B2418] hover:bg-[#E8DCCB]"
                        >
                          <History className="h-3.5 w-3.5" />
                          Geçmiş
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Puan kullanım geçmişi */}
      <section id="loyalty-transactions" className="rounded-2xl bg-[#EFE8DC]/85 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#3B2418]">Puan Kullanım Geçmişi</h2>
            <p className="mt-1 text-xs text-[#5C5149]">
              Sipariş puanları, ödül kullanımları, iadeler ve manuel puan işlemlerinin tümü.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Puan hareketi türü"
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#E8DCCB] bg-white px-3 text-xs"
            >
              <option value="">Tüm İşlem Türleri</option>
              {LOYALTY_TX_TYPES.map((t) => (
                <option key={t} value={t}>
                  {LOYALTY_TX_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <select
              aria-label="Müşteri filtresi"
              value={txCustomerFilter ?? ''}
              onChange={(e) =>
                setTxCustomerFilter(e.target.value ? Number(e.target.value) : null)
              }
              className="h-9 max-w-56 rounded-xl border border-[#E8DCCB] bg-white px-3 text-xs"
            >
              <option value="">Tüm Müşteriler</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
            {(txTypeFilter || txCustomerFilter) && (
              <button
                type="button"
                onClick={() => {
                  setTxTypeFilter('');
                  setTxCustomerFilter(null);
                }}
                className="text-xs text-[#795548] underline"
              >
                Filtreyi Temizle
              </button>
            )}
          </div>
        </div>

        {txCustomerFilter && selectedFilterCustomer && (
          <p className="mt-3 text-xs text-[#795548]">
            Yalnızca <strong className="text-[#3B2418]">{selectedFilterCustomer.fullName}</strong>{' '}
            adlı müşterinin hareketleri gösteriliyor.
          </p>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
              <tr>
                <th className="py-2 pr-3 font-medium">Tarih</th>
                <th className="py-2 pr-3 font-medium">Müşteri</th>
                <th className="py-2 pr-3 font-medium">Tür</th>
                <th className="py-2 pr-3 font-medium">Puan</th>
                <th className="py-2 pr-3 font-medium">Açıklama</th>
                <th className="py-2 font-medium">Sipariş</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCCB]/70">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-sm text-[#5C5149]">
                    Filtrelere uygun puan hareketi bulunamadı.
                  </td>
                </tr>
              ) : (
                transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap py-3 pr-3 text-xs text-[#5C5149] tabular-nums">
                      {formatDateTime(t.createdAt)}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-[#3B2418]">{t.customerName ?? '-'}</p>
                      {t.customerEmail && (
                        <p className="text-xs text-[#795548]">{t.customerEmail}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-3 text-xs text-[#3B2418]">
                      {LOYALTY_TX_TYPE_LABELS[t.type as LoyaltyTxType] ?? t.type}
                    </td>
                    <td
                      className={`whitespace-nowrap py-3 pr-3 font-semibold tabular-nums ${
                        t.points >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {t.points > 0 ? '+' : ''}
                      {t.points} puan
                    </td>
                    <td className="py-3 pr-3 text-xs text-[#5C5149]">
                      {t.description}
                      {t.adminName && (
                        <span className="block text-[11px] text-[#795548]">
                          İşlemi yapan: {t.adminName}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 text-xs text-[#795548] tabular-nums">
                      {t.orderNumber ?? '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
