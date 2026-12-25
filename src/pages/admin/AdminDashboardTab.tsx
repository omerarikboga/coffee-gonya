import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import type { Order, Reservation } from '../../types';
import {
  ORDER_STATUS_LABELS,
  RESERVATION_STATUS_LABELS,
  formatTRY,
} from '../../utils/pricing';

interface DashboardData {
  stats: {
    totalOrders: number;
    todayOrders: number;
    pendingOrders: number;
    totalReservations: number;
    pendingReservations: number;
    totalCustomers: number;
    totalProducts: number;
    dailyRevenueKurus: number;
    monthlyRevenueKurus: number;
    unreadMessages: number;
    pendingReviews: number;
  };
  chartData: Array<{ day: string; revenueTL: number; orderCount: number }>;
  recentOrders: Order[];
  recentReservations: Reservation[];
}

export function AdminDashboardTab() {
  const { apiFetch } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch('/api/admin/dashboard')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Panel verisi alınamadı'))))
      .then((payload) => setData(payload))
      .catch((err) => setError(err instanceof Error ? err.message : 'Hata oluştu.'));
  }, [apiFetch]);

  if (error) {
    return <div className="rounded-xl bg-red-50 p-5 text-sm text-red-700">{error}</div>;
  }
  if (!data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="h-24 animate-pulse rounded-2xl bg-[#E8DCCB]/60" />
        ))}
      </div>
    );
  }

  const s = data.stats;
  const kpis = [
    { label: 'Günlük Ciro', value: formatTRY(s.dailyRevenueKurus) },
    { label: 'Aylık Ciro', value: formatTRY(s.monthlyRevenueKurus) },
    { label: 'Toplam Sipariş', value: String(s.totalOrders) },
    { label: 'Bugünkü Sipariş', value: String(s.todayOrders) },
    { label: 'Bekleyen Sipariş', value: String(s.pendingOrders) },
    { label: 'Toplam Rezervasyon', value: String(s.totalReservations) },
    { label: 'Bekleyen Rezervasyon', value: String(s.pendingReservations) },
    { label: 'Toplam Müşteri', value: String(s.totalCustomers) },
    { label: 'Toplam Ürün', value: String(s.totalProducts) },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {kpis.map((item) => (
          <div key={item.label} className="rounded-2xl bg-[#EFE8DC]/85 p-5">
            <p className="text-xs font-medium text-[#795548]">{item.label}</p>
            <p className="mt-2 font-display text-3xl font-semibold text-[#3B2418] tabular-nums">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Revenue Chart */}
      <div className="rounded-2xl bg-[#EFE8DC]/80 p-6">
        <h2 className="font-display text-2xl font-semibold text-[#3B2418]">
          Son 7 Günlük Ciro (TL)
        </h2>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E8DCCB" />
              <XAxis dataKey="day" tick={{ fill: '#5C5149', fontSize: 12 }} />
              <YAxis tick={{ fill: '#5C5149', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#F7F3EC',
                  borderColor: '#E8DCCB',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="revenueTL" name="Ciro (TL)" fill="#3B2418" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl bg-[#EFE8DC]/80 p-6">
          <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Son Siparişler</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
                <tr>
                  <th className="py-2 pr-3 font-medium">No</th>
                  <th className="py-2 pr-3 font-medium">Müşteri</th>
                  <th className="py-2 pr-3 font-medium">Durum</th>
                  <th className="py-2 text-right font-medium">Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCB]/70">
                {data.recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#3B2418] tabular-nums">{o.orderNumber}</td>
                    <td className="py-2.5 pr-3 text-[#5C5149]">{o.customerName}</td>
                    <td className="py-2.5 pr-3 text-xs text-[#3B2418]">
                      {ORDER_STATUS_LABELS[o.status] || o.status}
                    </td>
                    <td className="py-2.5 text-right font-medium text-[#3B2418] tabular-nums">
                      {formatTRY(o.totalKurus)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl bg-[#EFE8DC]/80 p-6">
          <h2 className="font-display text-2xl font-semibold text-[#3B2418]">Son Rezervasyonlar</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Misafir</th>
                  <th className="py-2 pr-3 font-medium">Tarih</th>
                  <th className="py-2 pr-3 font-medium">Kişi</th>
                  <th className="py-2 text-right font-medium">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCB]/70">
                {data.recentReservations.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#3B2418]">{r.customerName}</td>
                    <td className="py-2.5 pr-3 text-[#5C5149] tabular-nums">
                      {r.date} {r.time}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{r.guestCount}</td>
                    <td className="py-2.5 text-right text-xs text-[#3B2418]">
                      {RESERVATION_STATUS_LABELS[r.status] || r.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
