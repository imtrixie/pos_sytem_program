import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { formatVND, stockStatusMeta } from '../lib/format';
import {
  CartItem,
  Customer,
  DiscountType,
  LIMITS,
  PaymentMethod,
  Product,
} from '../types';
import { ProductImage } from './ProductImage';

interface PosViewProps {
  products: Product[];
  customers: Customer[];
  cart: CartItem[];
  onAddToCart: (product: Product) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  onQuickCreateCustomer: (input: {
    code: string;
    name: string;
    phone: string;
    email: string;
    note: string;
  }) => Promise<Customer>;
  onCheckout: (params: {
    customer: Customer | null;
    discountType: DiscountType;
    discountValue: number;
    paymentMethod: PaymentMethod;
    cashReceived: number;
    note: string;
  }) => Promise<void>;
  onSeedSample?: () => void;
  seeding?: boolean;
  showSeedCta: boolean;
}

export function PosView({
  products,
  customers,
  cart,
  onAddToCart,
  onUpdateCartQty,
  onRemoveFromCart,
  onClearCart,
  onQuickCreateCustomer,
  onCheckout,
  onSeedSample,
  seeding,
  showSeedCta,
}: PosViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Tất cả');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('amount');
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashInput, setCashInput] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Quick customer modal
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(activeProducts.map((p) => p.category)));
    return ['Tất cả', ...unique];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (categoryFilter !== 'Tất cả' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, categoryFilter, search]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) map.set(item.product.id, item.quantity);
    return map;
  }, [cart]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.salePrice * item.quantity, 0),
    [cart]
  );

  const totalItemCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const discountValue = Number(discountInput) || 0;
  const discountAmount =
    discountType === 'percent'
      ? Math.round((subtotal * Math.min(100, Math.max(0, discountValue))) / 100)
      : Math.min(subtotal, Math.max(0, Math.round(discountValue)));
  const totalAmount = Math.max(0, subtotal - discountAmount);

  const parsedCash = Number(cashInput) || 0;
  const effectiveCash = paymentMethod === 'cash' ? (cashInput ? parsedCash : totalAmount) : totalAmount;
  const changeAmount = paymentMethod === 'cash' ? Math.max(0, effectiveCash - totalAmount) : 0;
  const cashInsufficient = paymentMethod === 'cash' && cashInput !== '' && parsedCash < totalAmount;

  async function handleCheckoutSubmit() {
    if (cart.length === 0 || cashInsufficient || submitting) return;
    setSubmitting(true);
    try {
      await onCheckout({
        customer: selectedCustomer,
        discountType,
        discountValue,
        paymentMethod,
        cashReceived: effectiveCash,
        note,
      });
      setDiscountInput('');
      setCashInput('');
      setNote('');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickCustomerSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newCustName.trim()) return;
    setCreatingCustomer(true);
    try {
      const nextIndex = String(customers.length + 1).padStart(3, '0');
      const created = await onQuickCreateCustomer({
        code: `KH-${nextIndex}`,
        name: newCustName,
        phone: newCustPhone,
        email: '',
        note: '',
      });
      setSelectedCustomerId(created.id);
      setNewCustName('');
      setNewCustPhone('');
      setShowNewCustomer(false);
    } finally {
      setCreatingCustomer(false);
    }
  }

  const quickCashOptions = useMemo(() => {
    if (totalAmount <= 0) return [];
    const candidates = new Set<number>([
      totalAmount,
      Math.ceil(totalAmount / 50000) * 50000,
      Math.ceil(totalAmount / 100000) * 100000,
      Math.ceil(totalAmount / 500000) * 500000,
    ]);
    return Array.from(candidates)
      .filter((v) => v >= totalAmount)
      .sort((a, b) => a - b)
      .slice(0, 4);
  }, [totalAmount]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Catalog & Search */}
      <div className="xl:col-span-8 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên, mã SKU, màu sắc..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E6EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>
          {showSeedCta && onSeedSample && (
            <button
              type="button"
              onClick={onSeedSample}
              disabled={seeding}
              className="px-3.5 py-2 text-xs font-medium text-[#0F766E] bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {seeding ? 'Đang khởi tạo...' : 'Tải dữ liệu mẫu (6 sản phẩm)'}
            </button>
          )}
        </div>

        {/* Interactive category filter buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#111827] text-white'
                    : 'bg-white text-[#52606D] border border-[#E2E6EA] hover:bg-[#F3F4F6] hover:text-[#111827]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E2E6EA] rounded-xl p-12 text-center space-y-3">
            <ShoppingBag className="w-8 h-8 text-[#9CA3AF] mx-auto stroke-[1.5]" />
            <div className="text-sm font-medium text-[#111827]">
              {activeProducts.length === 0
                ? 'Cửa hàng chưa có sản phẩm nào'
                : 'Không tìm thấy sản phẩm phù hợp'}
            </div>
            <p className="text-xs text-[#6B7280] max-w-sm mx-auto">
              {activeProducts.length === 0
                ? 'Thêm sản phẩm ở mục Sản phẩm hoặc bấm tải dữ liệu mẫu để bắt đầu bán hàng ngay.'
                : 'Hãy thử từ khóa tìm kiếm khác hoặc chuyển danh mục sang Tất cả.'}
            </p>
            {activeProducts.length === 0 && showSeedCta && onSeedSample && (
              <button
                type="button"
                onClick={onSeedSample}
                disabled={seeding}
                className="mt-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors disabled:opacity-60"
              >
                {seeding ? 'Đang khởi tạo...' : 'Khởi tạo dữ liệu mẫu'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {filteredProducts.map((product) => {
              const inCartQty = cartQtyMap.get(product.id) || 0;
              const stockMeta = stockStatusMeta(product.stock, product.lowStockThreshold);
              const outOfStock = product.stock <= 0;
              const atLimit = inCartQty >= product.stock;

              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock || atLimit}
                  onClick={() => onAddToCart(product)}
                  className={`group text-left bg-white border rounded-xl overflow-hidden transition-colors flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                    inCartQty > 0
                      ? 'border-[#0F766E]'
                      : 'border-[#E2E6EA] hover:border-[#9CA3AF]'
                  } ${outOfStock ? 'opacity-55 cursor-not-allowed' : ''}`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#ECEFF2] relative">
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-full h-full group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-[#6B7280] font-mono tabular-nums truncate">
                        {product.code}
                        {product.size ? ` · ${product.size}` : ''}
                      </div>
                      <div className="text-sm font-medium text-[#111827] leading-snug line-clamp-2 mt-0.5">
                        {product.name}
                      </div>
                    </div>
                    <div className="flex items-end justify-between gap-2 pt-1">
                      <span className="text-sm font-semibold text-[#0F766E] font-mono tabular-nums">
                        {formatVND(product.salePrice)}
                      </span>
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap ${
                          stockMeta.tone === 'danger'
                            ? 'text-[#B91C1C]'
                            : stockMeta.tone === 'warn'
                            ? 'text-[#B45309]'
                            : 'text-[#52606D]'
                        }`}
                      >
                        {outOfStock
                          ? 'Hết hàng'
                          : inCartQty > 0
                          ? `Chọn ${inCartQty}/${product.stock}`
                          : `Tồn ${product.stock}`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Checkout Cart */}
      <div className="xl:col-span-4 xl:sticky xl:top-20 bg-white border border-[#E2E6EA] rounded-xl flex flex-col overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E2E6EA] flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-[#111827]">Hóa đơn hiện tại</h2>
            <span className="text-xs text-[#6B7280] font-mono tabular-nums">
              {totalItemCount} món
            </span>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="text-xs text-[#6B7280] hover:text-[#B91C1C] transition-colors whitespace-nowrap"
            >
              Xóa giỏ
            </button>
          )}
        </div>

        {/* Customer picker */}
        <div className="px-4 py-3 border-b border-[#E2E6EA] flex items-center gap-2">
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            aria-label="Chọn khách hàng"
            className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#F9FAFB] border border-[#E2E6EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
          >
            <option value="">Khách lẻ tại quầy</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `· ${c.phone}` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowNewCustomer(true)}
            title="Thêm nhanh khách hàng"
            className="p-2 text-[#52606D] hover:text-[#0F766E] hover:bg-teal-50 border border-[#E2E6EA] rounded-lg transition-colors shrink-0"
          >
            <UserPlus className="w-4 h-4" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="max-h-[290px] overflow-y-auto divide-y divide-[#F1F5F9]">
          {cart.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#6B7280]">
              Chọn sản phẩm bên trái để thêm vào hóa đơn.
            </div>
          ) : (
            cart.map(({ product, quantity }) => (
              <div key={product.id} className="px-4 py-3 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-[#111827] truncate">{product.name}</div>
                  <div className="text-[11px] text-[#6B7280] font-mono tabular-nums mt-0.5">
                    {product.code} · {formatVND(product.salePrice)}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="inline-flex items-center border border-[#E2E6EA] rounded-md overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(product.id, quantity - 1)}
                        className="p-1 text-[#52606D] hover:bg-[#F3F4F6]"
                        aria-label="Giảm số lượng"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums text-[#111827]">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        disabled={quantity >= product.stock}
                        onClick={() => onUpdateCartQty(product.id, quantity + 1)}
                        className="p-1 text-[#52606D] hover:bg-[#F3F4F6] disabled:opacity-40"
                        aria-label="Tăng số lượng"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveFromCart(product.id)}
                      className="p-1 text-[#9CA3AF] hover:text-[#B91C1C]"
                      aria-label="Xóa món"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-xs font-semibold font-mono tabular-nums text-[#111827] whitespace-nowrap">
                  {formatVND(product.salePrice * quantity)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Summary & Payment */}
        <div className="p-4 border-t border-[#E2E6EA] bg-[#F9FAFB] space-y-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#52606D]">Giảm giá</span>
            <div className="flex items-center gap-1.5">
              <div className="inline-flex border border-[#E2E6EA] rounded-md overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => setDiscountType('amount')}
                  className={`px-2 py-1 text-[11px] font-medium ${
                    discountType === 'amount'
                      ? 'bg-[#111827] text-white'
                      : 'text-[#52606D] hover:bg-[#F3F4F6]'
                  }`}
                >
                  ₫
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('percent')}
                  className={`px-2 py-1 text-[11px] font-medium ${
                    discountType === 'percent'
                      ? 'bg-[#111827] text-white'
                      : 'text-[#52606D] hover:bg-[#F3F4F6]'
                  }`}
                >
                  %
                </button>
              </div>
              <input
                type="number"
                min={0}
                max={discountType === 'percent' ? 100 : subtotal || undefined}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder="0"
                className="w-24 px-2 py-1 text-xs text-right font-mono tabular-nums bg-white border border-[#E2E6EA] rounded-md focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[#52606D]">
              <span>Tạm tính</span>
              <span className="font-mono tabular-nums">{formatVND(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#B45309]">
                <span>Chiết khấu</span>
                <span className="font-mono tabular-nums">-{formatVND(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-[#111827] pt-2 border-t border-[#E2E6EA]">
              <span>Khách cần trả</span>
              <span className="font-mono tabular-nums text-[#0F766E]">
                {formatVND(totalAmount)}
              </span>
            </div>
          </div>

          {/* Payment method */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'cash', label: 'Tiền mặt', icon: Banknote },
                { id: 'transfer', label: 'Chuyển khoản', icon: QrCode },
                { id: 'card', label: 'Thẻ', icon: CreditCard },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPaymentMethod(id)}
                className={`flex items-center justify-center gap-1.5 py-2 px-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  paymentMethod === id
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#52606D] border-[#E2E6EA] hover:bg-[#F3F4F6]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {paymentMethod === 'cash' && totalAmount > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#52606D]">Khách đưa</span>
                <input
                  type="number"
                  min={0}
                  value={cashInput}
                  onChange={(e) => setCashInput(e.target.value)}
                  placeholder={String(totalAmount)}
                  className={`w-32 px-2.5 py-1.5 text-xs text-right font-mono tabular-nums bg-white border rounded-md focus:outline-none ${
                    cashInsufficient
                      ? 'border-[#B91C1C] focus:border-[#B91C1C]'
                      : 'border-[#E2E6EA] focus:border-[#0F766E]'
                  }`}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickCashOptions.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCashInput(String(amt))}
                    className="px-2 py-1 text-[11px] font-mono tabular-nums bg-white border border-[#E2E6EA] rounded hover:border-[#0F766E] text-[#374151]"
                  >
                    {formatVND(amt)}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#52606D]">Tiền thừa trả khách</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    cashInsufficient ? 'text-[#B91C1C]' : 'text-[#15803D]'
                  }`}
                >
                  {cashInsufficient ? 'Chưa đủ tiền' : formatVND(changeAmount)}
                </span>
              </div>
            </div>
          )}

          <input
            type="text"
            maxLength={LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú đơn hàng (tùy chọn)"
            className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E6EA] rounded-lg focus:outline-none focus:border-[#0F766E]"
          />

          <button
            type="button"
            disabled={cart.length === 0 || cashInsufficient || submitting}
            onClick={handleCheckoutSubmit}
            className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:bg-[#CBD5E1] disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Đang tạo hóa đơn...' : `Thanh toán ${formatVND(totalAmount)}`}
          </button>
        </div>
      </div>

      {/* Quick Create Customer Modal */}
      {showNewCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleQuickCustomerSubmit}
            className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-sm overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#E2E6EA] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111827]">Thêm nhanh khách hàng</h3>
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="p-1 text-[#52606D] hover:text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Tên khách hàng *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.CUSTOMER_NAME_MAX}
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  placeholder="Nguyễn Văn A"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Số điện thoại
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.PHONE_MAX}
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  placeholder="0901234567"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-[#E2E6EA] bg-[#F9FAFB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#52606D] hover:bg-[#ECEFF2] rounded-lg"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creatingCustomer}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg disabled:opacity-60"
              >
                {creatingCustomer ? 'Đang lưu...' : 'Thêm & chọn'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
