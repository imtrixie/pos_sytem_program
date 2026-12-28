import { Printer, X } from 'lucide-react';
import { formatFullDate, formatTimestamp, formatVND, paymentMethodLabel } from '../lib/format';
import { Order, StoreProfile } from '../types';

interface ReceiptModalProps {
  order: Order;
  storeProfile: StoreProfile | null;
  onClose: () => void;
}

export function ReceiptModal({ order, storeProfile, onClose }: ReceiptModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E6EA] flex items-center justify-between print:hidden">
          <h3 className="text-base font-semibold text-[#111827]">Hóa đơn bán hàng</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#52606D] hover:text-[#111827] rounded-lg hover:bg-[#F3F4F6] transition-colors"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          <div id="printable-receipt" className="text-[#111827] space-y-4">
            <div className="text-center border-b border-dashed border-[#CBD5E1] pb-4">
              <div className="text-lg font-bold tracking-tight">
                {storeProfile?.storeName || 'Trixie POS'}
              </div>
              {storeProfile?.address && (
                <p className="text-xs text-[#52606D] mt-1">{storeProfile.address}</p>
              )}
              {storeProfile?.phone && (
                <p className="text-xs text-[#52606D] font-mono tabular-nums">
                  ĐT: {storeProfile.phone}
                </p>
              )}
              <div className="mt-3 text-xs font-mono text-[#52606D] tabular-nums">
                {order.orderNumber} · {formatFullDate(order.orderDate)}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">
                {formatTimestamp(order.createdAt)}
              </div>
            </div>

            <div className="text-xs space-y-1 border-b border-dashed border-[#CBD5E1] pb-3">
              <div className="flex justify-between gap-4">
                <span className="text-[#6B7280]">Khách hàng:</span>
                <span className="font-medium text-right">{order.customerName}</span>
              </div>
              {order.customerPhone && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#6B7280]">Số điện thoại:</span>
                  <span className="font-mono tabular-nums">{order.customerPhone}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#6B7280]">Trạng thái:</span>
                <span
                  className={`font-medium ${
                    order.status === 'cancelled' ? 'text-[#B91C1C]' : 'text-[#15803D]'
                  }`}
                >
                  {order.status === 'cancelled' ? 'Đã hủy' : 'Hoàn tất'}
                </span>
              </div>
            </div>

            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E6EA] text-[#6B7280]">
                  <th className="py-1.5 text-left font-medium">Sản phẩm</th>
                  <th className="py-1.5 text-center font-medium w-10">SL</th>
                  <th className="py-1.5 text-right font-medium w-24">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {order.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="py-2 pr-2">
                      <div className="font-medium text-[#111827]">{item.name}</div>
                      <div className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                        {item.code} · {formatVND(item.salePrice)}
                      </div>
                    </td>
                    <td className="py-2 text-center font-mono tabular-nums">{item.quantity}</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatVND(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-dashed border-[#CBD5E1] pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#52606D]">Tạm tính ({order.itemCount} sản phẩm)</span>
                <span className="font-mono tabular-nums">{formatVND(order.subtotal)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-[#B45309]">
                  <span>
                    Giảm giá{' '}
                    {order.discountType === 'percent' ? `(${order.discountValue}%)` : ''}
                  </span>
                  <span className="font-mono tabular-nums">-{formatVND(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-[#E2E6EA]">
                <span>Tổng cộng</span>
                <span className="font-mono tabular-nums">{formatVND(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[#52606D] pt-1">
                <span>Thanh toán ({paymentMethodLabel(order.paymentMethod)})</span>
                <span className="font-mono tabular-nums">{formatVND(order.cashReceived)}</span>
              </div>
              {order.paymentMethod === 'cash' && order.changeAmount > 0 && (
                <div className="flex justify-between text-[#52606D]">
                  <span>Tiền thừa</span>
                  <span className="font-mono tabular-nums">{formatVND(order.changeAmount)}</span>
                </div>
              )}
            </div>

            {order.note && (
              <div className="text-[11px] text-[#52606D] border-t border-dashed border-[#CBD5E1] pt-2.5">
                Ghi chú: {order.note}
              </div>
            )}

            <p className="text-center text-[11px] text-[#6B7280] pt-2">
              Cảm ơn quý khách đã mua sắm. Hẹn gặp lại!
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E6EA] flex items-center justify-end gap-2.5 bg-[#F9FAFB] print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#52606D] hover:text-[#111827] hover:bg-[#ECEFF2] rounded-lg transition-colors whitespace-nowrap"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            In hóa đơn
          </button>
        </div>
      </div>
    </div>
  );
}
