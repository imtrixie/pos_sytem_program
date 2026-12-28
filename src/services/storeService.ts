import {
  generateDocId,
  generateOrderNumber,
  sanitizeCode,
  toDateKey,
  toTimestampMs,
} from '../lib/format';
import { buildSeedOrders, SEED_CUSTOMERS, SEED_PRODUCTS } from '../lib/seedData';
import {
  CartItem,
  Customer,
  DiscountType,
  LIMITS,
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  StockMovement,
  StockMovementType,
  StoreProfile,
} from '../types';

export interface StoreSnapshot {
  profile: StoreProfile;
  products: Product[];
  customers: Customer[];
  orders: Order[];
  movements: StockMovement[];
}

const STORE_KEY_PREFIX = 'trixie_pos_store_v1:';

function storeKey(ownerId: string): string {
  return `${STORE_KEY_PREFIX}${ownerId}`;
}

function createEmptyStore(ownerId: string, displayName?: string | null): StoreSnapshot {
  const now = Date.now();
  return {
    profile: {
      ownerId,
      storeName: (displayName ? displayName.trim() : 'Trixie POS').slice(0, LIMITS.STORE_NAME_MAX),
      phone: '',
      address: '',
      seeded: false,
      createdAt: now,
      updatedAt: now,
    },
    products: [],
    customers: [],
    orders: [],
    movements: [],
  };
}

function sortSnapshot(data: StoreSnapshot): StoreSnapshot {
  return {
    profile: data.profile,
    products: [...data.products].sort((a, b) => a.code.localeCompare(b.code)),
    customers: [...data.customers].sort((a, b) => b.totalSpent - a.totalSpent),
    orders: [...data.orders].sort((a, b) => {
      const cmp = b.orderDate.localeCompare(a.orderDate);
      if (cmp !== 0) return cmp;
      return toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt);
    }),
    movements: [...data.movements].sort(
      (a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt)
    ),
  };
}

function writeStore(ownerId: string, data: StoreSnapshot): StoreSnapshot {
  const sorted = sortSnapshot(data);
  window.localStorage.setItem(storeKey(ownerId), JSON.stringify(sorted));
  return sorted;
}

export function loadStoreSnapshot(ownerId: string, displayName?: string | null): StoreSnapshot {
  try {
    const raw = window.localStorage.getItem(storeKey(ownerId));
    if (!raw) {
      return writeStore(ownerId, createEmptyStore(ownerId, displayName));
    }
    const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
    const fallback = createEmptyStore(ownerId, displayName);
    return sortSnapshot({
      profile: parsed.profile ?? fallback.profile,
      products: Array.isArray(parsed.products) ? parsed.products : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      movements: Array.isArray(parsed.movements) ? parsed.movements : [],
    });
  } catch {
    return writeStore(ownerId, createEmptyStore(ownerId, displayName));
  }
}

export async function ensureStoreProfile(
  ownerId: string,
  displayName?: string | null
): Promise<StoreProfile> {
  return loadStoreSnapshot(ownerId, displayName).profile;
}

export async function updateStoreProfile(
  ownerId: string,
  input: { storeName: string; phone: string; address: string }
): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  return writeStore(ownerId, {
    ...current,
    profile: {
      ...current.profile,
      storeName: input.storeName.trim().slice(0, LIMITS.STORE_NAME_MAX) || 'Trixie POS',
      phone: input.phone.trim().slice(0, LIMITS.PHONE_MAX),
      address: input.address.trim().slice(0, LIMITS.ADDRESS_MAX),
      updatedAt: Date.now(),
    },
  });
}

export interface ProductInput {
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
}

export async function createProduct(ownerId: string, input: ProductInput): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  const now = Date.now();
  const productId = generateDocId('prod');
  const code = sanitizeCode(input.code) || `SP-${String(now).slice(-4)}`;
  const stock = Math.max(0, Math.floor(input.stock));
  const name = input.name.trim().slice(0, LIMITS.PRODUCT_NAME_MAX);

  const product: Product = {
    id: productId,
    ownerId,
    code,
    name,
    category: input.category.trim().slice(0, LIMITS.CATEGORY_MAX) || 'Khác',
    size: input.size.trim().slice(0, LIMITS.SIZE_MAX),
    color: input.color.trim().slice(0, LIMITS.COLOR_MAX),
    costPrice: Math.max(0, Math.round(input.costPrice)),
    salePrice: Math.max(0, Math.round(input.salePrice)),
    stock,
    lowStockThreshold: Math.max(0, Math.floor(input.lowStockThreshold)),
    imageUrl: input.imageUrl.trim().slice(0, LIMITS.IMAGE_URL_MAX),
    active: Boolean(input.active),
    createdAt: now,
    updatedAt: now,
  };

  const nextMovements = [...current.movements];
  if (stock > 0) {
    nextMovements.unshift({
      id: generateDocId('mov'),
      ownerId,
      productId,
      productCode: code,
      productName: name,
      type: 'restock',
      quantityDelta: stock,
      stockBefore: 0,
      stockAfter: stock,
      reason: 'Khởi tạo tồn kho sản phẩm mới',
      orderId: '',
      createdAt: now,
    });
  }

  return writeStore(ownerId, {
    ...current,
    products: [...current.products, product],
    movements: nextMovements,
  });
}

export async function updateProduct(
  ownerId: string,
  existingProduct: Product,
  input: ProductInput
): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  const now = Date.now();
  const code = sanitizeCode(input.code) || existingProduct.code;
  const newStock = Math.max(0, Math.floor(input.stock));
  const delta = newStock - existingProduct.stock;
  const name = input.name.trim().slice(0, LIMITS.PRODUCT_NAME_MAX);

  const updatedProducts = current.products.map((p) =>
    p.id === existingProduct.id
      ? {
          ...p,
          code,
          name,
          category: input.category.trim().slice(0, LIMITS.CATEGORY_MAX) || 'Khác',
          size: input.size.trim().slice(0, LIMITS.SIZE_MAX),
          color: input.color.trim().slice(0, LIMITS.COLOR_MAX),
          costPrice: Math.max(0, Math.round(input.costPrice)),
          salePrice: Math.max(0, Math.round(input.salePrice)),
          stock: newStock,
          lowStockThreshold: Math.max(0, Math.floor(input.lowStockThreshold)),
          imageUrl: input.imageUrl.trim().slice(0, LIMITS.IMAGE_URL_MAX),
          active: Boolean(input.active),
          updatedAt: now,
        }
      : p
  );

  const nextMovements = [...current.movements];
  if (delta !== 0) {
    nextMovements.unshift({
      id: generateDocId('mov'),
      ownerId,
      productId: existingProduct.id,
      productCode: code,
      productName: name,
      type: delta > 0 ? 'restock' : 'adjust',
      quantityDelta: delta,
      stockBefore: existingProduct.stock,
      stockAfter: newStock,
      reason: 'Cập nhật tồn kho từ danh mục sản phẩm',
      orderId: '',
      createdAt: now,
    });
  }

  return writeStore(ownerId, {
    ...current,
    products: updatedProducts,
    movements: nextMovements,
  });
}

export async function deleteProduct(ownerId: string, productId: string): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  return writeStore(ownerId, {
    ...current,
    products: current.products.filter((p) => p.id !== productId),
  });
}

export async function adjustProductStock(
  ownerId: string,
  product: Product,
  params: { type: StockMovementType; quantityDelta: number; reason: string }
): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  const existing = current.products.find((p) => p.id === product.id);
  if (!existing) return current;

  const stockAfter = Math.max(0, existing.stock + Math.floor(params.quantityDelta));
  const actualDelta = stockAfter - existing.stock;
  if (actualDelta === 0) return current;

  const now = Date.now();
  const updatedProducts = current.products.map((p) =>
    p.id === existing.id ? { ...p, stock: stockAfter, updatedAt: now } : p
  );

  const movement: StockMovement = {
    id: generateDocId('mov'),
    ownerId,
    productId: existing.id,
    productCode: existing.code,
    productName: existing.name,
    type: params.type,
    quantityDelta: actualDelta,
    stockBefore: existing.stock,
    stockAfter,
    reason: params.reason.trim().slice(0, LIMITS.REASON_MAX) || 'Điều chỉnh tồn kho',
    orderId: '',
    createdAt: now,
  };

  return writeStore(ownerId, {
    ...current,
    products: updatedProducts,
    movements: [movement, ...current.movements],
  });
}

export interface CustomerInput {
  code: string;
  name: string;
  phone: string;
  email: string;
  note: string;
}

export async function createCustomer(
  ownerId: string,
  input: CustomerInput
): Promise<{ customer: Customer; snapshot: StoreSnapshot }> {
  const current = loadStoreSnapshot(ownerId);
  const now = Date.now();
  const customerId = generateDocId('cust');
  const code = sanitizeCode(input.code) || `KH-${String(now).slice(-4)}`;
  const customer: Customer = {
    id: customerId,
    ownerId,
    code,
    name: input.name.trim().slice(0, LIMITS.CUSTOMER_NAME_MAX),
    phone: input.phone.trim().slice(0, LIMITS.PHONE_MAX),
    email: input.email.trim().slice(0, LIMITS.EMAIL_MAX),
    note: input.note.trim().slice(0, LIMITS.NOTE_MAX),
    totalSpent: 0,
    orderCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const snapshot = writeStore(ownerId, {
    ...current,
    customers: [...current.customers, customer],
  });

  return { customer, snapshot };
}

export async function updateCustomer(
  ownerId: string,
  customerId: string,
  input: CustomerInput
): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  const code = sanitizeCode(input.code) || 'KH-001';
  const now = Date.now();

  return writeStore(ownerId, {
    ...current,
    customers: current.customers.map((c) =>
      c.id === customerId
        ? {
            ...c,
            code,
            name: input.name.trim().slice(0, LIMITS.CUSTOMER_NAME_MAX),
            phone: input.phone.trim().slice(0, LIMITS.PHONE_MAX),
            email: input.email.trim().slice(0, LIMITS.EMAIL_MAX),
            note: input.note.trim().slice(0, LIMITS.NOTE_MAX),
            updatedAt: now,
          }
        : c
    ),
  });
}

export async function deleteCustomer(ownerId: string, customerId: string): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  return writeStore(ownerId, {
    ...current,
    customers: current.customers.filter((c) => c.id !== customerId),
  });
}

export interface CreateOrderParams {
  cart: CartItem[];
  customer: Customer | null;
  discountType: DiscountType;
  discountValue: number;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  note: string;
}

export async function createOrder(
  ownerId: string,
  params: CreateOrderParams
): Promise<{ order: Order; snapshot: StoreSnapshot }> {
  if (params.cart.length === 0) {
    throw new Error('Giỏ hàng đang trống.');
  }
  if (params.cart.length > LIMITS.MAX_ORDER_ITEMS) {
    throw new Error(`Mỗi hóa đơn tối đa ${LIMITS.MAX_ORDER_ITEMS} dòng sản phẩm.`);
  }

  const current = loadStoreSnapshot(ownerId);
  const prodMap = new Map(current.products.map((p) => [p.id, p]));

  for (const item of params.cart) {
    const fresh = prodMap.get(item.product.id);
    if (!fresh) {
      throw new Error(`Sản phẩm "${item.product.name}" không còn tồn tại.`);
    }
    if (item.quantity <= 0) {
      throw new Error(`Số lượng không hợp lệ cho ${fresh.name}.`);
    }
    if (item.quantity > fresh.stock) {
      throw new Error(`Sản phẩm "${fresh.name}" chỉ còn ${fresh.stock} trong kho.`);
    }
  }

  const now = Date.now();
  const orderId = generateDocId('ord');
  const orderNumber = generateOrderNumber();

  const items: OrderItem[] = params.cart.map((c) => ({
    productId: c.product.id,
    code: c.product.code,
    name: c.product.name,
    size: c.product.size,
    color: c.product.color,
    category: c.product.category,
    costPrice: c.product.costPrice,
    salePrice: c.product.salePrice,
    quantity: Math.floor(c.quantity),
    lineTotal: Math.round(c.product.salePrice * c.quantity),
  }));

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const totalCost = items.reduce((sum, i) => sum + Math.round(i.costPrice * i.quantity), 0);

  const rawDiscount = Math.max(0, params.discountValue);
  const discountAmount =
    params.discountType === 'percent'
      ? Math.round((subtotal * Math.min(100, rawDiscount)) / 100)
      : Math.min(subtotal, Math.round(rawDiscount));
  const totalAmount = Math.max(0, subtotal - discountAmount);
  const profit = totalAmount - totalCost;
  const cashReceived =
    params.paymentMethod === 'cash'
      ? Math.max(totalAmount, Math.round(params.cashReceived))
      : totalAmount;
  const changeAmount =
    params.paymentMethod === 'cash' ? Math.max(0, cashReceived - totalAmount) : 0;

  const order: Order = {
    id: orderId,
    ownerId,
    orderNumber,
    customerId: params.customer?.id || '',
    customerName: (params.customer?.name || 'Khách lẻ').slice(0, LIMITS.CUSTOMER_NAME_MAX),
    customerPhone: (params.customer?.phone || '').slice(0, LIMITS.PHONE_MAX),
    items,
    itemCount,
    subtotal,
    discountType: params.discountType,
    discountValue:
      params.discountType === 'percent' ? Math.min(100, rawDiscount) : Math.round(rawDiscount),
    discountAmount,
    totalAmount,
    totalCost,
    profit,
    paymentMethod: params.paymentMethod,
    cashReceived,
    changeAmount,
    status: 'completed',
    note: params.note.trim().slice(0, LIMITS.NOTE_MAX),
    orderDate: toDateKey(new Date()),
    createdAt: now,
    updatedAt: now,
  };

  const nextMovements = [...current.movements];
  const updatedProducts = current.products.map((p) => {
    const sold = params.cart.find((c) => c.product.id === p.id);
    if (!sold) return p;
    const nextStock = Math.max(0, p.stock - sold.quantity);
    nextMovements.unshift({
      id: generateDocId('mov'),
      ownerId,
      productId: p.id,
      productCode: p.code,
      productName: p.name,
      type: 'sale',
      quantityDelta: -sold.quantity,
      stockBefore: p.stock,
      stockAfter: nextStock,
      reason: `Bán theo hóa đơn ${orderNumber}`,
      orderId,
      createdAt: now,
    });
    return { ...p, stock: nextStock, updatedAt: now };
  });

  const updatedCustomers = params.customer
    ? current.customers.map((c) =>
        c.id === params.customer!.id
          ? {
              ...c,
              totalSpent: Math.max(0, c.totalSpent + totalAmount),
              orderCount: Math.max(0, c.orderCount + 1),
              updatedAt: now,
            }
          : c
      )
    : current.customers;

  const snapshot = writeStore(ownerId, {
    ...current,
    products: updatedProducts,
    customers: updatedCustomers,
    orders: [order, ...current.orders],
    movements: nextMovements,
  });

  return { order, snapshot };
}

export async function cancelOrder(
  ownerId: string,
  order: Order,
  _productsMap: Map<string, Product>,
  _customersMap: Map<string, Customer>,
  reason: string
): Promise<StoreSnapshot> {
  if (order.status === 'cancelled') return loadStoreSnapshot(ownerId);
  const current = loadStoreSnapshot(ownerId);
  const now = Date.now();
  const updatedNote = [order.note, reason.trim() ? `Hủy: ${reason.trim()}` : 'Đã hủy đơn']
    .filter(Boolean)
    .join(' · ')
    .slice(0, LIMITS.NOTE_MAX);

  const returnQtyByProduct = new Map<string, number>();
  for (const item of order.items) {
    returnQtyByProduct.set(
      item.productId,
      (returnQtyByProduct.get(item.productId) || 0) + item.quantity
    );
  }

  const nextMovements = [...current.movements];
  const updatedProducts = current.products.map((p) => {
    const qty = returnQtyByProduct.get(p.id);
    if (!qty) return p;
    const nextStock = p.stock + qty;
    nextMovements.unshift({
      id: generateDocId('mov'),
      ownerId,
      productId: p.id,
      productCode: p.code,
      productName: p.name,
      type: 'return',
      quantityDelta: qty,
      stockBefore: p.stock,
      stockAfter: nextStock,
      reason: `Hoàn kho do hủy hóa đơn ${order.orderNumber}`,
      orderId: order.id,
      createdAt: now,
    });
    return { ...p, stock: nextStock, updatedAt: now };
  });

  const updatedCustomers = order.customerId
    ? current.customers.map((c) =>
        c.id === order.customerId
          ? {
              ...c,
              totalSpent: Math.max(0, c.totalSpent - order.totalAmount),
              orderCount: Math.max(0, c.orderCount - 1),
              updatedAt: now,
            }
          : c
      )
    : current.customers;

  return writeStore(ownerId, {
    ...current,
    products: updatedProducts,
    customers: updatedCustomers,
    orders: current.orders.map((o) =>
      o.id === order.id ? { ...o, status: 'cancelled', note: updatedNote, updatedAt: now } : o
    ),
    movements: nextMovements,
  });
}

export async function seedSampleData(ownerId: string): Promise<StoreSnapshot> {
  const current = loadStoreSnapshot(ownerId);
  const now = Date.now();

  const seededProducts: Product[] = SEED_PRODUCTS.map((p) => ({
    ...p,
    ownerId,
    active: true,
    createdAt: now,
    updatedAt: now,
  }));

  const seededMovements: StockMovement[] = SEED_PRODUCTS.map((p) => ({
    id: `mov-seed-${p.code.toLowerCase()}`,
    ownerId,
    productId: p.id,
    productCode: p.code,
    productName: p.name,
    type: 'restock',
    quantityDelta: p.stock,
    stockBefore: 0,
    stockAfter: p.stock,
    reason: 'Nhập kho dữ liệu mẫu ban đầu',
    orderId: '',
    createdAt: now,
  }));

  const seededCustomers: Customer[] = SEED_CUSTOMERS.map((c) => ({
    ...c,
    ownerId,
    createdAt: now,
    updatedAt: now,
  }));

  const seededOrders: Order[] = buildSeedOrders().map((o) => ({
    ...o,
    ownerId,
    createdAt: now,
    updatedAt: now,
  }));

  return writeStore(ownerId, {
    profile: {
      ...current.profile,
      seeded: true,
      updatedAt: now,
    },
    products: seededProducts,
    customers: seededCustomers,
    orders: seededOrders,
    movements: seededMovements,
  });
}
