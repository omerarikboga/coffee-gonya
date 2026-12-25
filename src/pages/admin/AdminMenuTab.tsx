import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Category, Product } from '../../types';
import { formatTRY, tlToKurus } from '../../utils/pricing';
import { SmartImage } from '../../components/SmartImage';

export function AdminMenuTab() {
  const { apiFetch, showToast } = useApp();
  const [subTab, setSubTab] = useState<'products' | 'categories'>('products');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // Product form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number>(0);
  const [priceTL, setPriceTL] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [inStock, setInStock] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPopular, setIsPopular] = useState(false);

  // Category form state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState(0);
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    const [catRes, prodRes] = await Promise.all([
      apiFetch('/api/admin/categories'),
      apiFetch('/api/admin/products'),
    ]);
    if (catRes.ok) {
      const catJson = await catRes.json();
      setCategories(catJson.categories ?? []);
      if (!categoryId && catJson.categories?.[0]) {
        setCategoryId(catJson.categories[0].id);
      }
    }
    if (prodRes.ok) {
      const prodJson = await prodRes.json();
      setProducts(prodJson.products ?? []);
    }
  }, [apiFetch, categoryId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetProductForm = () => {
    setEditingId(null);
    setName('');
    setPriceTL('');
    setDescription('');
    setImageUrl('');
    setInStock(true);
    setIsFeatured(false);
    setIsPopular(false);
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Görsel en fazla 2 MB olabilir.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const res = await apiFetch('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Görsel yüklenemedi.', 'error');
        return;
      }
      setImageUrl(data.url);
      showToast('Görsel yüklendi.');
    };
    reader.readAsDataURL(file);
  };

  const handleProductSubmit = async (e: FormEvent) => {
    e.preventDefault();
    let priceKurus: number;
    try {
      priceKurus = tlToKurus(priceTL);
    } catch {
      showToast('Geçerli bir fiyat girin.', 'error');
      return;
    }

    const payload = {
      categoryId: Number(categoryId),
      name,
      description,
      priceKurus,
      imageUrl,
      inStock,
      isFeatured,
      isPopular,
    };

    const res = await apiFetch(editingId ? `/api/admin/products/${editingId}` : '/api/admin/products', {
      method: editingId ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Ürün kaydedilemedi.', 'error');
      return;
    }
    showToast(editingId ? 'Ürün güncellendi.' : 'Ürün eklendi.');
    resetProductForm();
    void loadData();
  };

  const startEditProduct = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setCategoryId(p.categoryId);
    setPriceTL(String(p.priceKurus / 100));
    setDescription(p.description);
    setImageUrl(p.imageUrl);
    setInStock(p.inStock);
    setIsFeatured(p.isFeatured);
    setIsPopular(p.isPopular);
  };

  const handleDeleteProduct = async (id: number) => {
    const res = await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Ürün silindi.', 'info');
      void loadData();
    } else {
      showToast('Ürün silinemedi.', 'error');
    }
  };

  const handleCategorySubmit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiFetch(
      editingCatId ? `/api/admin/categories/${editingCatId}` : '/api/admin/categories',
      {
        method: editingCatId ? 'PUT' : 'POST',
        body: JSON.stringify({ name: catName, description: catDesc, sortOrder: Number(catOrder) }),
      },
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Kategori kaydedilemedi.', 'error');
      return;
    }
    showToast(editingCatId ? 'Kategori güncellendi.' : 'Kategori eklendi.');
    setEditingCatId(null);
    setCatName('');
    setCatDesc('');
    setCatOrder(0);
    void loadData();
  };

  const handleDeleteCategory = async (id: number) => {
    const res = await apiFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Kategori silinemedi.', 'error');
      return;
    }
    showToast('Kategori silindi.', 'info');
    void loadData();
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-xl bg-[#EFE8DC] p-1">
        <button
          type="button"
          onClick={() => setSubTab('products')}
          className={`rounded-lg px-4 py-2 text-sm font-medium ${
            subTab === 'products' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
          }`}
        >
          Ürünler ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('categories')}
          className={`rounded-lg px-4 py-2 text-sm font-medium ${
            subTab === 'categories' ? 'bg-[#3B2418] text-[#F7F3EC]' : 'text-[#3B2418]'
          }`}
        >
          Kategoriler ({categories.length})
        </button>
      </div>

      {subTab === 'products' ? (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
          <form onSubmit={handleProductSubmit} className="h-fit space-y-4 rounded-2xl bg-[#EFE8DC]/85 p-6 xl:col-span-4">
            <h2 className="font-display text-2xl font-semibold text-[#3B2418]">
              {editingId ? 'Ürünü Düzenle' : 'Yeni Ürün Ekle'}
            </h2>
            <div>
              <label htmlFor="p-name" className="block text-xs font-medium text-[#3B2418]">Ürün Adı</label>
              <input id="p-name" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="p-cat" className="block text-xs font-medium text-[#3B2418]">Kategori</label>
                <select id="p-cat" value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-2.5 text-sm">
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="p-price" className="block text-xs font-medium text-[#3B2418]">Fiyat (TL)</label>
                <input id="p-price" required value={priceTL} onChange={(e) => setPriceTL(e.target.value)} placeholder="135" className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums" />
              </div>
            </div>
            <div>
              <label htmlFor="p-desc" className="block text-xs font-medium text-[#3B2418]">Açıklama</label>
              <textarea id="p-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E8DCCB] bg-white p-3 text-sm" />
            </div>
            <div>
              <label htmlFor="p-img" className="block text-xs font-medium text-[#3B2418]">Görsel URL veya Yükle</label>
              <input id="p-img" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="/src/assets/..." className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-xs" />
              <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#3B2418]/25 px-3 py-1.5 text-xs font-medium text-[#3B2418] hover:bg-[#E8DCCB]">
                <Upload className="h-3.5 w-3.5" />
                Dosya Yükle (PNG/JPG/WEBP)
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
            <div className="space-y-2 text-sm text-[#3B2418]">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} className="accent-[#3B2418]" />
                Stokta Var
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} className="accent-[#3B2418]" />
                Ana Sayfada Öne Çıkar
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={isPopular} onChange={(e) => setIsPopular(e.target.checked)} className="accent-[#3B2418]" />
                Popüler Ürün
              </label>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="h-10 flex-1 rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC]">
                {editingId ? 'Güncelle' : 'Ürün Ekle'}
              </button>
              {editingId && (
                <button type="button" onClick={resetProductForm} className="h-10 rounded-xl border border-[#3B2418]/25 px-4 text-sm text-[#3B2418]">
                  İptal
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-2xl bg-[#EFE8DC]/75 p-5 xl:col-span-8">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Ürün</th>
                  <th className="py-2 pr-3 font-medium">Kategori</th>
                  <th className="py-2 pr-3 font-medium">Fiyat</th>
                  <th className="py-2 pr-3 font-medium">Durum</th>
                  <th className="py-2 text-right font-medium">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCB]/70">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        <SmartImage src={p.imageUrl} alt={p.name} className="h-10 w-10 rounded-lg object-cover bg-[#E8DCCB]" />
                        <div>
                          <p className="font-medium text-[#3B2418]">{p.name}</p>
                          {p.isFeatured && <p className="text-[11px] text-[#795548]">Öne Çıkan</p>}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-[#5C5149]">{p.categoryName}</td>
                    <td className="py-3 pr-3 font-medium text-[#3B2418] tabular-nums">{formatTRY(p.priceKurus)}</td>
                    <td className="py-3 pr-3 text-xs">{p.inStock ? 'Stokta' : 'Tükendi'}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button type="button" aria-label={`${p.name} düzenle`} onClick={() => startEditProduct(p)} className="rounded-lg p-1.5 text-[#3B2418] hover:bg-[#E8DCCB]">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label={`${p.name} sil`} onClick={() => handleDeleteProduct(p.id)} className="rounded-lg p-1.5 text-red-700 hover:bg-red-50">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
          <form onSubmit={handleCategorySubmit} className="h-fit space-y-4 rounded-2xl bg-[#EFE8DC]/85 p-6 xl:col-span-4">
            <h2 className="font-display text-2xl font-semibold text-[#3B2418]">
              {editingCatId ? 'Kategori Düzenle' : 'Kategori Ekle'}
            </h2>
            <div>
              <label htmlFor="c-name" className="block text-xs font-medium text-[#3B2418]">Kategori Adı</label>
              <input id="c-name" required value={catName} onChange={(e) => setCatName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm" />
            </div>
            <div>
              <label htmlFor="c-desc" className="block text-xs font-medium text-[#3B2418]">Açıklama</label>
              <textarea id="c-desc" rows={2} value={catDesc} onChange={(e) => setCatDesc(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E8DCCB] bg-white p-3 text-sm" />
            </div>
            <div>
              <label htmlFor="c-order" className="block text-xs font-medium text-[#3B2418]">Sıra</label>
              <input id="c-order" type="number" value={catOrder} onChange={(e) => setCatOrder(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3 text-sm tabular-nums" />
            </div>
            <button type="submit" className="h-10 w-full rounded-xl bg-[#3B2418] text-sm font-medium text-[#F7F3EC]">
              {editingCatId ? 'Güncelle' : 'Ekle'}
            </button>
          </form>

          <div className="rounded-2xl bg-[#EFE8DC]/75 p-5 xl:col-span-8">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Sıra</th>
                  <th className="py-2 pr-3 font-medium">Ad</th>
                  <th className="py-2 text-right font-medium">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCB]/70">
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="py-3 pr-3 tabular-nums">{cat.sortOrder}</td>
                    <td className="py-3 pr-3 font-medium text-[#3B2418]">{cat.name}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setCatName(cat.name);
                          setCatDesc(cat.description);
                          setCatOrder(cat.sortOrder);
                        }}
                        className="rounded-lg p-1.5 text-[#3B2418] hover:bg-[#E8DCCB]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
