export type AppTimestamp = number | string;

export type ViewId = 'pos' | 'products' | 'inventory' | 'customers' | 'analytics' | 'ml';

export type PaymentMethod = 'cash' | 'transfer' | 'card';
export type DiscountType = 'amount' | 'percent';
export type OrderStatus = 'completed' | 'cancelled';
export type StockMovementType = 'sale' | 'restock' | 'adjust' | 'return';

export const PRODUCT_CATEGORIES = [
  'Áo thun',
  'Sơ mi',
  'Quần',
  'Áo khoác',
  'Hoodie',
  'Váy / Chân váy',
  'Phụ kiện',
] as const;

export const STUDIO_IMAGE_PRESETS = [
  { label: 'Áo thun trắng', url: '/src/assets/images/product_white_tee_1798394158832.jpg' },
  { label: 'Sơ mi Oxford xanh', url: '/src/assets/images/product_oxford_shirt_1798394157852.jpg' },
  { label: 'Quần denim chàm', url: '/src/assets/images/product_denim_jeans_1798394159654.jpg' },
  { label: 'Blazer linen be', url: '/src/assets/images/product_beige_blazer_1798394160065.jpg' },
  { label: 'Hoodie đen than', url: '/src/assets/images/product_black_hoodie_1798394158548.jpg' },
  { label: 'Chân váy xếp ly kem', url: '/src/assets/images/product_pleated_skirt_1798394158811.jpg' },
] as const;

export const LIMITS = {
  STORE_NAME_MAX: 120,
  PHONE_MAX: 30,
  ADDRESS_MAX: 240,
  CODE_MAX: 32,
  PRODUCT_NAME_MAX: 140,
  CATEGORY_MAX: 60,
  SIZE_MAX: 40,
  COLOR_MAX: 40,
  IMAGE_URL_MAX: 500,
  CUSTOMER_NAME_MAX: 120,
  EMAIL_MAX: 120,
  NOTE_MAX: 300,
  REASON_MAX: 240,
  MAX_ORDER_ITEMS: 50,
} as const;

export interface StoreProfile {
  ownerId: string;
  storeName: string;
  phone: string;
  address: string;
  seeded: boolean;
  createdAt?: AppTimestamp | null;
  updatedAt?: AppTimestamp | null;
}

export interface Product {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  category: string;
  size: string;
  color: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  lowStockThreshold: number;
  imageUrl: string;
  active: boolean;
  createdAt?: AppTimestamp | null;
  updatedAt?: AppTimestamp | null;
}

export interface Customer {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  note: string;
  totalSpent: number;
  orderCount: number;
  createdAt?: AppTimestamp | null;
  updatedAt?: AppTimestamp | null;
}

export interface OrderItem {
  productId: string;
  code: string;
  name: string;
  size: string;
  color: string;
  category: string;
  costPrice: number;
  salePrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  ownerId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  itemCount: number;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  totalAmount: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  changeAmount: number;
  status: OrderStatus;
  note: string;
  orderDate: string; // YYYY-MM-DD
  createdAt?: AppTimestamp | null;
  updatedAt?: AppTimestamp | null;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  productId: string;
  productCode: string;
  productName: string;
  type: StockMovementType;
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  orderId: string;
  createdAt?: AppTimestamp | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
