import { useEffect, useState } from 'react';
import { ChevronDown, QrCode, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CafeTable, Category, Product } from '../types';
import { formatTRY } from '../utils/pricing';
import { SmartImage } from '../components/SmartImage';
import { ProductModal } from '../components/ProductModal';

export function MenuPage() {
  const { search, activeTable, setActiveTable, addToCart } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [sort, setSort] = useState<string>('default');
  const [popularOnly, setPopularOnly] = useState<boolean>(false);
  const [tableInfo, setTableInfo] = useState<CafeTable | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const masa = Number(params.get('masa'));
    const tableParam = Number.isInteger(masa) && masa > 0 ? masa : activeTable;

    const apiParams = new URLSearchParams();
    if (selectedCategory !== 'all') apiParams.set('category', selectedCategory);
    if (query.trim()) apiParams.set('search', query.trim());
    if (sort !== 'default') apiParams.set('sort', sort);
    if (popularOnly) apiParams.set('popular', 'true');
    if (tableParam) apiParams.set('masa', String(tableParam));

    let alive = true;
    setLoading(true);
    setError(null);
    fetch(`/api/menu?${apiParams.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error('Menü verisi alınamadı.');
        return res.json();
      })
      .then((data) => {
        if (!alive) return;
        setCategories(data.categories ?? []);
        setProducts(data.products ?? []);
        setTableInfo(data.table ?? null);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : 'Menü yüklenemedi.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [selectedCategory, query, sort, popularOnly, search, activeTable]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="border-b border-[#E8DCCB] pb-8">
        <p className="text-xs font-medium tracking-wider text-[#795548]">Dijital Menü</p>
        <h1 className="mt-1 font-display text-4xl font-semibold text-[#3B2418] sm:text-5xl">
          Coffee Gonya Menüsü
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5C5149] sm:text-base">
          Taze kavrulmuş espresso bazlı içeceklerimiz, geleneksel Türk kahvemiz ve günlük tatlılarımızı inceleyip ekstra seçeneklerle sepetinize ekleyebilirsiniz.
        </p>

        {/* Active QR Table Banner */}
        {(tableInfo || activeTable) && (
          <div className="mt-5 inline-flex items-center gap-3 rounded-xl border border-[#C89B5C]/50 bg-[#EFE8DC] px-4 py-2.5 text-sm text-[#3B2418]">
            <QrCode className="h-4 w-4 text-[#C89B5C]" aria-hidden="true" />
            <span>
              <strong>{tableInfo ? tableInfo.label : `Masa ${activeTable}`}</strong> QR menüsü aktif — siparişleriniz masa numaranızla ilişkilendirilir.
            </span>
            <button
              type="button"
              aria-label="Masa seçimini temizle"
              onClick={() => {
                setActiveTable(null);
                setTableInfo(null);
              }}
              className="ml-1 text-[#795548] hover:text-[#3B2418]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="mt-8 space-y-5">
        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Ürün kategorileri">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#3B2418] text-[#F7F3EC]'
                : 'bg-[#EFE8DC] text-[#3B2418] hover:bg-[#E8DCCB]'
            }`}
          >
            Tümü
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.slug}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                selectedCategory === cat.slug
                  ? 'bg-[#3B2418] text-[#F7F3EC]'
                  : 'bg-[#EFE8DC] text-[#3B2418] hover:bg-[#E8DCCB]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Search, Sort & Popular */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#795548]"
              aria-hidden="true"
            />
            <label htmlFor="menu-search" className="sr-only">Ürün ara</label>
            <input
              id="menu-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ürün adına veya kategoriye göre ara..."
              className="h-11 w-full rounded-xl border border-[#E8DCCB] bg-white/80 pl-10 pr-4 text-sm text-[#242424] placeholder:text-[#795548]/70 focus:border-[#3B2418] focus:outline-none"
            />
          </div>

          <div className="relative sm:col-span-3">
            <label htmlFor="menu-sort" className="sr-only">Sıralama</label>
            <select
              id="menu-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-11 w-full appearance-none rounded-xl border border-[#E8DCCB] bg-white/80 pl-3.5 pr-9 text-sm text-[#242424] focus:border-[#3B2418] focus:outline-none"
            >
              <option value="default">Varsayılan Sıralama</option>
              <option value="price_asc">Fiyat: Artan</option>
              <option value="price_desc">Fiyat: Azalan</option>
              <option value="name_asc">İsme Göre (A-Z)</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#795548]"
              aria-hidden="true"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              aria-pressed={popularOnly}
              onClick={() => setPopularOnly((v) => !v)}
              className={`h-11 w-full rounded-xl border px-4 text-sm font-medium transition-colors ${
                popularOnly
                  ? 'border-[#C89B5C] bg-[#C89B5C]/20 text-[#3B2418]'
                  : 'border-[#E8DCCB] bg-white/80 text-[#5C5149] hover:border-[#3B2418]'
              }`}
            >
              {popularOnly ? 'Popülerler Gösteriliyor' : 'Popüler Ürünleri Göster'}
            </button>
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {error && (
        <div className="mt-10 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-2xl bg-[#E8DCCB]/60" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="mt-16 rounded-2xl bg-[#EFE8DC]/70 p-12 text-center">
          <p className="font-display text-2xl font-semibold text-[#3B2418]">
            Aramanıza uygun ürün bulunamadı
          </p>
          <p className="mt-2 text-sm text-[#5C5149]">
            Filtreleri temizleyip tekrar deneyebilirsiniz.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setQuery('');
              setPopularOnly(false);
              setSort('default');
            }}
            className="mt-5 h-10 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC]"
          >
            Filtreleri Temizle
          </button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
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
                  <p className="text-xs text-[#795548]">
                    {product.categoryName}
                    <span className="mx-2 text-[#C89B5C]">·</span>
                    <span>{product.inStock ? 'Mevcut' : 'Stokta Yok'}</span>
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-3">
                    <h2 className="font-display text-2xl font-semibold text-[#3B2418]">
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="text-left hover:text-[#795548]"
                      >
                        {product.name}
                      </button>
                    </h2>
                    <span className="text-base font-semibold text-[#3B2418] tabular-nums shrink-0">
                      {formatTRY(product.priceKurus)}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#5C5149]">
                    {product.description}
                  </p>
                </div>

                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(product)}
                    className="h-10 rounded-xl border border-[#3B2418]/25 px-4 text-sm font-medium text-[#3B2418] transition-colors hover:bg-[#E8DCCB]"
                  >
                    Detay
                  </button>
                  <button
                    type="button"
                    disabled={!product.inStock}
                    onClick={() => addToCart(product, 1, [])}
                    className="h-10 flex-1 rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {product.inStock ? 'Sepete Ekle' : 'Stokta Yok'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
