import * as dotenv from 'dotenv';
dotenv.config();

import { eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  cafeTables,
  campaignProducts,
  campaigns,
  categories,
  gallery,
  productExtras,
  products,
  reviews,
  rewards,
  settings,
} from './schema.ts';

const IMG_HERO = '/src/assets/images/hero_cafe_banner_1798227660679.jpg';
const IMG_LATTE = '/src/assets/images/product_espresso_latte_1798227661994.jpg';
const IMG_TURKISH = '/src/assets/images/product_turkish_coffee_1798227662604.jpg';
const IMG_ICED = '/src/assets/images/product_iced_coldbrew_1798227662606.jpg';
const IMG_CAKE = '/src/assets/images/product_dessert_sansebastian_1798227663325.jpg';
const IMG_INTERIOR = '/src/assets/images/cafe_interior_gallery_1798227662831.jpg';

export async function runSeed() {
  console.log('Coffee Gonya veritabanı başlangıç verileri kontrol ediliyor...');

  // 1. Settings
  const defaultSettings: Record<string, string> = {
    cafe_name: 'Coffee Gonya',
    hero_title: 'Her Yudumda Bir Kahve Hikâyesi',
    hero_subtitle:
      "Coffee Gonya'da kahvenin en özel hâlini keşfet. Taze kahveler, lezzetli tatlılar ve keyifli anlar seni bekliyor.",
    hero_image: IMG_HERO,
    about_title: 'Tutkuyla Kavrulmuş Çekirdekler, Sıcak Bir Buluşma Noktası',
    about_text:
      'Konya’nın sakin ve zamansız ritminden ilham alan Coffee Gonya, nitelikli çekirdekleri özenli demleme teknikleriyle buluşturur. Her fincanda tazelik, denge ve misafirperverliği bir araya getiriyoruz. İster güne hızlı bir espresso ile başlayın, ister sevdiklerinizle uzun bir sohbetin tadını çıkarın.',
    about_image: IMG_INTERIOR,
    phone: '+90 332 555 01 42',
    email: 'merhaba@coffeegonya.com',
    address: 'Meram Yeni Yol Cad. No: 48, 42090 Meram / Konya',
    instagram_url: 'https://instagram.com/coffeegonya',
    maps_embed_url: 'https://www.openstreetmap.org/export/embed.html?bbox=32.45%2C37.84%2C32.51%2C37.88&layer=mapnik&marker=37.8615%2C32.4785',
    working_hours_weekday: '08:00 - 23:00',
    working_hours_weekend: '09:00 - 00:00',
    delivery_fee_kurus: '3500',
    minimum_order_kurus: '18000',
    reservation_capacity: '28',
    reservation_hours: '09:00,10:30,12:00,13:30,15:00,16:30,18:00,19:30,21:00',
    orders_enabled: 'true',
    loyalty_enabled: 'true',
    loyalty_earn_rate: '1',
  };

  for (const [key, value] of Object.entries(defaultSettings)) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoNothing({ target: settings.key });
  }

  // 2. Categories (7 requested)
  const categoryData = [
    { name: 'Sıcak Kahveler', slug: 'sicak-kahveler', description: 'Taze çekilmiş espresso bazlı klasikler ve özel harmanlar.', sortOrder: 1 },
    { name: 'Soğuk Kahveler', slug: 'soguk-kahveler', description: 'Buzlu, ferahlatıcı ve yavaş demlenmiş soğuk kahveler.', sortOrder: 2 },
    { name: 'Türk Kahvesi', slug: 'turk-kahvesi', description: 'Bakır cezvede ağır ateşte pişirilen bol köpüklü geleneksel lezzet.', sortOrder: 3 },
    { name: 'Çaylar ve Diğer İçecekler', slug: 'caylar-ve-diger-icecekler', description: 'Seçkin bitki çayları, sıcak çikolata ve ev yapımı soğuk içecekler.', sortOrder: 4 },
    { name: 'Tatlılar', slug: 'tatlilar', description: 'Günlük olarak taze hazırlanan pastalar ve çikolatalı tatlılar.', sortOrder: 5 },
    { name: 'Kahvaltılıklar', slug: 'kahvaltiliklar', description: 'Güne keyifle başlamanız için taze kruvasan ve kahvaltı tabakları.', sortOrder: 6 },
    { name: 'Atıştırmalıklar', slug: 'atistirmaliklar', description: 'Kahvenize eşlik edecek tuzlu sandviç ve fırın ürünleri.', sortOrder: 7 },
  ];

  const categoryMap = new Map<string, number>();
  for (const cat of categoryData) {
    await db.insert(categories).values(cat).onConflictDoNothing({ target: categories.slug });
    const [row] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, cat.slug)).limit(1);
    if (row) categoryMap.set(cat.slug, row.id);
  }

  // 3. Products (includes all requested demo products)
  const coffeeExtras = [
    { name: 'Ekstra Espresso Shot', priceKurus: 3000 },
    { name: 'Yulaf Sütü', priceKurus: 2500 },
    { name: 'Badem Sütü', priceKurus: 2500 },
    { name: 'Karamel Şurubu', priceKurus: 2000 },
    { name: 'Vanilya Şurubu', priceKurus: 2000 },
  ];
  const dessertExtras = [
    { name: 'Ekstra Belçika Çikolatası', priceKurus: 4500 },
    { name: 'Antep Fıstığı Parçaları', priceKurus: 3500 },
    { name: 'Vanilyalı Dondurma Topu', priceKurus: 4000 },
  ];

  const productData = [
    {
      cat: 'sicak-kahveler',
      name: 'Espresso',
      slug: 'espresso',
      description: 'Orta-koyu kavrulmuş %100 Arabica çekirdeklerden yoğun kremalı tek shot espresso.',
      priceKurus: 9500,
      imageUrl: IMG_LATTE,
      isFeatured: false,
      isPopular: true,
      extras: coffeeExtras.slice(0, 1),
    },
    {
      cat: 'sicak-kahveler',
      name: 'Americano',
      slug: 'americano',
      description: 'Çift shot espresso üzerine sıcak su ile dengelenmiş yumuşak ve berrak içimli kahve.',
      priceKurus: 11500,
      imageUrl: IMG_LATTE,
      isFeatured: true,
      isPopular: true,
      extras: coffeeExtras,
    },
    {
      cat: 'sicak-kahveler',
      name: 'Latte',
      slug: 'latte',
      description: 'İpeksi mikro köpük süt ve taze espresso uyumuyla kadifemsi imza latte.',
      priceKurus: 13500,
      imageUrl: IMG_LATTE,
      isFeatured: true,
      isPopular: true,
      extras: coffeeExtras,
    },
    {
      cat: 'sicak-kahveler',
      name: 'Cappuccino',
      slug: 'cappuccino',
      description: 'Yoğun espresso, buharda ısıtılmış süt ve dolgun köpük katmanıyla klasik denge.',
      priceKurus: 13000,
      imageUrl: IMG_LATTE,
      isFeatured: false,
      isPopular: true,
      extras: coffeeExtras,
    },
    {
      cat: 'sicak-kahveler',
      name: 'Mocha',
      slug: 'mocha',
      description: 'Bitter Belçika çikolatası, taze espresso ve sıcak sütün zengin buluşması.',
      priceKurus: 15000,
      imageUrl: IMG_LATTE,
      isFeatured: false,
      isPopular: false,
      extras: coffeeExtras,
    },
    {
      cat: 'turk-kahvesi',
      name: 'Türk Kahvesi',
      slug: 'turk-kahvesi',
      description: 'Bakır cezvede ağır ateşte hazırlanan, fıstıklı lokum eşliğinde bol köpüklü geleneksel kahve.',
      priceKurus: 9500,
      imageUrl: IMG_TURKISH,
      isFeatured: true,
      isPopular: true,
      extras: [
        { name: 'Orta Şekerli', priceKurus: 0 },
        { name: 'Sade', priceKurus: 0 },
        { name: 'Az Şekerli', priceKurus: 0 },
        { name: 'Dibek Harman Farkı', priceKurus: 1500 },
      ],
    },
    {
      cat: 'turk-kahvesi',
      name: 'Menengiç Kahvesi',
      slug: 'menengic-kahvesi',
      description: 'Kafeinsiz, sütlü ve yumuşak aromalı yöresel menengiç kahvesi.',
      priceKurus: 10500,
      imageUrl: IMG_TURKISH,
      isFeatured: false,
      isPopular: false,
      extras: [],
    },
    {
      cat: 'soguk-kahveler',
      name: 'Ice Latte',
      slug: 'ice-latte',
      description: 'Soğuk süt, kristal buzlar ve taze çekilmiş espresso katmanlarıyla serinletici klasik.',
      priceKurus: 14500,
      imageUrl: IMG_ICED,
      isFeatured: true,
      isPopular: true,
      extras: coffeeExtras,
    },
    {
      cat: 'soguk-kahveler',
      name: 'Cold Brew',
      slug: 'cold-brew',
      description: '16 saat soğuk suda demlenmiş düşük asiditeli, çikolata notalı pürüzsüz kahve.',
      priceKurus: 15500,
      imageUrl: IMG_ICED,
      isFeatured: true,
      isPopular: true,
      extras: coffeeExtras.slice(0, 4),
    },
    {
      cat: 'caylar-ve-diger-icecekler',
      name: 'Kış Çayı',
      slug: 'kis-cayi',
      description: 'Ihlamur, tarçın, zencefil ve kurutulmuş portakal dilimleriyle demlenen aromatik çay.',
      priceKurus: 9000,
      imageUrl: IMG_TURKISH,
      isFeatured: false,
      isPopular: false,
      extras: [{ name: 'Bal İlavesi', priceKurus: 1500 }],
    },
    {
      cat: 'caylar-ve-diger-icecekler',
      name: 'Hibiskus Soğuk Çay',
      slug: 'hibiskus-soguk-cay',
      description: 'Ev yapımı demleme hibiskus, taze nane ve limon dilimleriyle şekersiz serinlik.',
      priceKurus: 11000,
      imageUrl: IMG_ICED,
      isFeatured: false,
      isPopular: false,
      extras: [],
    },
    {
      cat: 'tatlilar',
      name: 'San Sebastian',
      slug: 'san-sebastian',
      description: 'Karamelize dış yüzeyi, akışkan iç dokusu ve sıcak Belçika çikolatası sosuyla imza tatlımız.',
      priceKurus: 21500,
      imageUrl: IMG_CAKE,
      isFeatured: true,
      isPopular: true,
      extras: dessertExtras,
    },
    {
      cat: 'tatlilar',
      name: 'Cheesecake',
      slug: 'cheesecake',
      description: 'Kıtır bisküvi tabanı üzerinde taze labne kreması ve mevsim meyvesi sosu.',
      priceKurus: 18500,
      imageUrl: IMG_CAKE,
      isFeatured: false,
      isPopular: true,
      extras: dessertExtras,
    },
    {
      cat: 'tatlilar',
      name: 'Brownie',
      slug: 'brownie',
      description: 'Yoğun bitter çikolatalı, dışı hafif çıtır içi nemli ev yapımı cevizli brownie.',
      priceKurus: 16500,
      imageUrl: IMG_CAKE,
      isFeatured: false,
      isPopular: true,
      extras: dessertExtras,
    },
    {
      cat: 'kahvaltiliklar',
      name: 'Tereyağlı Kruvasan',
      slug: 'tereyagli-kruvasan',
      description: 'Her sabah fırından sıcak çıkan kat kat Fransız usulü tereyağlı kruvasan.',
      priceKurus: 12000,
      imageUrl: IMG_INTERIOR,
      isFeatured: false,
      isPopular: false,
      extras: [
        { name: 'Çikolata Kreması', priceKurus: 2500 },
        { name: 'Kaymak & Bal', priceKurus: 3500 },
      ],
    },
    {
      cat: 'atistirmaliklar',
      name: 'Füme Hindi Sandviç',
      slug: 'fume-hindi-sandvic',
      description: 'Ekşi mayalı ekmekte füme hindi, eski kaşar, roka ve hardal soslu sıcak sandviç.',
      priceKurus: 19500,
      imageUrl: IMG_INTERIOR,
      isFeatured: false,
      isPopular: false,
      extras: [],
    },
  ];

  for (let idx = 0; idx < productData.length; idx++) {
    const p = productData[idx];
    const catId = categoryMap.get(p.cat);
    if (!catId) continue;

    await db
      .insert(products)
      .values({
        categoryId: catId,
        name: p.name,
        slug: p.slug,
        description: p.description,
        priceKurus: p.priceKurus,
        imageUrl: p.imageUrl,
        inStock: true,
        isFeatured: p.isFeatured,
        isPopular: p.isPopular,
        sortOrder: idx + 1,
      })
      .onConflictDoNothing({ target: products.slug });

    const [existingProduct] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, p.slug))
      .limit(1);

    if (existingProduct && p.extras.length > 0) {
      const currentExtras = await db
        .select({ id: productExtras.id })
        .from(productExtras)
        .where(eq(productExtras.productId, existingProduct.id))
        .limit(1);
      if (currentExtras.length === 0) {
        await db.insert(productExtras).values(
          p.extras.map((ex) => ({
            productId: existingProduct.id,
            name: ex.name,
            priceKurus: ex.priceKurus,
            isAvailable: true,
          })),
        );
      }
    }
  }

  // 3b. Sadakat ödülleri (yalnızca tablo boşsa)
  const existingRewards = await db.select({ id: rewards.id }).from(rewards).limit(1);
  if (existingRewards.length === 0) {
    const findProductId = async (slug: string) => {
      const [row] = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug)).limit(1);
      return row?.id ?? null;
    };
    const latteId = await findProductId('latte');
    const sanSebastianId = await findProductId('san-sebastian');

    const defaultRewards: Array<typeof rewards.$inferInsert> = [
      {
        name: '50 ₺ İndirim',
        description: 'Sipariş toplamından 50 ₺ indirim kazanın.',
        pointsCost: 300,
        type: 'discount',
        discountKurus: 5000,
        productId: null,
        isActive: true,
        sortOrder: 1,
      },
    ];
    if (latteId) {
      defaultRewards.push({
        name: 'Ücretsiz Latte',
        description: 'Siparişinizdeki bir Latte bizden.',
        pointsCost: 400,
        type: 'free_product',
        discountKurus: 0,
        productId: latteId,
        isActive: true,
        sortOrder: 2,
      });
    }
    if (sanSebastianId) {
      defaultRewards.push({
        name: 'Ücretsiz San Sebastian',
        description: 'Siparişinizdeki bir San Sebastian bizden.',
        pointsCost: 600,
        type: 'free_product',
        discountKurus: 0,
        productId: sanSebastianId,
        isActive: true,
        sortOrder: 3,
      });
    }
    await db.insert(rewards).values(defaultRewards);
  }

  // 3c. Örnek kampanyalar (yalnızca tablo boşsa)
  const existingCampaigns = await db.select({ id: campaigns.id }).from(campaigns).limit(1);
  if (existingCampaigns.length === 0) {
    const findProductIds = async (slugs: string[]) => {
      const rows = await db.select({ id: products.id }).from(products).where(inArray(products.slug, slugs));
      return rows.map((row) => row.id);
    };
    const hotCoffeeIds = await findProductIds(['espresso', 'americano', 'latte', 'cappuccino', 'mocha']);
    const dessertIds = await findProductIds(['san-sebastian', 'cheesecake', 'brownie']);
    const latteId = (await findProductIds(['latte']))[0] ?? null;

    const campaignSeeds: Array<{ values: typeof campaigns.$inferInsert; productIds?: number[] }> = [
      {
        values: {
          name: 'İlk Siparişe %15 İndirim',
          description: 'Coffee Gonya’daki ilk online siparişinizde tüm ürünlerde %15 indirim.',
          code: 'ILK15',
          discountType: 'percentage',
          discountValue: 15,
          firstOrderOnly: true,
          usagePerUser: 1,
          isActive: true,
          isPublic: true,
        },
      },
      {
        values: {
          name: '300 TL Üzeri 50 TL İndirim',
          description: '300 TL ve üzeri siparişlerde geçerli 50 TL indirim.',
          code: 'GONYA50',
          discountType: 'fixed',
          discountValue: 5000,
          minOrderKurus: 30000,
          isActive: true,
          isPublic: true,
        },
      },
      {
        values: {
          name: 'İkinci Kahvede %50 İndirim',
          description: 'Sıcak kahvelerde ikinci ürüne %50 indirim.',
          code: 'KAHVE50',
          discountType: 'second_item',
          discountValue: 50,
          isActive: true,
          isPublic: true,
        },
        productIds: hotCoffeeIds,
      },
      {
        values: {
          name: 'Hafta İçi Tatlılarda %20 İndirim',
          description: 'Hafta içi her gün tatlılarda %20 indirim.',
          code: 'TATLI20',
          discountType: 'percentage',
          discountValue: 20,
          daysOfWeek: '1,2,3,4,5',
          isActive: true,
          isPublic: true,
        },
        productIds: dessertIds,
      },
      {
        values: {
          name: 'Happy Hour %25 İndirim',
          description: 'Hafta içi 14:00 - 17:00 arasında tüm siparişlerde otomatik %25 indirim.',
          code: 'HAPPY25',
          discountType: 'percentage',
          discountValue: 25,
          daysOfWeek: '1,2,3,4,5',
          startTime: '14:00',
          endTime: '17:00',
          autoApply: true,
          isActive: true,
          isPublic: true,
        },
      },
      {
        values: {
          name: 'Doğum Gününe Özel Ücretsiz Latte',
          description: 'Doğum gününüzde size özel ücretsiz latte kuponu.',
          code: 'DOGUMGUNU',
          discountType: 'free_product',
          discountValue: 0,
          productId: latteId,
          birthdayOnly: true,
          isActive: true,
          isPublic: false,
        },
      },
    ];

    for (const seed of campaignSeeds) {
      if (seed.values.discountType === 'free_product' && !seed.values.productId) continue;
      const [row] = await db
        .insert(campaigns)
        .values(seed.values)
        .onConflictDoNothing({ target: campaigns.code })
        .returning({ id: campaigns.id });
      if (row && seed.productIds && seed.productIds.length > 0) {
        await db
          .insert(campaignProducts)
          .values(seed.productIds.map((productId) => ({ campaignId: row.id, productId })))
          .onConflictDoNothing();
      }
    }
  }

  // 4. Cafe Tables (1 to 10) for QR digital menu
  const tableRows = Array.from({ length: 10 }, (_, i) => ({
    tableNumber: i + 1,
    label: i < 4 ? `Pencere Kenarı ${i + 1}` : i < 8 ? `Salon Masa ${i + 1}` : `Bahçe Masa ${i + 1}`,
    capacity: i < 4 ? 2 : 4,
    isActive: true,
  }));
  for (const t of tableRows) {
    await db.insert(cafeTables).values(t).onConflictDoNothing({ target: cafeTables.tableNumber });
  }

  // 5. Reviews (seed only if empty)
  const existingReviews = await db.select({ id: reviews.id }).from(reviews).limit(1);
  if (existingReviews.length === 0) {
    await db.insert(reviews).values([
      {
        customerName: 'Elif Yılmaz',
        customerTitle: 'Düzenli Misafir',
        rating: 5,
        comment:
          'San Sebastian ve sıcak latte ikilisi Konya’daki açık ara favorim. İç mekânın sakinliği ve çalışanların güler yüzü her seferinde iyi hissettiriyor.',
        isApproved: true,
        isFeatured: true,
      },
      {
        customerName: 'Mert Karahan',
        customerTitle: 'Mimar',
        rating: 5,
        comment:
          'Çalışmak ve toplantı yapmak için sessiz, ferah bir ortam. Cold brew dengesi harika, QR menü üzerinden masadan bakmak da çok pratik.',
        isApproved: true,
        isFeatured: true,
      },
      {
        customerName: 'Zeynep Demir',
        customerTitle: 'Kahve Tutkunu',
        rating: 5,
        comment:
          'Bakır cezvede gelen Türk kahvesi ve yanındaki fıstıklı lokum detayı gerçekten özenli. Online gel-al siparişleri de tam zamanında hazır oluyor.',
        isApproved: true,
        isFeatured: true,
      },
    ]);
  }

  // 6. Gallery (seed only if empty)
  const existingGallery = await db.select({ id: gallery.id }).from(gallery).limit(1);
  if (existingGallery.length === 0) {
    await db.insert(gallery).values([
      { title: 'Barista Tezgâhı ve Latte Sanatı', category: 'Kahve', imageUrl: IMG_HERO, altText: 'Coffee Gonya barista tezgâhında latte hazırlarken', sortOrder: 1 },
      { title: 'Sıcak Salon Atmosferi', category: 'Atmosfer', imageUrl: IMG_INTERIOR, altText: 'Coffee Gonya ahşap ve traverten detaylı oturma alanı', sortOrder: 2 },
      { title: 'Köpüklü Geleneksel Türk Kahvesi', category: 'Kahve', imageUrl: IMG_TURKISH, altText: 'Bakır cezve ve porselen fincanda Türk kahvesi', sortOrder: 3 },
      { title: 'Taze San Sebastian Cheesecake', category: 'Tatlılar', imageUrl: IMG_CAKE, altText: 'Çikolata soslu San Sebastian cheesecake dilimi', sortOrder: 4 },
      { title: 'Soğuk Demleme ve Ice Latte', category: 'Kahve', imageUrl: IMG_ICED, altText: 'Buzlu latte cam bardakta servis', sortOrder: 5 },
      { title: 'İmza Stoneware Latte', category: 'Kahve', imageUrl: IMG_LATTE, altText: 'Rozetta desenli latte art fincanı', sortOrder: 6 },
    ]);
  }

  console.log('Coffee Gonya veritabanı başlangıç verileri hazır.');
}

// Run when executed directly from CLI
if (process.argv[1]?.includes('seed.ts')) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed hatası:', err);
      process.exit(1);
    });
}
