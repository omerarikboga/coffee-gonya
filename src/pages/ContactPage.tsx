import { FormEvent, useState } from 'react';
import { Clock, Instagram, Mail, MapPin, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ContactPage() {
  const { settings, showToast } = useApp();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Mesaj gönderilemedi.', 'error');
        return;
      }
      setSent(true);
      setFullName('');
      setEmail('');
      setSubject('');
      setMessage('');
      showToast(data.message || 'Mesajınız iletildi.');
    } catch {
      showToast('Bağlantı hatası.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-[#E8DCCB] pb-8">
        <p className="text-xs font-medium tracking-wider text-[#795548]">İletişim</p>
        <h1 className="mt-1 font-display text-4xl font-semibold text-[#3B2418] sm:text-5xl">
          Bize Ulaşın
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-[#5C5149] sm:text-base">
          Sorularınız, etkinlik talepleriniz veya önerileriniz için bize her zaman yazabilirsiniz.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl bg-[#EFE8DC]/80 p-7 space-y-5 text-sm">
            <div className="flex gap-3.5">
              <MapPin className="h-5 w-5 shrink-0 text-[#C89B5C]" />
              <div>
                <h2 className="font-semibold text-[#3B2418]">Adres</h2>
                <p className="mt-1 text-[#5C5149]">
                  {settings['address'] || 'Meram Yeni Yol Cad. No: 48, 42090 Meram / Konya'}
                </p>
              </div>
            </div>
            <div className="flex gap-3.5">
              <Phone className="h-5 w-5 shrink-0 text-[#C89B5C]" />
              <div>
                <h2 className="font-semibold text-[#3B2418]">Telefon</h2>
                <p className="mt-1 text-[#5C5149] tabular-nums">
                  {settings['phone'] || '+90 332 555 01 42'}
                </p>
              </div>
            </div>
            <div className="flex gap-3.5">
              <Mail className="h-5 w-5 shrink-0 text-[#C89B5C]" />
              <div>
                <h2 className="font-semibold text-[#3B2418]">E-posta</h2>
                <p className="mt-1 text-[#5C5149]">
                  {settings['email'] || 'merhaba@coffeegonya.com'}
                </p>
              </div>
            </div>
            <div className="flex gap-3.5">
              <Clock className="h-5 w-5 shrink-0 text-[#C89B5C]" />
              <div>
                <h2 className="font-semibold text-[#3B2418]">Çalışma Saatleri</h2>
                <p className="mt-1 text-[#5C5149] tabular-nums">
                  Hafta içi: {settings['working_hours_weekday'] || '08:00 - 23:00'}
                </p>
                <p className="text-[#5C5149] tabular-nums">
                  Hafta sonu: {settings['working_hours_weekend'] || '09:00 - 00:00'}
                </p>
              </div>
            </div>
            <div className="flex gap-3.5">
              <Instagram className="h-5 w-5 shrink-0 text-[#C89B5C]" />
              <div>
                <h2 className="font-semibold text-[#3B2418]">Instagram</h2>
                <a
                  href={settings['instagram_url'] || 'https://instagram.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-[#795548] underline underline-offset-4 hover:text-[#3B2418]"
                >
                  @coffeegonya
                </a>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E8DCCB] bg-[#E8DCCB]">
            <iframe
              title="Coffee Gonya Konum Haritası"
              src={
                settings['maps_embed_url'] ||
                'https://www.openstreetmap.org/export/embed.html?bbox=32.45%2C37.84%2C32.51%2C37.88&layer=mapnik&marker=37.8615%2C32.4785'
              }
              className="h-64 w-full border-0"
              loading="lazy"
            />
          </div>
        </div>

        <div className="rounded-2xl bg-[#EFE8DC]/70 p-7 sm:p-9 lg:col-span-7">
          <h2 className="font-display text-3xl font-semibold text-[#3B2418]">Mesaj Gönderin</h2>
          {sent ? (
            <div className="mt-6 rounded-xl bg-[#F7F3EC] p-6 text-sm text-[#3B2418]">
              <p className="font-semibold">Teşekkürler, mesajınız kaydedildi.</p>
              <p className="mt-1 text-[#5C5149]">En kısa sürede belirttiğiniz e-posta adresinden dönüş yapacağız.</p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="mt-4 h-10 rounded-xl bg-[#3B2418] px-5 text-xs font-medium text-[#F7F3EC]"
              >
                Yeni Mesaj Yaz
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="c-name" className="block text-sm font-medium text-[#3B2418]">
                    Ad Soyad
                  </label>
                  <input
                    id="c-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="c-email" className="block text-sm font-medium text-[#3B2418]">
                    E-posta
                  </label>
                  <input
                    id="c-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="c-subject" className="block text-sm font-medium text-[#3B2418]">
                  Konu
                </label>
                <input
                  id="c-subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="c-message" className="block text-sm font-medium text-[#3B2418]">
                  Mesajınız
                </label>
                <textarea
                  id="c-message"
                  required
                  minLength={10}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E8DCCB] bg-white/85 p-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="h-12 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
              >
                {submitting ? 'Gönderiliyor...' : 'Mesajı Gönder'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
