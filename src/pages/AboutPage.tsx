import { FormEvent, useState } from 'react';
import { Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SmartImage } from '../components/SmartImage';

export function AboutPage() {
  const { settings, navigate, showToast } = useApp();
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerName: name, customerTitle: title, rating, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Yorum gönderilemedi.', 'error');
        return;
      }
      showToast(data.message || 'Yorumunuz gönderildi.');
      setName('');
      setTitle('');
      setRating(5);
      setComment('');
    } catch {
      showToast('Bağlantı hatası oluştu.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl bg-[#E8DCCB]">
          <SmartImage
            src={settings['about_image'] || '/src/assets/images/cafe_interior_gallery_1798227662831.jpg'}
            alt="Coffee Gonya iç mekânı"
            className="h-full w-full object-cover aspect-[16/11]"
          />
        </div>

        <div className="flex flex-col justify-center">
          <p className="text-xs font-medium tracking-wider text-[#795548]">Hakkımızda</p>
          <h1 className="mt-2 font-display text-4xl font-semibold leading-tight text-[#3B2418] sm:text-5xl">
            {settings['about_title'] ||
              'Tutkuyla Kavrulmuş Çekirdekler, Sıcak Bir Buluşma Noktası'}
          </h1>
          <p className="mt-6 text-base leading-relaxed text-[#5C5149]">
            {settings['about_text'] ||
              'Konya’nın sakin ve zamansız ritminden ilham alan Coffee Gonya, nitelikli çekirdekleri özenli demleme teknikleriyle buluşturur.'}
          </p>
          <p className="mt-4 text-base leading-relaxed text-[#5C5149]">
            Kültürümüzün vazgeçilmezi olan bakır cezvede Türk kahvesini modern üçüncü dalga demleme yöntemleriyle aynı çatı altında sunuyor; her fincanda tazeliği ve samimi misafirperverliği önceliğimiz yapıyoruz.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/menu')}
              className="h-11 rounded-xl bg-[#3B2418] px-6 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548]"
            >
              Menüyü İncele
            </button>
            <button
              type="button"
              onClick={() => navigate('/iletisim')}
              className="h-11 rounded-xl border border-[#3B2418]/30 px-6 text-sm font-medium text-[#3B2418] hover:bg-[#EFE8DC]"
            >
              Bize Ulaşın
            </button>
          </div>
        </div>
      </div>

      {/* Review Submission Form */}
      <section className="mx-auto mt-20 max-w-2xl rounded-2xl bg-[#EFE8DC]/70 p-8 sm:p-10">
        <p className="text-xs font-medium tracking-wider text-[#795548]">Deneyiminizi Paylaşın</p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-[#3B2418]">
          Yorum Bırakın
        </h2>
        <p className="mt-2 text-sm text-[#5C5149]">
          Görüşleriniz yönetici onayından sonra ana sayfamızda misafirlerimizle paylaşılır.
        </p>

        <form onSubmit={handleReviewSubmit} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rev-name" className="block text-sm font-medium text-[#3B2418]">
                Ad Soyad
              </label>
              <input
                id="rev-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="rev-title" className="block text-sm font-medium text-[#3B2418]">
                Unvan (isteğe bağlı)
              </label>
              <input
                id="rev-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn. Düzenli Misafir"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/85 px-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-[#3B2418]">Puanınız</span>
            <div className="mt-2 flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`${star} yıldız`}
                  onClick={() => setRating(star)}
                  className="p-1 text-[#C89B5C]"
                >
                  <Star className={`h-6 w-6 ${star <= rating ? 'fill-current' : ''}`} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="rev-comment" className="block text-sm font-medium text-[#3B2418]">
              Yorumunuz
            </label>
            <textarea
              id="rev-comment"
              required
              minLength={10}
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E8DCCB] bg-white/85 p-3.5 text-sm focus:border-[#3B2418] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-11 rounded-xl bg-[#3B2418] px-7 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
          >
            {submitting ? 'Gönderiliyor...' : 'Yorumu Gönder'}
          </button>
        </form>
      </section>
    </div>
  );
}
