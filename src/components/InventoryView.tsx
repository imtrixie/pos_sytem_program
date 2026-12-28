import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, SlidersHorizontal, X } from 'lucide-react';
import {
  formatTimestamp,
  formatVND,
  movementTypeLabel,
  stockStatusMeta,
} from '../lib/format';
import { LIMITS, Product, StockMovement, StockMovementType } from '../types';

interface InventoryViewProps {
  products: Product[];
  movements: StockMovement[];
  onAdjustStock: (
    product: Product,
    params: { type: StockMovementType; quantityDelta: number; reason: string }
  ) => Promise<void>;
}

export function InventoryView({ products, movements, onAdjustStock }: InventoryViewProps) {
  const [filter, setFilter] = useState<'all' | 'ok' | 'warn' | 'danger'>('all');
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [moveType, setMoveType] = useState<StockMovementType>('restock');
  const [qtyInput, setQtyInput] = useState('10');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => {
    let totalUnits = 0;
    let inventoryCostValue = 0;
    let lowCount = 0;
    let outCount = 0;

    for (const p of products) {
      totalUnits += p.stock;
      inventoryCostValue += p.stock * p.costPrice;
      if (p.stock <= 0) outCount += 1;
      else if (p.stock <= p.lowStockThreshold) lowCount += 1;
    }

    return {
      skuCount: products.length,
      totalUnits,
      inventoryCostValue,
      alertCount: lowCount + outCount,
      outCount,
      lowCount,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (filter === 'all') return true;
      return stockStatusMeta(p.stock, p.lowStockThreshold).tone === filter;
    });
  }, [products, filter]);

  function openAdjust(product: Product, presetType: StockMovementType = 'restock') {
    setAdjusting(product);
    setMoveType(presetType);
    setQtyInput(presetType === 'restock' ? '10' : String(product.stock));
    setReason('');
  }

  async function handleSubmitAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjusting) return;
    const rawQty = Number(qtyInput);
    if (!Number.isFinite(rawQty)) return;

    let quantityDelta = 0;
    if (moveType === 'restock' || moveType === 'return') {
      quantityDelta = Math.max(1, Math.floor(Math.abs(rawQty)));
    } else if (moveType === 'adjust') {
      // Interpreted as new actual stock count
      quantityDelta = Math.max(0, Math.floor(rawQty)) - adjusting.stock;
    }

    if (quantityDelta === 0) {
      setAdjusting(null);
      return;
    }

    setSaving(true);
    try {
      await onAdjustStock(adjusting, {
        type: moveType,
        quantityDelta,
        reason:
          reason.trim() ||
          (moveType === 'restock'
            ? 'Nhập thêm hàng vào kho'
            : moveType === 'return'
            ? 'Nhận hàng hoàn trả'
            : 'Điều chỉnh số lượng sau kiểm kê'),
      });
      setAdjusting(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Tổng mã sản phẩm</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#111827] mt-1">
            {summary.skuCount}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1">SKU đang quản lý</div>
        </div>
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Tổng số lượng tồn</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#111827] mt-1">
            {summary.totalUnits.toLocaleString('vi-VN')}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1">Sản phẩm sẵn sàng bán</div>
        </div>
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Giá trị vốn tồn kho</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F766E] mt-1">
            {formatVND(summary.inventoryCostValue)}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1">Tính theo giá vốn</div>
        </div>
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Cần nhập thêm</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              summary.alertCount > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
            }`}
          >
            {summary.alertCount}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1">
            {summary.lowCount} sắp hết · {summary.outCount} hết hàng
          </div>
        </div>
      </div>

      {/* Stock table */}
      <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E2E6EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#111827]">Tồn kho hiện tại</h2>
          <div className="inline-flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'ok', label: 'Còn hàng' },
                { id: 'warn', label: 'Sắp hết' },
                { id: 'danger', label: 'Hết hàng' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#52606D] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6B7280]">
            Không có sản phẩm nào trong nhóm lọc này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-xs text-[#52606D]">
                  <th className="py-2.5 px-4 text-left font-medium">Mã SKU</th>
                  <th className="py-2.5 px-4 text-left font-medium">Sản phẩm</th>
                  <th className="py-2.5 px-4 text-right font-medium">Tồn kho</th>
                  <th className="py-2.5 px-4 text-right font-medium">Ngưỡng cảnh báo</th>
                  <th className="py-2.5 px-4 text-right font-medium">Giá trị vốn</th>
                  <th className="py-2.5 px-4 text-left font-medium">Trạng thái</th>
                  <th className="py-2.5 px-4 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredProducts.map((p) => {
                  const meta = stockStatusMeta(p.stock, p.lowStockThreshold);
                  return (
                    <tr key={p.id} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 px-4 font-mono text-xs text-[#52606D] whitespace-nowrap">
                        {p.code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-medium text-[#111827]">{p.name}</div>
                        <div className="text-[11px] text-[#6B7280]">
                          {p.category}
                          {p.color ? ` · ${p.color}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-[#111827]">
                        {p.stock}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#6B7280]">
                        {p.lowStockThreshold}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#52606D] whitespace-nowrap">
                        {formatVND(p.stock * p.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            meta.tone === 'danger'
                              ? 'text-[#B91C1C]'
                              : meta.tone === 'warn'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openAdjust(p, 'restock')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-teal-50 border border-teal-200 rounded-md transition-colors"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Nhập / Kiểm kê
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stock Movement Log */}
      <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E2E6EA]">
          <h2 className="text-sm font-semibold text-[#111827]">Nhật ký xuất nhập tồn</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Tất cả thay đổi số lượng tồn được ghi lại tự động và không thể chỉnh sửa.
          </p>
        </div>

        {movements.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6B7280]">
            Chưa có biến động kho nào được ghi nhận.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-[#52606D]">
                  <th className="py-2.5 px-4 text-left font-medium">Thời gian</th>
                  <th className="py-2.5 px-4 text-left font-medium">Sản phẩm</th>
                  <th className="py-2.5 px-4 text-left font-medium">Loại</th>
                  <th className="py-2.5 px-4 text-right font-medium">Biến động</th>
                  <th className="py-2.5 px-4 text-right font-medium">Trước → Sau</th>
                  <th className="py-2.5 px-4 text-left font-medium">Lý do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {movements.slice(0, 40).map((m) => {
                  const positive = m.quantityDelta >= 0;
                  return (
                    <tr key={m.id} className="hover:bg-[#F9FAFB]">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
                        {formatTimestamp(m.createdAt)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-medium text-[#111827]">{m.productName}</span>
                        <span className="ml-1.5 font-mono text-[#6B7280]">{m.productCode}</span>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[#52606D]">
                        {movementTypeLabel(m.type)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-0.5 font-semibold ${
                            positive ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {positive ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                          {positive ? `+${m.quantityDelta}` : m.quantityDelta}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#52606D] whitespace-nowrap">
                        {m.stockBefore} → {m.stockAfter}
                      </td>
                      <td className="py-2.5 px-4 text-[#52606D] max-w-xs truncate">{m.reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Adjust modal */}
      {adjusting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmitAdjust}
            className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E6EA] flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[#111827]">Nhập / Kiểm kê kho</h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {adjusting.code} · {adjusting.name} (Hiện có: {adjusting.stock})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="p-1.5 text-[#52606D] hover:bg-[#F3F4F6] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'restock', label: 'Nhập thêm' },
                    { id: 'adjust', label: 'Chốt kiểm kê' },
                    { id: 'return', label: 'Khách trả' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setMoveType(opt.id);
                      setQtyInput(opt.id === 'adjust' ? String(adjusting.stock) : '10');
                    }}
                    className={`py-2 text-xs font-medium rounded-lg border transition-colors ${
                      moveType === opt.id
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#52606D] border-[#E2E6EA] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  {moveType === 'adjust'
                    ? 'Số lượng thực tế sau kiểm kê'
                    : 'Số lượng cần cộng thêm vào kho'}
                </label>
                <input
                  type="number"
                  min={moveType === 'adjust' ? 0 : 1}
                  required
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
                {moveType === 'adjust' && (
                  <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
                    Chênh lệch:{' '}
                    {(() => {
                      const d = Math.max(0, Math.floor(Number(qtyInput) || 0)) - adjusting.stock;
                      return d > 0 ? `+${d}` : String(d);
                    })()}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Lý do / ghi chú
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.REASON_MAX}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ví dụ: Nhập lô mới từ nhà cung cấp"
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2E6EA] bg-[#F9FAFB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="px-4 py-2 text-sm font-medium text-[#52606D] hover:bg-[#ECEFF2] rounded-lg"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg disabled:opacity-60"
              >
                {saving ? 'Đang cập nhật...' : 'Xác nhận'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
