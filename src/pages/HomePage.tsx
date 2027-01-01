import { useEffect, useState } from 'react';
import { ArrowRight, Bean, CakeSlice, Coffee, HeartHandshake, Sparkles, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { GalleryItem, Product, PublicCampaign, Review } from '../types';
import { describeCampaignBenefit, formatCampaignSchedule } from '../utils/campaigns';
import { formatTRY } from '../utils/pricing';
import { SmartImage } from '../components/SmartImage';
import { ProductModal } from '../components/ProductModal';

export function HomePage() {
  const { navigate, addToCart, settings: globalSettings } = useApp();
  const [settings, setSettings] = useState<Record<string, string>>(globalSettings);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [activeCampaigns, setActiveCampaigns] = useState<PublicCampaign[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/home')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.settings) setSettings(data.settings);
        setFeatured(data.featuredProducts ?? []);
        setReviews(data.reviews ?? []);
        setGallery(data.gallery ?? []);
        setActiveCampaigns(data.activeCampaigns ?? []);
      })
      .catch((err) => console.error('Home load error:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const heroImage = settings['hero_image'] || '/src/assets/images/hero_cafe_banner_1798227660679.jpg';
  const aboutImage = settings['about_image'] || '/src/assets/images/cafe_interior_gallery_1798227662831.jpg';

  return (
    <div>
      {/* Hero Section */}
      <section className="relative min-h-[76vh] w-full overflow-hidden bg-[#26160E]">
        <SmartImage
          src={heroImage}
          alt="Coffee Gonya barista taze kahve hazırlarken"
          loading="eager"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#26160E]/92 via-[#26160E]/50 to-[#26160E]/20"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#26160E]/80 via-[#26160E]/35 to-transparent"
          aria-hidden="true"
        />

        <div className="relative mx-auto flex min-h-[76vh] max-w-7xl flex-col justify-end px-4 pb-16 pt-28 sm:px-6 lg:px-8 lg:pb-24">
          <div className="max-w-2xl">
            <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-[#F7F3EC] [text-wrap:balance] sm:text-6xl lg:text-[64px]">
              {settings['hero_title'] || 'Her Yudumda Bir Kahve Hikâyesi'}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#E8DCCB] sm:text-lg">
              {settings['hero_subtitle'] ||
                "Coffee Gonya'da kahvenin en özel hâlini keşfet. Taze kahveler, lezzetli tatlılar ve keyifli anlar seni bekliyor."}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/menu')}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#C89B5C] px-7 text-sm font-semibold text-[#26160E] transition-colors hover:bg-[#d8ad6e]"
              >
                Menüyü Keşfet
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/siparis')}
                className="inline-flex h-12 items-center rounded-xl border border-[#F7F3EC]/40 bg-[#26160E]/35 px-7 text-sm font-medium text-[#F7F3EC] backdrop-blur-sm transition-colors hover:border-[#F7F3EC] hover:bg-[#F7F3EC]/15"
              >
                Hemen Sipariş Ver
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-[#E8DCCB] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#795548]">Seçkin Lezzetler</p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-[#3B2418] sm:text-4xl">
              Öne Çıkan Ürünler
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/menu')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3B2418] underline-offset-4 hover:text-[#795548] hover:underline"
          >
            Tüm Menüyü Gör
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-96 animate-pulse rounded-2xl bg-[#E8DCCB]/60" />
            ))}
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {featured.slice(0, 6).map((product) => (
              <article
                key={product.id}
                className="group flex flex-col overflow-hidden rounded-2xl bg-[#EFE8DC]/70 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => setSelectedProduct(product)}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#E8DCCB] text-left"
                >
                  <SmartImage
                    src={product.imageUrl}
                    alt={product.name}
                    fallbackLabel={product.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs text-[#795548]">{product.categoryName}</p>
                    <div className="mt-1 flex items-baseline justify-between gap-3">
                      <h3 className="font-display text-2xl font-semibold text-[#3B2418]">
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="text-left hover:text-[#795548]"
                        >
                          {product.name}
                        </button>
                      </h3>
                      <span className="text-base font-semibold text-[#3B2418] tabular-nums shrink-0">
                        {formatTRY(product.priceKurus)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#5C5149]">
                      {product.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!product.inStock}
                    onClick={() => addToCart(product, 1, [])}
                    className="mt-5 h-10 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {product.inStock ? 'Sepete Ekle' : 'Stokta Yok'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Active Campaigns */}
      {activeCampaigns.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 border-b border-[#E8DCCB] pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium tracking-wider text-[#795548]">Fırsatlar</p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#3B2418] sm:text-4xl">
                Aktif Kampanyalar
              </h2>
            </div>
            <p className="text-sm text-[#5C5149]">
              Kampanya kodu veya kupon kodunuzu sipariş sırasında ödeme ekranında girebilirsiniz.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {activeCampaigns.slice(0, 6).map((campaign) => {
              const schedule = formatCampaignSchedule(campaign);
              return (
                <article
                  key={campaign.id}
                  className="flex flex-col rounded-2xl border border-[#E8DCCB] bg-[#EFE8DC]/70 p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3B2418] px-3 py-1 text-xs font-semibold text-[#F7F3EC]">
                      <Sparkles className="h-3.5 w-3.5 text-[#C89B5C]" aria-hidden="true" />
                      {describeCampaignBenefit(campaign)}
                    </span>
                    {campaign.autoApply && (
                      <span className="rounded-full bg-[#C89B5C]/25 px-2.5 py-1 text-[11px] font-medium text-[#3B2418]">
                        {campaign.currentlyValid ? 'Şu an otomatik uygulanıyor' : 'Otomatik uygulanır'}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-2xl font-semibold text-[#3B2418]">
                    {campaign.name}
                  </h3>
                  {campaign.description && (
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-[#5C5149]">
                      {campaign.description}
                    </p>
                  )}
                  {schedule && <p className="mt-3 text-xs text-[#795548]">{schedule}</p>}
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#E8DCCB] pt-4">
                    <span className="text-xs text-[#795548]">
                      Kod:{' '}
                      <strong className="font-mono text-sm tracking-wide text-[#3B2418]">
                        {campaign.code}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('/menu')}
                      className="inline-flex items-center gap-1 text-sm font-medium text-[#3B2418] hover:text-[#795548]"
                    >
                      Menüye Git
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* About Story Split */}
      <section className="bg-[#EFE8DC]/70 py-20">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="overflow-hidden rounded-2xl bg-[#E8DCCB]">
            <SmartImage
              src={aboutImage}
              alt="Coffee Gonya iç mekân atmosferi"
              className="aspect-[16/11] h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wider text-[#795548]">Hikâyemiz</p>
            <h2 className="mt-2 font-display text-3xl font-semibold leading-tight text-[#3B2418] [text-wrap:balance] sm:text-4xl">
              {settings['about_title'] ||
                'Tutkuyla Kavrulmuş Çekirdekler, Sıcak Bir Buluşma Noktası'}
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#5C5149]">
              {settings['about_text'] ||
                'Konya’nın sakin ritminden ilham alan Coffee Gonya, nitelikli çekirdekleri özenli demleme teknikleriyle buluşturur.'}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/hakkimizda')}
                className="h-11 rounded-xl bg-[#3B2418] px-6 text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548]"
              >
                Daha Fazla Bilgi
              </button>
              <button
                type="button"
                onClick={() => navigate('/rezervasyon')}
                className="h-11 rounded-xl border border-[#3B2418]/30 px-6 text-sm font-medium text-[#3B2418] transition-colors hover:bg-[#E8DCCB]"
              >
                Masa Rezerve Et
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Why Coffee Gonya */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-medium tracking-wider text-[#795548]">Değerlerimiz</p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#3B2418] sm:text-4xl">
            Neden Coffee Gonya?
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Bean,
              title: 'Kaliteli Kahve Çekirdekleri',
              desc: 'Haftalık küçük partilerde kavrulmuş %100 Arabica seçkin çekirdekler.',
            },
            {
              icon: Coffee,
              title: 'Özenle Hazırlanan İçecekler',
              desc: 'Her fincanda doğru ısı, öğütüm ve barista dokunuşu ile dengeli aroma.',
            },
            {
              icon: CakeSlice,
              title: 'Taze ve Lezzetli Tatlılar',
              desc: 'Her sabah günlük hazırlanan San Sebastian, brownie ve fırın ürünleri.',
            },
            {
              icon: HeartHandshake,
              title: 'Samimi ve Rahat Ortam',
              desc: 'Çalışmak, dinlenmek ve sohbet etmek için sıcak, ferah oturma alanları.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="border-t border-[#E8DCCB] pt-6"
              >
                <Icon className="h-6 w-6 text-[#C89B5C] stroke-[1.6]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-2xl font-semibold text-[#3B2418]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5C5149]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Reviews */}
      {reviews.length > 0 && (
        <section className="bg-[#3B2418] py-20 text-[#F7F3EC]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium tracking-wider text-[#C89B5C]">Misafir Görüşleri</p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-[#F7F3EC] sm:text-4xl">
                  Müşteri Yorumları
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/hakkimizda')}
                className="text-sm font-medium text-[#E8DCCB] underline-offset-4 hover:text-[#C89B5C] hover:underline"
              >
                Yorum Bırak
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
              {reviews.slice(0, 3).map((review) => (
                <blockquote
                  key={review.id}
                  className="flex flex-col justify-between rounded-2xl bg-[#26160E]/60 p-7"
                >
                  <div>
                    <div className="flex gap-1 text-[#C89B5C]" aria-label={`${review.rating} üzerinden 5 yıldız`}>
                      {Array.from({ length: review.rating }).map((_, idx) => (
                        <Star key={idx} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-[#E8DCCB]">
                      “{review.comment}”
                    </p>
                  </div>
                  <footer className="mt-6 border-t border-[#E8DCCB]/15 pt-4 text-sm">
                    <span className="font-semibold text-[#F7F3EC]">{review.customerName}</span>
                    <span className="mx-2 text-[#C89B5C]">·</span>
                    <span className="text-[#E8DCCB]/75">{review.customerTitle}</span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Gallery Preview */}
      {gallery.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 border-b border-[#E8DCCB] pb-6">
            <div>
              <p className="text-xs font-medium tracking-wider text-[#795548]">Atmosferimiz</p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#3B2418] sm:text-4xl">
                Galeri
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/galeri')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3B2418] hover:text-[#795548]"
            >
              Tümünü Gör
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gallery.slice(0, 6).map((item) => (
              <figure key={item.id} className="group overflow-hidden rounded-2xl bg-[#E8DCCB]">
                <SmartImage
                  src={item.imageUrl}
                  alt={item.altText || item.title}
                  fallbackLabel={item.title}
                  className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <figcaption className="bg-[#EFE8DC] px-4 py-3 text-sm text-[#3B2418]">
                  <span className="font-medium">{item.title}</span>
                  <span className="mx-2 text-[#C89B5C]">·</span>
                  <span className="text-xs text-[#795548]">{item.category}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
