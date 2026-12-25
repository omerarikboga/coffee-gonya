import { FormEvent, useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Search, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Reservation } from '../types';
import { RESERVATION_STATUS_LABELS } from '../utils/pricing';

interface SlotInfo {
  time: string;
  capacity: number;
  usedSeats: number;
  remainingSeats: number;
}

export function ReservationPage() {
  const { principal, showToast } = useApp();
  const today = new Date().toISOString().slice(0, 10);

  const [tab, setTab] = useState<'new' | 'track'>('new');
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [time, setTime] = useState('');
  const [guestCount, setGuestCount] = useState(2);
  const [customerName, setCustomerName] = useState(principal?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(principal?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(principal?.email || '');
  const [specialRequest, setSpecialRequest] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Track state
  const [trackNumber, setTrackNumber] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [tracked, setTracked] = useState<Reservation | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  useEffect(() => {
    if (principal) {
      setCustomerName((v) => v || principal.fullName || '');
      setCustomerPhone((v) => v || principal.phone || '');
      setCustomerEmail((v) => v || principal.email || '');
    }
  }, [principal]);

  useEffect(() => {
    if (!date) return;
    fetch(`/api/reservations/availability?date=${encodeURIComponent(date)}`)
      .then((res) => res.json())
      .then((data) => {
        const list: SlotInfo[] = data.slots ?? [];
        setSlots(list);
        if (!list.some((s) => s.time === time)) {
          const firstOpen = list.find((s) => s.remainingSeats >= guestCount);
          setTime(firstOpen?.time || list[0]?.time || '');
        }
      })
      .catch((err) => console.error('Availability error:', err));
  }, [date]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          date,
          time,
          guestCount: Number(guestCount),
          specialRequest,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Rezervasyon oluşturulamadı.');
        return;
      }
      setConfirmed(data.reservation);
      showToast('Rezervasyon talebiniz alındı.');
    } catch {
      setError('Sunucu bağlantı hatası.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTracked(null);
    try {
      const res = await fetch(
        `/api/reservations/track?number=${encodeURIComponent(trackNumber)}&phone=${encodeURIComponent(trackPhone)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setTrackError(data.error || 'Rezervasyon bulunamadı.');
        return;
      }
      setTracked(data.reservation);
    } catch {
      setTrackError('Sorgulama sırasında hata oluştu.');
    }
  };

  const handlePublicCancel = async () => {
    if (!tracked) return;
    try {
      const res = await fetch('/api/reservations/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationNumber: tracked.reservationNumber,
          phone: trackPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTrackError(data.error || 'İptal edilemedi.');
        return;
      }
      setTracked(data.reservation);
      showToast('Rezervasyonunuz iptal edildi.', 'info');
    } catch {
      setTrackError('İptal işlemi başarısız.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-[#E8DCCB] pb-8">
        <p className="text-xs font-medium tracking-wider text-[#795548]">Masa Rezervasyonu</p>
        <h1 className="mt-1 font-display text-4xl font-semibold text-[#3B2418] sm:text-5xl">
          Masanızı Ayırtın
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-[#5C5149] sm:text-base">
          Anlık müsaitlik kontrolüyle istediğiniz tarih ve saat için masa talebinizi oluşturun veya mevcut rezervasyonunuzu sorgulayın.
        </p>

        <div className="mt-6 inline-flex rounded-xl bg-[#EFE8DC] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('new');
              setConfirmed(null);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'new' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
            }`}
          >
            Yeni Rezervasyon
          </button>
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'track' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
            }`}
          >
            Rezervasyon Sorgula / İptal
          </button>
        </div>
      </div>

      {tab === 'new' ? (
        confirmed ? (
          <div className="mt-10 rounded-2xl bg-[#EFE8DC] p-8 sm:p-10 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#3B2418]" />
            <h2 className="mt-4 font-display text-3xl font-semibold text-[#3B2418]">
              Rezervasyon Talebiniz Alındı
            </h2>
            <p className="mt-2 text-sm text-[#5C5149]">
              Rezervasyon numaranızı saklayarak durumunu dilediğiniz zaman sorgulayabilirsiniz.
            </p>

            <div className="mx-auto mt-6 max-w-md rounded-xl border border-[#C89B5C]/40 bg-[#F7F3EC] p-5 text-left text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-[#795548]">Rezervasyon No</span>
                <span className="font-semibold text-[#3B2418] tabular-nums">
                  {confirmed.reservationNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Tarih & Saat</span>
                <span className="font-medium text-[#3B2418] tabular-nums">
                  {confirmed.date} · {confirmed.time}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Kişi Sayısı</span>
                <span className="font-medium text-[#3B2418] tabular-nums">
                  {confirmed.guestCount} Kişi
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Durum</span>
                <span className="font-medium text-[#3B2418]">
                  {RESERVATION_STATUS_LABELS[confirmed.status] || confirmed.status}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setConfirmed(null);
                setSpecialRequest('');
              }}
              className="mt-7 h-11 rounded-xl bg-[#3B2418] px-6 text-sm font-medium text-[#F7F3EC]"
            >
              Yeni Rezervasyon Oluştur
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="res-date" className="flex items-center gap-1.5 text-sm font-medium text-[#3B2418]">
                    <CalendarDays className="h-4 w-4 text-[#C89B5C]" />
                    Tarih
                  </label>
                  <input
                    id="res-date"
                    type="date"
                    required
                    min={today}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="res-guests" className="flex items-center gap-1.5 text-sm font-medium text-[#3B2418]">
                    <Users className="h-4 w-4 text-[#C89B5C]" />
                    Kişi Sayısı
                  </label>
                  <select
                    id="res-guests"
                    value={guestCount}
                    onChange={(e) => setGuestCount(Number(e.target.value))}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none tabular-nums"
                  >
                    {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} Kişi
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="flex items-center gap-1.5 text-sm font-medium text-[#3B2418]">
                  <Clock className="h-4 w-4 text-[#C89B5C]" />
                  Saat Seçimi (Canlı Müsaitlik)
                </span>
                <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots.map((slot) => {
                    const disabled = slot.remainingSeats < guestCount;
                    const active = time === slot.time;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={disabled}
                        onClick={() => setTime(slot.time)}
                        className={`rounded-xl border px-3 py-2.5 text-center transition-colors ${
                          active
                            ? 'border-[#3B2418] bg-[#3B2418] text-[#F7F3EC]'
                            : disabled
                              ? 'cursor-not-allowed border-[#E8DCCB] bg-[#EFE8DC]/50 text-[#795548]/50'
                              : 'border-[#E8DCCB] bg-white/80 text-[#3B2418] hover:border-[#C89B5C]'
                        }`}
                      >
                        <div className="text-sm font-semibold tabular-nums">{slot.time}</div>
                        <div className={`text-[11px] tabular-nums ${active ? 'text-[#E8DCCB]' : 'text-[#795548]'}`}>
                          {disabled ? 'Dolu' : `${slot.remainingSeats} boş`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="res-name" className="block text-sm font-medium text-[#3B2418]">
                    Ad Soyad
                  </label>
                  <input
                    id="res-name"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="res-phone" className="block text-sm font-medium text-[#3B2418]">
                    Telefon Numarası
                  </label>
                  <input
                    id="res-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="res-email" className="block text-sm font-medium text-[#3B2418]">
                  E-posta
                </label>
                <input
                  id="res-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="res-note" className="block text-sm font-medium text-[#3B2418]">
                  Özel İstekler (isteğe bağlı)
                </label>
                <textarea
                  id="res-note"
                  rows={3}
                  value={specialRequest}
                  onChange={(e) => setSpecialRequest(e.target.value)}
                  placeholder="Pencere kenarı, bebek sandalyesi, kutlama notu vb."
                  className="mt-1.5 w-full rounded-xl border border-[#E8DCCB] bg-white/85 p-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !time}
                className="h-12 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548] disabled:opacity-50"
              >
                {submitting ? 'Gönderiliyor...' : 'Rezervasyon Talebi Oluştur'}
              </button>
            </div>

            <aside className="h-fit rounded-2xl bg-[#EFE8DC]/80 p-7 lg:col-span-5">
              <h2 className="font-display text-2xl font-semibold text-[#3B2418]">
                Rezervasyon Bilgileri
              </h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[#5C5149]">
                <li>• Rezervasyon talebiniz ekibimiz tarafından kontrol edilip onaylanır.</li>
                <li>• Çakışan ve kapasiteyi aşan talepler sistem tarafından otomatik engellenir.</li>
                <li>• Planınız değişirse rezervasyon numaranızla kolayca iptal edebilirsiniz.</li>
              </ul>
              <p className="mt-5 border-t border-[#E8DCCB] pt-4 text-xs text-[#795548]">
                Not: E-posta/SMS bildirim servisi bağlı değildir. Rezervasyon durumunuzu bu sayfadaki sorgulama sekmesinden veya hesabınızdan takip edebilirsiniz.
              </p>
            </aside>
          </form>
        )
      ) : (
        <div className="mt-10 max-w-xl">
          <form onSubmit={handleTrack} className="space-y-4 rounded-2xl bg-[#EFE8DC]/70 p-6 sm:p-8">
            <div>
              <label htmlFor="track-res-no" className="block text-sm font-medium text-[#3B2418]">
                Rezervasyon Numarası
              </label>
              <input
                id="track-res-no"
                required
                value={trackNumber}
                onChange={(e) => setTrackNumber(e.target.value)}
                placeholder="Örn. RZ-261225-2011"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm uppercase focus:border-[#3B2418] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="track-res-phone" className="block text-sm font-medium text-[#3B2418]">
                Telefon Numaranızın Son 4 Hanesi
              </label>
              <input
                id="track-res-phone"
                required
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder="Örn. 5588"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548]"
            >
              <Search className="h-4 w-4" />
              Sorgula
            </button>
          </form>

          {trackError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {trackError}
            </div>
          )}

          {tracked && (
            <div className="mt-6 rounded-2xl border border-[#E8DCCB] bg-white/75 p-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#795548]">Rezervasyon No</span>
                <span className="font-semibold text-[#3B2418] tabular-nums">{tracked.reservationNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Tarih & Saat</span>
                <span className="font-medium text-[#3B2418] tabular-nums">
                  {tracked.date} · {tracked.time}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Kişi Sayısı</span>
                <span className="font-medium text-[#3B2418]">{tracked.guestCount} Kişi</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#795548]">Durum</span>
                <span className="font-semibold text-[#3B2418]">
                  {RESERVATION_STATUS_LABELS[tracked.status] || tracked.status}
                </span>
              </div>
              {tracked.status !== 'cancelled' && tracked.status !== 'completed' && (
                <button
                  type="button"
                  onClick={handlePublicCancel}
                  className="mt-3 h-10 w-full rounded-xl border border-red-300 text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  Rezervasyonu İptal Et
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
