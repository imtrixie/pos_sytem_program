import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatVND, sanitizeCode, stockStatusMeta } from '../lib/format';
import { ProductInput } from '../services/storeService';
import { LIMITS, Product, PRODUCT_CATEGORIES, STUDIO_IMAGE_PRESETS } from '../types';
import { ProductImage } from './ProductImage';

interface ProductsViewProps {
  products: Product[];
  onCreate: (input: ProductInput) => Promise<void>;
  onUpdate: (existing: Product, input: ProductInput) => Promise<void>;
  onDelete: (productId: string) => Promise<void>;
}

const EMPTY_FORM: ProductInput = {
  code: '',
  name: '',
  category: PRODUCT_CATEGORIES[0],
  size: 'M / L',
  color: '',
  costPrice: 0,
  salePrice: 0,
  stock: 0,
  lowStockThreshold: 5,
  imageUrl: STUDIO_IMAGE_PRESETS[0].url,
  active: true,
};

export function ProductsView({ products, onCreate, onUpdate, onDelete }: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Tất cả');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['Tất cả', ...unique];
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'Tất cả' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, search]);

  function openCreate() {
    setEditing(null);
    const nextCode = `SP-${String(products.length + 1).padStart(3, '0')}`;
    setForm({ ...EMPTY_FORM, code: nextCode });
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setForm({
      code: product.code,
      name: product.name,
      category: product.category,
      size: product.size,
      color: product.color,
      costPrice: product.costPrice,
      salePrice: product.salePrice,
      stock: product.stock,
      lowStockThreshold: product.lowStockThreshold,
      imageUrl: product.imageUrl,
      active: product.active,
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const code = sanitizeCode(form.code);
    if (!code) {
      setFormError('Mã sản phẩm chỉ gồm chữ cái in hoa, số, gạch ngang (-) hoặc gạch dưới (_).');
      return;
    }
    if (!form.name.trim()) {
      setFormError('Vui lòng nhập tên sản phẩm.');
      return;
    }
    const duplicate = products.find((p) => p.code === code && p.id !== editing?.id);
    if (duplicate) {
      setFormError(`Mã sản phẩm "${code}" đã tồn tại.`);
      return;
    }
    if (form.salePrice <= 0) {
      setFormError('Giá bán phải lớn hơn 0.');
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form, code };
      if (editing) {
        await onUpdate(editing, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    await onDelete(confirmDelete.id);
    setConfirmDelete(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên sản phẩm, mã SKU..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E6EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Lọc danh mục"
            className="px-3 py-2 text-sm bg-white border border-[#E2E6EA] rounded-lg focus:outline-none focus:border-[#0F766E]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Thêm sản phẩm
        </button>
      </div>

      <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-[#111827]">Chưa có sản phẩm phù hợp</p>
            <p className="text-xs text-[#6B7280]">
              Thêm sản phẩm mới để bắt đầu quản lý giá bán và tồn kho.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-xs text-[#52606D]">
                  <th className="py-3 px-4 text-left font-medium">Sản phẩm</th>
                  <th className="py-3 px-4 text-left font-medium">Danh mục</th>
                  <th className="py-3 px-4 text-right font-medium">Giá vốn</th>
                  <th className="py-3 px-4 text-right font-medium">Giá bán</th>
                  <th className="py-3 px-4 text-right font-medium">Tồn kho</th>
                  <th className="py-3 px-4 text-left font-medium">Trạng thái</th>
                  <th className="py-3 px-4 text-right font-medium w-24">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filtered.map((product) => {
                  const meta = stockStatusMeta(product.stock, product.lowStockThreshold);
                  return (
                    <tr key={product.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E2E6EA] shrink-0 bg-[#ECEFF2]">
                            <ProductImage
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-[#111827] truncate">
                              {product.name}
                            </div>
                            <div className="text-xs text-[#6B7280] font-mono tabular-nums truncate">
                              {product.code}
                              {product.color ? ` · ${product.color}` : ''}
                              {product.size ? ` · ${product.size}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#52606D] whitespace-nowrap">
                        {product.category}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#52606D] whitespace-nowrap">
                        {formatVND(product.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-[#111827] whitespace-nowrap">
                        {formatVND(product.salePrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-[#111827] whitespace-nowrap">
                        {product.stock}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <span
                          className={`font-medium ${
                            !product.active
                              ? 'text-[#6B7280]'
                              : meta.tone === 'danger'
                              ? 'text-[#B91C1C]'
                              : meta.tone === 'warn'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {!product.active ? 'Ngừng bán' : meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(product)}
                            className="p-1.5 text-[#52606D] hover:text-[#0F766E] hover:bg-teal-50 rounded-md transition-colors"
                            aria-label="Sửa sản phẩm"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(product)}
                            className="p-1.5 text-[#52606D] hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors"
                            aria-label="Xóa sản phẩm"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E6EA] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#111827]">
                {editing ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#52606D] hover:text-[#111827] rounded-lg hover:bg-[#F3F4F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Mã SKU *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.CODE_MAX}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                    placeholder="AO-001"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Tên sản phẩm *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.PRODUCT_NAME_MAX}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                    placeholder="Áo thun Cotton Heavyweight"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Danh mục</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Kích cỡ</label>
                  <input
                    type="text"
                    maxLength={LIMITS.SIZE_MAX}
                    value={form.size}
                    onChange={(e) => setForm({ ...form, size: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                    placeholder="S / M / L"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Màu sắc</label>
                  <input
                    type="text"
                    maxLength={LIMITS.COLOR_MAX}
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                    placeholder="Trắng"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Giá vốn (₫)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Giá bán (₫) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.salePrice}
                    onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Số lượng tồn kho
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Cảnh báo sắp hết (&le;)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.lowStockThreshold}
                    onChange={(e) =>
                      setForm({ ...form, lowStockThreshold: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#374151]">
                  Ảnh sản phẩm (chọn mẫu hoặc dán URL)
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {STUDIO_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: preset.url })}
                      title={preset.label}
                      className={`aspect-[4/3] rounded-md overflow-hidden border-2 transition-colors ${
                        form.imageUrl === preset.url ? 'border-[#0F766E]' : 'border-transparent'
                      }`}
                    >
                      <ProductImage src={preset.url} alt={preset.label} className="w-full h-full" />
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={LIMITS.IMAGE_URL_MAX}
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://... hoặc để trống"
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="rounded border-[#D1D5DB] text-[#0F766E] focus:ring-[#0F766E]"
                />
                Hiển thị trên màn hình bán hàng (đang kinh doanh)
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2E6EA] bg-[#F9FAFB] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#52606D] hover:bg-[#ECEFF2] rounded-lg"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-sm p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#111827]">Xóa sản phẩm?</h3>
              <p className="text-xs text-[#52606D] mt-1.5 leading-relaxed">
                Bạn có chắc muốn xóa <strong className="text-[#111827]">{confirmDelete.name}</strong> ({confirmDelete.code})? Các hóa đơn cũ vẫn giữ nguyên lịch sử.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#52606D] hover:bg-[#ECEFF2] rounded-lg"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#B91C1C] hover:bg-red-800 rounded-lg"
              >
                Xóa sản phẩm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
