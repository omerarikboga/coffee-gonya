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
  totalKurus: number;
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
