import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { productExtras, products } from '../db/schema.ts';
import { calculateLineTotalKurus } from '../utils/pricing.ts';

export interface RawOrderItemInput {
  productId: number;
  quantity: number;
  extraIds: number[];
}

export interface ResolvedOrderItem {
  productId: number;
  productNameSnapshot: string;
  unitPriceKurus: number;
  extrasSnapshot: Array<{ id: number; name: string; priceKurus: number }>;
  extrasTotalKurus: number;
  quantity: number;
  lineTotalKurus: number;
}

export type ResolveOrderItemsResult =
  | { items: ResolvedOrderItem[] }
  | { error: string };

/**
 * Sepet kalemlerini veritabanındaki güncel fiyat ve stok bilgisiyle çözer.
 * İstemciden gelen fiyatlar asla kullanılmaz.
 */
export async function resolveOrderItems(items: RawOrderItemInput[]): Promise<ResolveOrderItemsResult> {
  const resolvedItems: ResolvedOrderItem[] = [];

  for (const item of items) {
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, item.productId))
      .limit(1);
    if (!prod) {
      return { error: 'Sepetteki bir ürün artık mevcut değil.' };
    }
    if (!prod.inStock) {
      return { error: `${prod.name} şu anda stokta yok.` };
    }

    const prodExtras = await db
      .select()
      .from(productExtras)
      .where(and(eq(productExtras.productId, prod.id), eq(productExtras.isAvailable, true)));

    const chosenExtras = item.extraIds
      .map((id) => prodExtras.find((e) => e.id === id))
      .filter((e): e is (typeof prodExtras)[number] => Boolean(e))
      .map((e) => ({ id: e.id, name: e.name, priceKurus: e.priceKurus }));

    const extrasTotalKurus = chosenExtras.reduce((sum, e) => sum + e.priceKurus, 0);
    const lineTotalKurus = calculateLineTotalKurus(prod.priceKurus, extrasTotalKurus, item.quantity);

    resolvedItems.push({
      productId: prod.id,
      productNameSnapshot: prod.name,
      unitPriceKurus: prod.priceKurus,
      extrasSnapshot: chosenExtras,
      extrasTotalKurus,
      quantity: item.quantity,
      lineTotalKurus,
    });
  }

  return { items: resolvedItems };
}
