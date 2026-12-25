import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { CafeTable, ContactMessage, GalleryItem, Review } from '../../types';
import { formatTRY } from '../../utils/pricing';
import { SmartImage } from '../../components/SmartImage';

interface AdminCustomer {
  id: number;
  fullName: string;
  phone: string;
  email: string;
  role: string;
  status: 'active' | 'blocked';
  orderCount: number;
  totalSpentKurus: number;
}

export function AdminCustomersTab() {
  const { apiFetch, showToast } = useApp();
  const [rows, setRows] = useState<AdminCustomer[]>([]);

  const load = useCallback(async () => {
    const res = await apiFetch('/api/admin/customers');
    if (res.ok) {
      const data = await res.json();
      setRows(data.customers ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleStatus = async (c: AdminCustomer) => {
    const next = c.status === 'active' ? 'blocked' : 'active';
    const res = await apiFetch(`/api/admin/customers/${c.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      showToast('Müşteri durumu güncellendi.');
      setRows((prev) => prev.map((r) => (r.id === c.id ? { ...r, status: next } : r)));
    }
  };

  return (
    <div className="overflow-x-auto rounded-2xl bg-[#EFE8DC]/80 p-5">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
          <tr>
            <th className="py-2 pr-3 font-medium">Müşteri</th>
            <th className="py-2 pr-3 font-medium">İletişim</th>
            <th className="py-2 pr-3 font-medium">Sipariş</th>
            <th className="py-2 pr-3 font-medium">Harcama</th>
            <th className="py-2 pr-3 font-medium">Durum</th>
            <th className="py-2 text-right font-medium">İşlem</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E8DCCB]/70">
          {rows.map((c) => (
            <tr key={c.id}>
              <td className="py-3 pr-3 font-medium text-[#3B2418]">{c.fullName}</td>
              <td className="py-3 pr-3 text-xs text-[#5C5149]">{c.email} · {c.phone}</td>
              <td className="py-3 pr-3 tabular-nums">{c.orderCount}</td>
              <td className="py-3 pr-3 tabular-nums">{formatTRY(c.totalSpentKurus)}</td>
              <td className="py-3 pr-3 text-xs">{c.status === 'active' ? 'Aktif' : 'Engelli'}</td>
              <td className="py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleStatus(c)}
                  className="rounded-lg border border-[#3B2418]/25 px-3 py-1 text-xs text-[#3B2418] hover:bg-[#E8DCCB]"
                >
                  {c.status === 'active' ? 'Engelle' : 'Aktifleştir'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminReviewsTab() {
  const { apiFetch, showToast } = useApp();
  const [rows, setRows] = useState<Review[]>([]);

  const load = useCallback(async () => {
    const res = await apiFetch('/api/admin/reviews');
    if (res.ok) {
      const data = await res.json();
      setRows(data.reviews ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const patchReview = async (id: number, body: { isApproved?: boolean; isFeatured?: boolean }) => {
    const res = await apiFetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = await res.json();
      setRows((prev) => prev.map((r) => (r.id === id ? data.review : r)));
      showToast('Yorum güncellendi.');
    }
  };

  const remove = async (id: number) => {
    const res = await apiFetch(`/api/admin/reviews/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setRows((prev) => prev.filter((r) => r.id !== id));
      showToast('Yorum silindi.', 'info');
    }
  };

  return (
    <div className="space-y-4">
      {rows.map((r) => (
        <div key={r.id} className="rounded-2xl bg-[#EFE8DC]/85 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="font-semibold text-[#3B2418]">
                {r.customerName} <span className="font-normal text-[#795548]">· {r.customerTitle} · {r.rating}/5</span>
              </p>
              <p className="mt-2 text-sm text-[#5C5149]">{r.comment}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => patchReview(r.id, { isApproved: !r.isApproved })}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  r.isApproved ? 'bg-[#3B2418] text-[#F7F3EC]' : 'border border-[#3B2418]/25 text-[#3B2418]'
                }`}
              >
                {r.isApproved ? 'Onaylı' : 'Onayla'}
              </button>
              <button
                type="button"
                onClick={() => patchReview(r.id, { isFeatured: !r.isFeatured })}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  r.isFeatured ? 'bg-[#C89B5C] text-[#26160E]' : 'border border-[#3B2418]/25 text-[#3B2418]'
                }`}
              >
                {r.isFeatured ? 'Ana Sayfada' : 'Öne Çıkar'}
              </button>
              <button type="button" onClick={() => remove(r.id)} className="rounded-lg p-1.5 text-red-700 hover:bg-red-50">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminGalleryTab() {
  const { apiFetch, showToast } = useApp();
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Kahve');
  const [imageUrl, setImageUrl] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch('/api/admin/gallery');
    if (res.ok) {
      const data = await res.json();
      setItems(data.gallery ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/gallery', {
      method: 'POST',
      body: JSON.stringify({ title, category, imageUrl, altText: title }),
    });
    if (res.ok) {
      setTitle('');
      setImageUrl('');
      showToast('Galeri görseli eklendi.');
      void load();
    } else {
      showToast('Geçerli bir görsel URL girin.', 'error');
    }
  };

  const handleDelete = async (id: number) => {
    const res = await apiFetch(`/api/admin/gallery/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setItems((prev) => prev.filter((i) => i.id !== id));
      showToast('Görsel silindi.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 rounded-2xl bg-[#EFE8DC]/85 p-5 sm:grid-cols-4">
        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Görsel başlığı" className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm" />
        <input required value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Kategori (Kahve, Tatlılar...)" className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm" />
        <input required value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Görsel URL" className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm" />
        <button type="submit" className="h-10 rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC]">Görsel Ekle</button>
      </form>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.id} className="overflow-hidden rounded-2xl bg-[#EFE8DC]/85">
            <SmartImage src={item.imageUrl} alt={item.title} className="aspect-[4/3] w-full object-cover" />
            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <div>
                <p className="font-medium text-[#3B2418]">{item.title}</p>
                <p className="text-xs text-[#795548]">{item.category}</p>
              </div>
              <button type="button" onClick={() => handleDelete(item.id)} className="rounded-lg p-1.5 text-red-700 hover:bg-red-50">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminMessagesTab() {
  const { apiFetch, showToast } = useApp();
  const [rows, setRows] = useState<ContactMessage[]>([]);

  const load = useCallback(async () => {
    const res = await apiFetch('/api/admin/messages');
    if (res.ok) {
      const data = await res.json();
      setRows(data.messages ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: number) => {
    const res = await apiFetch(`/api/admin/messages/${id}/read`, { method: 'PATCH' });
    if (res.ok) setRows((prev) => prev.map((m) => (m.id === id ? { ...m, isRead: true } : m)));
  };

  const remove = async (id: number) => {
    const res = await apiFetch(`/api/admin/messages/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setRows((prev) => prev.filter((m) => m.id !== id));
      showToast('Mesaj silindi.', 'info');
    }
  };

  return (
    <div className="space-y-4">
      {rows.length === 0 ? (
        <p className="rounded-2xl bg-[#EFE8DC]/75 p-8 text-sm text-[#5C5149]">Henüz mesaj bulunmuyor.</p>
      ) : (
        rows.map((m) => (
          <div key={m.id} className="rounded-2xl bg-[#EFE8DC]/85 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-[#3B2418]">
                  {m.subject} {!m.isRead && <span className="ml-2 text-xs text-[#C89B5C]">· Yeni</span>}
                </p>
                <p className="text-xs text-[#795548]">{m.fullName} · {m.email}</p>
                <p className="mt-2 text-sm text-[#5C5149]">{m.message}</p>
              </div>
              <div className="flex gap-2">
                {!m.isRead && (
                  <button type="button" onClick={() => markRead(m.id)} className="rounded-lg bg-[#3B2418] px-3 py-1.5 text-xs text-[#F7F3EC]">
                    Okundu İşaretle
                  </button>
                )}
                <button type="button" onClick={() => remove(m.id)} className="rounded-lg p-1.5 text-red-700 hover:bg-red-50">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function AdminTablesTab() {
  const { apiFetch, showToast } = useApp();
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [tableNumber, setTableNumber] = useState(11);
  const [label, setLabel] = useState('');
  const [capacity, setCapacity] = useState(4);

  const load = useCallback(async () => {
    const res = await apiFetch('/api/admin/tables');
    if (res.ok) {
      const data = await res.json();
      setTables(data.tables ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/tables', {
      method: 'POST',
      body: JSON.stringify({ tableNumber: Number(tableNumber), label, capacity: Number(capacity) }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Masa eklenemedi.', 'error');
      return;
    }
    setLabel('');
    setTableNumber((n) => n + 1);
    showToast('Masa ve QR kodu oluşturuldu.');
    void load();
  };

  const handleDelete = async (id: number) => {
    const res = await apiFetch(`/api/admin/tables/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setTables((prev) => prev.filter((t) => t.id !== id));
      showToast('Masa silindi.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 rounded-2xl bg-[#EFE8DC]/85 p-5 sm:grid-cols-4">
        <input type="number" required min={1} value={tableNumber} onChange={(e) => setTableNumber(Number(e.target.value))} placeholder="Masa No" className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums" />
        <input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Masa Adı (Örn. Teras 11)" className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm" />
        <input type="number" required min={1} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} placeholder="Kapasite" className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums" />
        <button type="submit" className="h-10 rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC]">Masa Ekle</button>
      </form>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((t) => (
          <div key={t.id} className="flex flex-col items-center rounded-2xl bg-[#EFE8DC]/85 p-5 text-center">
            {t.qrDataUrl && (
              <img
                src={t.qrDataUrl}
                alt={`Masa ${t.tableNumber} QR Kodu`}
                className="h-40 w-40 rounded-xl border border-[#E8DCCB] bg-[#F7F3EC] p-2"
              />
            )}
            <h3 className="mt-3 font-display text-2xl font-semibold text-[#3B2418]">{t.label}</h3>
            <p className="text-xs text-[#795548] tabular-nums">Masa {t.tableNumber} · {t.capacity} Kişilik</p>
            <div className="mt-3 flex gap-2">
              {t.qrDataUrl && (
                <a
                  href={t.qrDataUrl}
                  download={`coffee-gonya-masa-${t.tableNumber}.png`}
                  className="rounded-lg bg-[#3B2418] px-3 py-1.5 text-xs font-medium text-[#F7F3EC]"
                >
                  QR İndir
                </a>
              )}
              <button type="button" onClick={() => handleDelete(t.id)} className="rounded-lg border border-red-300 px-3 py-1.5 text-xs text-red-700">
                Sil
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminSettingsTab() {
  const { apiFetch, refreshSettings, showToast } = useApp();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then((res) => res.json())
      .then((data) => setForm(data.settings ?? {}));
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings: form }),
    });
    setSaving(false);
    if (res.ok) {
      await refreshSettings();
      showToast('Site içerikleri ve genel ayarlar kaydedildi.');
    } else {
      const data = await res.json();
      showToast(data.error || 'Ayarlar kaydedilemedi.', 'error');
    }
  };

  const fields = [
    { key: 'cafe_name', label: 'Kafe Adı' },
    { key: 'hero_title', label: 'Ana Sayfa Başlığı' },
    { key: 'hero_subtitle', label: 'Ana Sayfa Alt Açıklaması', textarea: true },
    { key: 'about_title', label: 'Hakkımızda Başlığı' },
    { key: 'about_text', label: 'Hakkımızda Metni', textarea: true },
    { key: 'phone', label: 'Telefon' },
    { key: 'email', label: 'E-posta' },
    { key: 'address', label: 'Adres' },
    { key: 'instagram_url', label: 'Instagram Bağlantısı' },
    { key: 'working_hours_weekday', label: 'Hafta İçi Çalışma Saatleri' },
    { key: 'working_hours_weekend', label: 'Hafta Sonu Çalışma Saatleri' },
    { key: 'delivery_fee_kurus', label: 'Paket Servis Ücreti (Kuruş, örn: 3500 = 35 TL)' },
    { key: 'minimum_order_kurus', label: 'Minimum Sipariş Tutarı (Kuruş, örn: 18000 = 180 TL)' },
    { key: 'reservation_capacity', label: 'Saat Dilimi Başına Rezervasyon Kapasitesi (Kişi)' },
    { key: 'reservation_hours', label: 'Rezervasyon Saatleri (virgülle ayırın)' },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-5 rounded-2xl bg-[#EFE8DC]/85 p-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key} className={f.textarea ? 'md:col-span-2' : ''}>
            <label htmlFor={`set-${f.key}`} className="block text-xs font-medium text-[#3B2418]">
              {f.label}
            </label>
            {f.textarea ? (
              <textarea
                id={`set-${f.key}`}
                rows={3}
                value={form[f.key] ?? ''}
                onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#E8DCCB] bg-white p-3 text-sm"
              />
            ) : (
              <input
                id={`set-${f.key}`}
                value={form[f.key] ?? ''}
                onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
              />
            )}
          </div>
        ))}
        <div>
          <label htmlFor="set-orders" className="block text-xs font-medium text-[#3B2418]">
            Online Sipariş Alımı
          </label>
          <select
            id="set-orders"
            value={form['orders_enabled'] ?? 'true'}
            onChange={(e) => setForm((prev) => ({ ...prev, orders_enabled: e.target.value }))}
            className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm"
          >
            <option value="true">Açık</option>
            <option value="false">Kapalı</option>
          </select>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="h-11 rounded-xl bg-[#3B2418] px-7 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548]"
      >
        {saving ? 'Kaydediliyor...' : 'Ayarları Kaydet'}
      </button>
    </form>
  );
}
