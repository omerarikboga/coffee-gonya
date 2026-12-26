import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Order, Reservation } from '../../types';
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  RESERVATION_STATUS_LABELS,
  formatTRY,
} from '../../utils/pricing';

export function AdminOrdersTab() {
  const { apiFetch, showToast, principal } = useApp();
  const readOnly = principal?.role === 'staff';
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (dateFilter) params.set('date', dateFilter);
    const res = await apiFetch(`/api/admin/orders?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
  }, [apiFetch, search, statusFilter, dateFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateStatus = async (id: number, status: string) => {
    const res = await apiFetch(`/api/admin/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast('Sipariş durumu güncellendi.');
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
    } else {
      showToast('Durum güncellenemedi.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Sipariş no, müşteri veya telefon..."
          className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
        >
          <option value="all">Tüm Durumlar</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
        />
      </div>

      <div className="space-y-4">
        {orders.length === 0 ? (
          <p className="rounded-2xl bg-[#EFE8DC]/75 p-8 text-sm text-[#5C5149]">
            Filtrelere uygun sipariş bulunamadı.
          </p>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="rounded-2xl bg-[#EFE8DC]/85 p-5">
              <div className="flex flex-col justify-between gap-3 border-b border-[#E8DCCB] pb-3 sm:flex-row sm:items-center">
                <div className="text-sm">
                  <span className="font-semibold text-[#3B2418] tabular-nums">{o.orderNumber}</span>
                  <span className="mx-2 text-[#C89B5C]">·</span>
                  <span className="font-medium text-[#3B2418]">{o.customerName}</span>
                  <span className="mx-2 text-[#C89B5C]">·</span>
                  <span className="text-[#5C5149] tabular-nums">{o.customerPhone}</span>
                  <p className="mt-1 text-xs text-[#795548]">
                    {ORDER_TYPE_LABELS[o.orderType] || o.orderType}
                    {o.tableNumber ? ` (Masa ${o.tableNumber})` : ''}
                    {o.address ? ` · ${o.address}` : ''}
                  </p>
                </div>
                {readOnly ? (
                  <span className="inline-flex h-9 items-center rounded-xl border border-[#3B2418]/15 bg-white px-3 text-xs font-medium text-[#3B2418]">
                    {ORDER_STATUS_LABELS[o.status] || o.status}
                  </span>
                ) : (
                  <select
                    aria-label={`${o.orderNumber} durumu`}
                    value={o.status}
                    onChange={(e) => updateStatus(o.id, e.target.value)}
                    className="h-9 rounded-xl border border-[#3B2418]/25 bg-white px-3 text-xs font-medium text-[#3B2418]"
                  >
                    {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="mt-3 flex flex-wrap justify-between gap-3 text-sm">
                <div className="text-[#5C5149]">
                  {o.items?.map((it, idx) => (
                    <span key={idx} className="mr-4 inline-block">
                      {it.quantity}x {it.productNameSnapshot}
                    </span>
                  ))}
                  {o.note && <p className="mt-1 text-xs text-[#795548]">Not: {o.note}</p>}
                </div>
                <span className="font-semibold text-[#3B2418] tabular-nums">
                  {formatTRY(o.totalKurus)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminReservationsTab() {
  const { apiFetch, showToast, principal } = useApp();
  const readOnly = principal?.role === 'staff';
  const [rows, setRows] = useState<Reservation[]>([]);
  const [dateFilter, setDateFilter] = useState('');

  const load = useCallback(async () => {
    const query = dateFilter ? `?date=${encodeURIComponent(dateFilter)}` : '';
    const res = await apiFetch(`/api/admin/reservations${query}`);
    if (res.ok) {
      const data = await res.json();
      setRows(data.reservations ?? []);
    }
  }, [apiFetch, dateFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateStatus = async (id: number, status: string) => {
    const res = await apiFetch(`/api/admin/reservations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast('Rezervasyon güncellendi.');
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-10 rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
        />
        {dateFilter && (
          <button type="button" onClick={() => setDateFilter('')} className="text-xs text-[#795548] underline">
            Filtreyi Temizle
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl bg-[#EFE8DC]/80 p-5">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
            <tr>
              <th className="py-2 pr-3 font-medium">No</th>
              <th className="py-2 pr-3 font-medium">Müşteri</th>
              <th className="py-2 pr-3 font-medium">Tarih / Saat</th>
              <th className="py-2 pr-3 font-medium">Kişi</th>
              <th className="py-2 pr-3 font-medium">Durum</th>
              {!readOnly && <th className="py-2 text-right font-medium">İşlem</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8DCCB]/70">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="py-3 pr-3 font-medium text-[#3B2418] tabular-nums">{r.reservationNumber}</td>
                <td className="py-3 pr-3">
                  <p className="font-medium text-[#3B2418]">{r.customerName}</p>
                  <p className="text-xs text-[#795548]">{r.customerPhone} · {r.customerEmail}</p>
                  {r.specialRequest && <p className="text-xs text-[#5C5149]">İstek: {r.specialRequest}</p>}
                </td>
                <td className="py-3 pr-3 tabular-nums">{r.date} {r.time}</td>
                <td className="py-3 pr-3 tabular-nums">{r.guestCount}</td>
                <td className="py-3 pr-3 text-xs font-medium text-[#3B2418]">
                  {RESERVATION_STATUS_LABELS[r.status] || r.status}
                </td>
                {!readOnly && (
                  <td className="py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button type="button" onClick={() => updateStatus(r.id, 'confirmed')} className="rounded-lg bg-[#3B2418] px-2.5 py-1 text-xs text-[#F7F3EC]">Onayla</button>
                      <button type="button" onClick={() => updateStatus(r.id, 'rejected')} className="rounded-lg border border-red-300 px-2.5 py-1 text-xs text-red-700">Reddet</button>
                      <button type="button" onClick={() => updateStatus(r.id, 'completed')} className="rounded-lg border border-[#3B2418]/25 px-2.5 py-1 text-xs text-[#3B2418]">Tamamlandı</button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
