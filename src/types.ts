export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface ProductExtra {
  id: number;
  productId: number;
  name: string;
  priceKurus: number;
  isAvailable: boolean;
}

export interface Product {
  id: number;
  categoryId: number;
  name: string;
  slug: string;
  description: string;
  priceKurus: number;
  imageUrl: string;
  inStock: boolean;
  isFeatured: boolean;
  isPopular: boolean;
  sortOrder?: number;
  categoryName: string;
  categorySlug?: string;
  extras?: ProductExtra[];
}

export interface CartItem {
  key: string; // productId + sorted extraIds
  productId: number;
  name: string;
  imageUrl: string;
  unitPriceKurus: number;
  extras: ProductExtra[];
  quantity: number;
}

export interface CafeTable {
  id: number;
  tableNumber: number;
  label: string;
  capacity: number;
  isActive: boolean;
  menuUrl?: string;
  qrDataUrl?: string;
}

export interface Review {
  id: number;
  customerName: string;
  customerTitle: string;
  rating: number;
  comment: string;
  isApproved: boolean;
  isFeatured: boolean;
  createdAt: string;
}

export interface GalleryItem {
  id: number;
  title: string;
  category: string;
  imageUrl: string;
  altText: string;
  sortOrder: number;
}

export interface OrderItemSnapshot {
  id?: number;
  productId?: number | null;
  productNameSnapshot: string;
  unitPriceKurus: number;
  extrasSnapshot: Array<{ id: number; name: string; priceKurus: number }>;
  extrasTotalKurus: number;
  quantity: number;
  lineTotalKurus: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  tableNumber?: number | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  orderType: 'pickup' | 'delivery' | 'dine_in';
  address: string;
  note: string;
  paymentMethod: string;
  subtotalKurus: number;
  deliveryFeeKurus: number;
  discountKurus?: number;
  totalKurus: number;
  rewardId?: number | null;
  rewardNameSnapshot?: string;
  pointsSpent?: number;
  campaignId?: number | null;
  couponId?: number | null;
  campaignCodeSnapshot?: string;
  campaignNameSnapshot?: string;
  campaignDiscountKurus?: number;
  status: string;
  createdAt: string;
  items?: OrderItemSnapshot[];
}

export interface Reservation {
  id: number;
  reservationNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  date: string;
  time: string;
  guestCount: number;
  specialRequest: string;
  status: string;
  createdAt: string;
}

export interface Principal {
  kind: 'user' | 'admin';
  id: number;
  fullName: string;
  email?: string;
  phone?: string;
  username?: string;
  role: 'customer' | 'admin' | 'staff';
  mustChangePassword?: boolean;
  points?: number;
  birthDate?: string | null;
}

export type CampaignDiscountType = 'percentage' | 'fixed' | 'free_product' | 'second_item';

export interface Campaign {
  id: number;
  name: string;
  description: string;
  code: string;
  discountType: CampaignDiscountType;
  discountValue: number;
  productId: number | null;
  productName?: string | null;
  productIds?: number[];
  minOrderKurus: number;
  usageLimit: number | null;
  usagePerUser: number | null;
  firstOrderOnly: boolean;
  birthdayOnly: boolean;
  autoApply: boolean;
  isPublic: boolean;
  isActive: boolean;
  validFrom: string | null;
  validUntil: string | null;
  daysOfWeek: string;
  startTime: string;
  endTime: string;
  createdAt?: string;
  updatedAt?: string;
  redemptionCount?: number;
  couponCount?: number;
}

export interface PublicCampaign {
  id: number;
  name: string;
  description: string;
  code: string;
  discountType: CampaignDiscountType;
  discountValue: number;
  productId: number | null;
  productName: string | null;
  minOrderKurus: number;
  firstOrderOnly: boolean;
  birthdayOnly: boolean;
  autoApply: boolean;
  validFrom: string | null;
  validUntil: string | null;
  daysOfWeek: string;
  startTime: string;
  endTime: string;
  remainingUses: number | null;
  currentlyValid: boolean;
}

export interface CampaignCoupon {
  id: number;
  campaignId: number;
  campaignName?: string | null;
  campaignCode?: string | null;
  userId: number;
  customerName?: string | null;
  customerEmail?: string | null;
  code: string;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface CampaignRedemption {
  id: number;
  campaignId: number | null;
  couponId: number | null;
  userId: number | null;
  orderId: number | null;
  campaignNameSnapshot: string;
  codeSnapshot: string;
  discountKurus: number;
  status: string;
  createdAt: string;
  cancelledAt: string | null;
  customerName: string | null;
  customerEmail: string | null;
  orderNumber: string | null;
  orderStatus: string | null;
}

export interface AppliedCampaignPreview {
  id: number;
  name: string;
  description: string;
  code: string;
  discountType: CampaignDiscountType;
  discountValue: number;
  autoApply: boolean;
  couponApplied: boolean;
}

export interface CampaignValidationResult {
  campaign: AppliedCampaignPreview | null;
  discountKurus: number;
  autoApplied: boolean;
}

export interface Reward {
  id: number;
  name: string;
  description: string;
  pointsCost: number;
  type: 'discount' | 'free_product';
  discountKurus: number;
  productId: number | null;
  productName?: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerReward extends Reward {
  eligible: boolean;
  missingPoints: number;
}

export interface LoyaltyTransaction {
  id: number;
  userId: number;
  orderId?: number | null;
  rewardId?: number | null;
  type: 'earn' | 'redeem' | 'manual_add' | 'manual_deduct' | 'refund' | 'revoke';
  points: number;
  description: string;
  createdAt: string;
  customerName?: string | null;
  customerEmail?: string | null;
  orderNumber?: string | null;
  rewardName?: string | null;
  adminName?: string | null;
}

export interface CustomerLoyalty {
  loyaltyEnabled: boolean;
  earnRate: number;
  balance: number;
  rewards: CustomerReward[];
  transactions: LoyaltyTransaction[];
}

export interface ContactMessage {
  id: number;
  fullName: string;
  email: string;
  subject: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}
