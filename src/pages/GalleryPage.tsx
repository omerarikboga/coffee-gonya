import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { GalleryItem } from '../types';
import { SmartImage } from '../components/SmartImage';

export function GalleryPage() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [category, setCategory] = useState('Tümü');
  const [activeItem, setActiveItem] = useState<GalleryItem | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/gallery')
      .then((res) => res.json())
      .then((data) => setItems(data.gallery ?? []))
      .catch((err) => console.error('Gallery error:', err))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(['Tümü']);
    items.forEach((i) => set.add(i.category));
    return Array.from(set);
  }, [items]);

  const filtered = category === 'Tümü' ? items : items.filter((i) => i.category === category);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-[#E8DCCB] pb-8">
        <p className="text-xs font-medium tracking-wider text-[#795548]">Galeri</p>
        <h1 className="mt-1 font-display text-4xl font-semibold text-[#3B2418] sm:text-5xl">
          Coffee Gonya’dan Kareler
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-[#5C5149] sm:text-base">
          Atmosferimiz, kahve çekirdeklerimiz, özenli sunumlarımız ve günlük tatlılarımız.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                category === cat
                  ? 'bg-[#3B2418] text-[#F7F3EC]'
                  : 'bg-[#EFE8DC] text-[#3B2418] hover:bg-[#E8DCCB]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="aspect-[4/3] animate-pulse rounded-2xl bg-[#E8DCCB]/60" />
          ))}
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <figure
              key={item.id}
              className="group overflow-hidden rounded-2xl bg-[#EFE8DC] shadow-sm"
            >
              <button
                type="button"
                onClick={() => setActiveItem(item)}
                className="block w-full overflow-hidden text-left"
              >
                <SmartImage
                  src={item.imageUrl}
                  alt={item.altText || item.title}
                  fallbackLabel={item.title}
                  className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </button>
              <figcaption className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="font-medium text-[#3B2418]">{item.title}</span>
                <span className="text-xs text-[#795548]">{item.category}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#26160E]/85 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveItem(null)}
        >
          <button
            type="button"
            aria-label="Kapat"
            onClick={() => setActiveItem(null)}
            className="absolute right-6 top-6 flex h-10 w-10 items-center justify-center rounded-full bg-[#F7F3EC] text-[#3B2418]"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="max-w-4xl overflow-hidden rounded-2xl bg-[#F7F3EC]" onClick={(e) => e.stopPropagation()}>
            <SmartImage
              src={activeItem.imageUrl}
              alt={activeItem.altText || activeItem.title}
              className="max-h-[75vh] w-full object-contain bg-[#26160E]"
            />
            <div className="px-6 py-4">
              <p className="font-display text-2xl font-semibold text-[#3B2418]">{activeItem.title}</p>
              <p className="text-xs text-[#795548]">{activeItem.category}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
