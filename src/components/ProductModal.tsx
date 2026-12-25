import { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Product, ProductExtra } from '../types';
import { formatTRY } from '../utils/pricing';
import { SmartImage } from './SmartImage';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
}

export function ProductModal({ product, onClose }: ProductModalProps) {
  const { addToCart, setCartOpen } = useApp();
  const [qty, setQty] = useState(1);
  const [selectedExtraIds, setSelectedExtraIds] = useState<number[]>([]);

  useEffect(() => {
    setQty(1);
    setSelectedExtraIds([]);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const extras: ProductExtra[] = product.extras ?? [];
  const chosenExtras = extras.filter((e) => selectedExtraIds.includes(e.id));
  const extrasSum = chosenExtras.reduce((s, e) => s + e.priceKurus, 0);
  const unitTotal = product.priceKurus + extrasSum;

  const toggleExtra = (id: number) => {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleAdd = () => {
    addToCart(product, qty, chosenExtras);
    onClose();
    setCartOpen(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#26160E]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className="relative grid w-full max-w-3xl grid-cols-1 overflow-hidden rounded-2xl bg-[#F7F3EC] shadow-2xl md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Kapat"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[#F7F3EC]/90 text-[#3B2418] shadow-sm transition-colors hover:bg-[#3B2418] hover:text-[#F7F3EC]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="aspect-[4/3] w-full bg-[#E8DCCB] md:aspect-auto md:h-full">
          <SmartImage
            src={product.imageUrl}
            alt={product.name}
            fallbackLabel={product.name}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex max-h-[82vh] flex-col justify-between overflow-y-auto p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#795548]">
              {product.categoryName}
              <span className="mx-2 text-[#C89B5C]">·</span>
              <span>{product.inStock ? 'Mevcut' : 'Stokta Yok'}</span>
            </p>
            <h2
              id="product-modal-title"
              className="mt-2 font-display text-3xl font-semibold text-[#3B2418]"
            >
              {product.name}
            </h2>
            <p className="mt-2 text-lg font-semibold text-[#3B2418] tabular-nums">
              {formatTRY(product.priceKurus)}
            </p>
            <p className="mt-4 text-sm leading-relaxed text-[#5C5149]">{product.description}</p>

            {extras.length > 0 && (
              <div className="mt-6 border-t border-[#E8DCCB] pt-5">
                <h3 className="text-sm font-semibold text-[#3B2418]">Ekstra Seçenekler</h3>
                <div className="mt-3 space-y-2">
                  {extras.map((extra) => {
                    const checked = selectedExtraIds.includes(extra.id);
                    return (
                      <label
                        key={extra.id}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                          checked
                            ? 'border-[#3B2418] bg-[#EFE8DC]'
                            : 'border-[#E8DCCB] bg-white/60 hover:border-[#C89B5C]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 text-[#242424]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleExtra(extra.id)}
                            className="h-4 w-4 rounded accent-[#3B2418]"
                          />
                          {extra.name}
                        </span>
                        <span className="text-xs font-medium text-[#795548] tabular-nums">
                          {extra.priceKurus > 0 ? `+${formatTRY(extra.priceKurus)}` : 'Ücretsiz'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center gap-3 border-t border-[#E8DCCB] pt-5">
            <div className="flex items-center rounded-xl border border-[#E8DCCB] bg-white/70">
              <button
                type="button"
                aria-label="Adet azalt"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="flex h-11 w-10 items-center justify-center text-[#3B2418] hover:bg-[#EFE8DC] rounded-l-xl"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
              <button
                type="button"
                aria-label="Adet artır"
                onClick={() => setQty((q) => Math.min(20, q + 1))}
                className="flex h-11 w-10 items-center justify-center text-[#3B2418] hover:bg-[#EFE8DC] rounded-r-xl"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!product.inStock}
              onClick={handleAdd}
              className="flex h-11 flex-1 items-center justify-center rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC] transition-colors hover:bg-[#795548] disabled:cursor-not-allowed disabled:opacity-50 tabular-nums"
            >
              {product.inStock ? `Sepete Ekle · ${formatTRY(unitTotal * qty)}` : 'Stokta Yok'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
