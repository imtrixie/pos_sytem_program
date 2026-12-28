import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthGate } from './components/AuthGate';
import { CustomersView } from './components/CustomersView';
import { InventoryView } from './components/InventoryView';
import { MlAnalyticsView } from './components/MlAnalyticsView';
import { PosView } from './components/PosView';
import { ProductsView } from './components/ProductsView';
import { ReceiptModal } from './components/ReceiptModal';
import { StoreSettingsModal } from './components/StoreSettingsModal';
import {
  clearSession,
  LocalSessionUser,
  restoreSession,
} from './services/localAuthService';
import {
  adjustProductStock,
  cancelOrder,
  createCustomer,
  createOrder,
  createProduct,
  CustomerInput,
  deleteCustomer,
  deleteProduct,
  loadStoreSnapshot,
  ProductInput,
  seedSampleData,
  StoreSnapshot,
  updateCustomer,
  updateProduct,
  updateStoreProfile,
} from './services/storeService';
import {
  CartItem,
  Customer,
  DiscountType,
  Order,
  PaymentMethod,
  Product,
  StockMovement,
  StockMovementType,
  StoreProfile,
  ViewId,
} from './types';

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof ShoppingCart }[] = [
  { id: 'pos', label: 'Bán hàng', icon: ShoppingCart },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'inventory', label: 'Tồn kho', icon: Boxes },
  { id: 'customers', label: 'Khách hàng', icon: Users },
  { id: 'analytics', label: 'Doanh thu', icon: BarChart3 },
  { id: 'ml', label: 'Phân tích ML', icon: TrendingUp },
];

const VIEW_TITLES: Record<ViewId, string> = {
  pos: 'Bán hàng tại quầy',
  products: 'Quản lý sản phẩm',
  inventory: 'Quản lý tồn kho',
  customers: 'Khách hàng',
  analytics: 'Thống kê doanh thu',
  ml: 'Phân tích ML & Dự báo',
};

interface Toast {
  id: number;
  message: string;
  tone: 'ok' | 'error';
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<LocalSessionUser | null>(null);
  const [storeProfile, setStoreProfile] = useState<StoreProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeView, setActiveView] = useState<ViewId>('pos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  function showToast(message: string, tone: 'ok' | 'error' = 'ok') {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }

  function applySnapshot(snapshot: StoreSnapshot) {
    setStoreProfile(snapshot.profile);
    setProducts(snapshot.products);
    setCustomers(snapshot.customers);
    setOrders(snapshot.orders);
    setMovements(snapshot.movements);
  }

  useEffect(() => {
    const existing = restoreSession();
    setUser(existing);
    setAuthReady(true);
    if (!existing) {
      setDataLoading(false);
    }
  }, []);

  const uid = user?.id;

  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);
    const snapshot = loadStoreSnapshot(uid, user?.companyName);
    applySnapshot(snapshot);
    setDataLoading(false);
  }, [authReady, uid, user?.companyName]);

  // Keep cart synced with live stock updates
  useEffect(() => {
    if (cart.length === 0) return;
    const prodMap = new Map(products.map((p) => [p.id, p]));
    setCart((prev) =>
      prev
        .map((item) => {
          const fresh = prodMap.get(item.product.id);
          if (!fresh || fresh.stock <= 0 || !fresh.active) return null;
          return {
            product: fresh,
            quantity: Math.min(item.quantity, fresh.stock),
          };
        })
        .filter((x): x is CartItem => x !== null)
    );
  }, [products]);

  const productsMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const customersMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.active && p.stock <= p.lowStockThreshold).length,
    [products]
  );

  function handleAuthenticated(nextUser: LocalSessionUser) {
    setUser(nextUser);
    setActiveView('pos');
    setCart([]);
    showToast(`Chào mừng ${nextUser.companyName}`);
  }

  function handleLogout() {
    clearSession();
    setUser(null);
    setStoreProfile(null);
    setProducts([]);
    setCustomers([]);
    setOrders([]);
    setMovements([]);
    setCart([]);
    setReceiptOrder(null);
    setSettingsOpen(false);
    setMobileMenuOpen(false);
  }

  function handleAddToCart(product: Product) {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx === -1) return [...prev, { product, quantity: 1 }];
      const next = [...prev];
      next[idx] = {
        product,
        quantity: Math.min(product.stock, next[idx].quantity + 1),
      };
      return next;
    });
  }

  function handleUpdateCartQty(productId: string, qty: number) {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.product.id === productId ? { ...i, quantity: Math.min(i.product.stock, qty) } : i
      )
    );
  }

  function handleRemoveFromCart(productId: string) {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  }

  async function handleCheckout(params: {
    customer: Customer | null;
    discountType: DiscountType;
    discountValue: number;
    paymentMethod: PaymentMethod;
    cashReceived: number;
    note: string;
  }) {
    if (!uid) return;
    try {
      const { order, snapshot } = await createOrder(uid, { cart, ...params });
      applySnapshot(snapshot);
      setCart([]);
      setReceiptOrder(order);
      showToast(`Đã tạo hóa đơn ${order.orderNumber}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể tạo hóa đơn', 'error');
    }
  }

  async function handleCreateProduct(input: ProductInput) {
    if (!uid) return;
    const snapshot = await createProduct(uid, input);
    applySnapshot(snapshot);
    showToast(`Đã thêm sản phẩm ${input.code}`);
  }

  async function handleUpdateProduct(existing: Product, input: ProductInput) {
    if (!uid) return;
    const snapshot = await updateProduct(uid, existing, input);
    applySnapshot(snapshot);
    showToast(`Đã cập nhật ${input.code}`);
  }

  async function handleDeleteProduct(productId: string) {
    if (!uid) return;
    const snapshot = await deleteProduct(uid, productId);
    applySnapshot(snapshot);
    showToast('Đã xóa sản phẩm');
  }

  async function handleAdjustStock(
    product: Product,
    params: { type: StockMovementType; quantityDelta: number; reason: string }
  ) {
    if (!uid) return;
    const snapshot = await adjustProductStock(uid, product, params);
    applySnapshot(snapshot);
    showToast(`Đã cập nhật tồn kho ${product.code}`);
  }

  async function handleCreateCustomer(input: CustomerInput): Promise<Customer> {
    if (!uid) throw new Error('Chưa đăng nhập');
    const { customer, snapshot } = await createCustomer(uid, input);
    applySnapshot(snapshot);
    showToast(`Đã thêm khách hàng ${customer.name}`);
    return customer;
  }

  async function handleUpdateCustomer(customerId: string, input: CustomerInput) {
    if (!uid) return;
    const snapshot = await updateCustomer(uid, customerId, input);
    applySnapshot(snapshot);
    showToast('Đã cập nhật khách hàng');
  }

  async function handleDeleteCustomer(customerId: string) {
    if (!uid) return;
    const snapshot = await deleteCustomer(uid, customerId);
    applySnapshot(snapshot);
    showToast('Đã xóa khách hàng');
  }

  async function handleCancelOrder(order: Order, reason: string) {
    if (!uid) return;
    const snapshot = await cancelOrder(uid, order, productsMap, customersMap, reason);
    applySnapshot(snapshot);
    showToast(`Đã hủy ${order.orderNumber} và hoàn kho`);
  }

  async function handleSaveSettings(data: { storeName: string; phone: string; address: string }) {
    if (!uid) return;
    const snapshot = await updateStoreProfile(uid, data);
    applySnapshot(snapshot);
    showToast('Đã lưu thông tin cửa hàng');
  }

  async function handleSeedSample() {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      const snapshot = await seedSampleData(uid);
      applySnapshot(snapshot);
      showToast('Đã khởi tạo 6 sản phẩm, 3 khách hàng và 6 hóa đơn mẫu');
    } catch (err) {
      showToast('Không thể khởi tạo dữ liệu mẫu', 'error');
      console.error(err);
    } finally {
      setSeeding(false);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] flex items-center justify-center text-sm text-[#52606D]">
        Đang tải...
      </div>
    );
  }

  if (!user) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  const showSeedCta = Boolean(storeProfile && !storeProfile.seeded && products.length === 0);

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E6EA] z-30">
        <div className="px-5 h-16 flex items-center border-b border-[#E2E6EA]">
          <span className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap truncate font-[var(--font-display)]">
            {storeProfile?.storeName || user.companyName || 'Trixie POS'}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-[#0F766E]'
                    : 'text-[#52606D] hover:bg-[#F3F4F6] hover:text-[#111827]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {id === 'inventory' && lowStockCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-[#B45309] font-semibold">
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E2E6EA] space-y-1">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#52606D] hover:bg-[#F3F4F6] hover:text-[#111827] rounded-lg transition-colors whitespace-nowrap"
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Thông tin cửa hàng</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#52606D] hover:bg-red-50 hover:text-[#B91C1C] rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Đăng xuất / Đổi tài khoản</span>
          </button>
          <div className="px-3 pt-2 text-[11px] text-[#6B7280] font-mono truncate">
            @{user.username}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-[#E2E6EA]">
            <div className="px-5 h-16 flex items-center justify-between border-b border-[#E2E6EA]">
              <span className="text-base font-bold text-[#111827] truncate">
                {storeProfile?.storeName || user.companyName || 'Trixie POS'}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#52606D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveView(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                    activeView === id
                      ? 'bg-teal-50 text-[#0F766E]'
                      : 'text-[#52606D] hover:bg-[#F3F4F6]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </span>
                  {id === 'inventory' && lowStockCount > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[#B45309] font-semibold">
                      {lowStockCount}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <div className="p-3 border-t border-[#E2E6EA] space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#52606D] hover:bg-[#F3F4F6] rounded-lg"
              >
                <Settings className="w-4 h-4" />
                Thông tin cửa hàng
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#52606D] hover:bg-red-50 hover:text-[#B91C1C] rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                Đăng xuất / Đổi tài khoản
              </button>
              <div className="px-3 pt-1 text-[11px] text-[#6B7280] font-mono truncate">
                @{user.username}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E2E6EA] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#52606D] hover:bg-[#F3F4F6] rounded-lg"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-[#111827] truncate">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs text-[#6B7280] font-mono tabular-nums whitespace-nowrap">
              {products.length} SP · {orders.filter((o) => o.status === 'completed').length} đơn
            </span>
            {activeView !== 'pos' && (
              <button
                type="button"
                onClick={() => setActiveView('pos')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Tạo đơn hàng
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {dataLoading ? (
            <div className="bg-white border border-[#E2E6EA] rounded-xl p-12 text-center text-sm text-[#6B7280]">
              Đang tải dữ liệu cửa hàng...
            </div>
          ) : (
            <>
              {activeView === 'pos' && (
                <PosView
                  products={products}
                  customers={customers}
                  cart={cart}
                  onAddToCart={handleAddToCart}
                  onUpdateCartQty={handleUpdateCartQty}
                  onRemoveFromCart={handleRemoveFromCart}
                  onClearCart={() => setCart([])}
                  onQuickCreateCustomer={handleCreateCustomer}
                  onCheckout={handleCheckout}
                  onSeedSample={handleSeedSample}
                  seeding={seeding}
                  showSeedCta={showSeedCta}
                />
              )}
              {activeView === 'products' && (
                <ProductsView
                  products={products}
                  onCreate={handleCreateProduct}
                  onUpdate={handleUpdateProduct}
                  onDelete={handleDeleteProduct}
                />
              )}
              {activeView === 'inventory' && (
                <InventoryView
                  products={products}
                  movements={movements}
                  onAdjustStock={handleAdjustStock}
                />
              )}
              {activeView === 'customers' && (
                <CustomersView
                  customers={customers}
                  onCreate={handleCreateCustomer}
                  onUpdate={handleUpdateCustomer}
                  onDelete={handleDeleteCustomer}
                />
              )}
              {activeView === 'analytics' && (
                <AnalyticsView
                  orders={orders}
                  onViewReceipt={(order) => setReceiptOrder(order)}
                  onCancelOrder={handleCancelOrder}
                />
              )}
              {activeView === 'ml' && (
                <MlAnalyticsView
                  products={products}
                  customers={customers}
                  orders={orders}
                  onQuickRestock={handleAdjustStock}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {receiptOrder && (
        <ReceiptModal
          order={receiptOrder}
          storeProfile={storeProfile}
          onClose={() => setReceiptOrder(null)}
        />
      )}

      {settingsOpen && (
        <StoreSettingsModal
          profile={storeProfile}
          onSave={handleSaveSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium rounded-lg border shadow-sm transition-opacity ${
            toast.tone === 'error'
              ? 'bg-red-50 text-[#B91C1C] border-red-200'
              : 'bg-[#111827] text-white border-[#111827]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
