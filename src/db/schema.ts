import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(), // Firebase Auth UID (nullable for email/password accounts)
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'), // scrypt hash for email/password users
    role: text('role').notNull().default('customer'), // 'customer' | 'admin'
    status: text('status').notNull().default('active'), // 'active' | 'blocked'
    points: integer('points').notNull().default(0), // sadakat puan bakiyesi
    birthDate: text('birth_date'), // YYYY-MM-DD (doğum günü kampanyaları için)
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_email').on(table.email), index('idx_users_phone').on(table.phone)],
);

export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('admin'), // 'admin' | 'staff'
  passwordHash: text('password_hash').notNull(),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull().default(''),
    priceKurus: integer('price_kurus').notNull(),
    imageUrl: text('image_url').notNull().default(''),
    inStock: boolean('in_stock').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    isPopular: boolean('is_popular').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_products_category').on(table.categoryId),
    index('idx_products_featured').on(table.isFeatured),
  ],
);

export const productExtras = pgTable(
  'product_extras',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    priceKurus: integer('price_kurus').notNull().default(0),
    isAvailable: boolean('is_available').notNull().default(true),
  },
  (table) => [index('idx_extras_product').on(table.productId)],
);

// Sadakat ödülleri: indirim veya ücretsiz ürün
export const rewards = pgTable(
  'rewards',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    pointsCost: integer('points_cost').notNull(), // ödül için gereken puan
    type: text('type').notNull().default('discount'), // 'discount' | 'free_product'
    discountKurus: integer('discount_kurus').notNull().default(0), // 'discount' türü için indirim tutarı
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_rewards_active').on(table.isActive, table.sortOrder)],
);

// Kampanyalar: kod ile veya otomatik uygulanan indirimler
export const campaigns = pgTable(
  'campaigns',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    code: text('code').notNull().unique(),
    discountType: text('discount_type').notNull().default('percentage'), // 'percentage' | 'fixed' | 'free_product' | 'second_item'
    discountValue: integer('discount_value').notNull().default(0), // yüzde (1-100) veya sabit tutar (kuruş)
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }), // free_product için ücretsiz ürün
    minOrderKurus: integer('min_order_kurus').notNull().default(0),
    usageLimit: integer('usage_limit'), // toplam kullanım limiti (null = sınırsız)
    usagePerUser: integer('usage_per_user'), // müşteri başına kullanım limiti (null = sınırsız)
    firstOrderOnly: boolean('first_order_only').notNull().default(false),
    birthdayOnly: boolean('birthday_only').notNull().default(false),
    autoApply: boolean('auto_apply').notNull().default(false), // kod girmeden otomatik uygula
    isPublic: boolean('is_public').notNull().default(true), // herkese açık kod + ana sayfada gösterim
    isActive: boolean('is_active').notNull().default(true),
    validFrom: timestamp('valid_from'),
    validUntil: timestamp('valid_until'),
    daysOfWeek: text('days_of_week').notNull().default(''), // '1,2,3' (0=Pazar) boş = her gün
    startTime: text('start_time').notNull().default(''), // 'HH:MM' boş = gün boyu
    endTime: text('end_time').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_campaigns_active').on(table.isActive, table.autoApply)],
);

// Kampanyanın kapsadığı ürünler (boşsa tüm ürünler)
export const campaignProducts = pgTable(
  'campaign_products',
  {
    id: serial('id').primaryKey(),
    campaignId: integer('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
  },
  (table) => [uniqueIndex('idx_campaign_products_unique').on(table.campaignId, table.productId)],
);

// Kişiye özel kuponlar (bir kampanyaya ve müşteriye bağlı benzersiz kod)
export const coupons = pgTable(
  'coupons',
  {
    id: serial('id').primaryKey(),
    campaignId: integer('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    code: text('code').notNull().unique(),
    maxUses: integer('max_uses').notNull().default(1),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_coupons_user').on(table.userId),
    index('idx_coupons_campaign').on(table.campaignId),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    tableNumber: integer('table_number'),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerEmail: text('customer_email').notNull().default(''),
    orderType: text('order_type').notNull().default('pickup'), // 'pickup' | 'delivery' | 'dine_in'
    address: text('address').notNull().default(''),
    note: text('note').notNull().default(''),
    paymentMethod: text('payment_method').notNull().default('pay_at_cafe'), // 'cash_on_delivery' | 'pay_at_cafe'
    subtotalKurus: integer('subtotal_kurus').notNull(),
    deliveryFeeKurus: integer('delivery_fee_kurus').notNull().default(0),
    discountKurus: integer('discount_kurus').notNull().default(0), // sadakat ödülü indirimi
    totalKurus: integer('total_kurus').notNull(),
    rewardId: integer('reward_id').references(() => rewards.id, { onDelete: 'set null' }),
    rewardNameSnapshot: text('reward_name_snapshot').notNull().default(''),
    pointsSpent: integer('points_spent').notNull().default(0), // bu siparişte kullanılan ödül puanı
    campaignId: integer('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
    couponId: integer('coupon_id').references(() => coupons.id, { onDelete: 'set null' }),
    campaignCodeSnapshot: text('campaign_code_snapshot').notNull().default(''),
    campaignNameSnapshot: text('campaign_name_snapshot').notNull().default(''),
    campaignDiscountKurus: integer('campaign_discount_kurus').notNull().default(0),
    status: text('status').notNull().default('new'), // 'new' | 'confirmed' | 'preparing' | 'ready' | 'on_the_way' | 'delivered' | 'cancelled'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_orders_number').on(table.orderNumber),
    index('idx_orders_user').on(table.userId),
    index('idx_orders_status').on(table.status),
    index('idx_orders_created').on(table.createdAt),
  ],
);

export interface OrderExtraSnapshot {
  id: number;
  name: string;
  priceKurus: number;
}

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    productNameSnapshot: text('product_name_snapshot').notNull(),
    unitPriceKurus: integer('unit_price_kurus').notNull(),
    extrasSnapshot: jsonb('extras_snapshot').$type<OrderExtraSnapshot[]>().notNull().default([]),
    extrasTotalKurus: integer('extras_total_kurus').notNull().default(0),
    quantity: integer('quantity').notNull(),
    lineTotalKurus: integer('line_total_kurus').notNull(),
  },
  (table) => [index('idx_order_items_order').on(table.orderId)],
);

export const reservations = pgTable(
  'reservations',
  {
    id: serial('id').primaryKey(),
    reservationNumber: text('reservation_number').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerEmail: text('customer_email').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    time: text('time').notNull(), // HH:MM
    guestCount: integer('guest_count').notNull(),
    specialRequest: text('special_request').notNull().default(''),
    status: text('status').notNull().default('pending'), // 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'completed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_reservations_date_time').on(table.date, table.time),
    index('idx_reservations_user').on(table.userId),
    index('idx_reservations_number').on(table.reservationNumber),
  ],
);

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  customerName: text('customer_name').notNull(),
  customerTitle: text('customer_title').notNull().default('Misafir'),
  rating: integer('rating').notNull().default(5),
  comment: text('comment').notNull(),
  isApproved: boolean('is_approved').notNull().default(false),
  isFeatured: boolean('is_featured').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gallery = pgTable('gallery', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Atmosfer'),
  imageUrl: text('image_url').notNull(),
  altText: text('alt_text').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const settings = pgTable('settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cafeTables = pgTable('tables', {
  id: serial('id').primaryKey(),
  tableNumber: integer('table_number').notNull().unique(),
  label: text('label').notNull(),
  capacity: integer('capacity').notNull().default(4),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Sadakat puan hareketleri (kazanım, ödül kullanımı, manuel ekleme/düşme, iade, iptal)
export const loyaltyTransactions = pgTable(
  'loyalty_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    rewardId: integer('reward_id').references(() => rewards.id, { onDelete: 'set null' }),
    type: text('type').notNull(), // 'earn' | 'redeem' | 'manual_add' | 'manual_deduct' | 'refund' | 'revoke'
    points: integer('points').notNull(), // pozitif: ekleme, negatif: düşme
    description: text('description').notNull().default(''),
    createdByAdminId: integer('created_by_admin_id').references(() => admins.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_loyalty_tx_user').on(table.userId),
    index('idx_loyalty_tx_order').on(table.orderId),
    index('idx_loyalty_tx_created').on(table.createdAt),
    uniqueIndex('idx_loyalty_tx_order_type_unique')
      .on(table.orderId, table.type)
      .where(sql`${table.orderId} IS NOT NULL AND ${table.type} IN ('earn', 'redeem', 'refund', 'revoke')`),
  ],
);

// Kampanya / kupon kullanım geçmişi (sipariş iptalinde kayıt 'cancelled' olur)
export const campaignRedemptions = pgTable(
  'campaign_redemptions',
  {
    id: serial('id').primaryKey(),
    campaignId: integer('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
    couponId: integer('coupon_id').references(() => coupons.id, { onDelete: 'set null' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    campaignNameSnapshot: text('campaign_name_snapshot').notNull().default(''),
    codeSnapshot: text('code_snapshot').notNull().default(''),
    discountKurus: integer('discount_kurus').notNull().default(0),
    status: text('status').notNull().default('active'), // 'active' | 'cancelled'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    cancelledAt: timestamp('cancelled_at'),
  },
  (table) => [
    index('idx_campaign_redemptions_campaign').on(table.campaignId),
    index('idx_campaign_redemptions_coupon').on(table.couponId),
    index('idx_campaign_redemptions_user').on(table.userId),
    index('idx_campaign_redemptions_order').on(table.orderId),
  ],
);

// Relations
export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  extras: many(productExtras),
}));

export const productExtrasRelations = relations(productExtras, ({ one }) => ({
  product: one(products, {
    fields: [productExtras.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));

export const reservationsRelations = relations(reservations, ({ one }) => ({
  user: one(users, {
    fields: [reservations.userId],
    references: [users.id],
  }),
}));
