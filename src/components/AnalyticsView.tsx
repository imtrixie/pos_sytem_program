import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Eye, RotateCcw } from 'lucide-react';
import {
  daysAgoDateKey,
  downloadCSV,
  formatCompactVND,
  formatFullDate,
  formatShortDate,
  formatVND,
  paymentMethodLabel,
} from '../lib/format';
import { Order } from '../types';

interface AnalyticsViewProps {
  orders: Order[];
  onViewReceipt: (order: Order) => void;
  onCancelOrder: (order: Order, reason: string) => Promise<void>;
}

type RangeFilter = '7d' | '30d' | 'all';

export function AnalyticsView({ orders, onViewReceipt, onCancelOrder }: AnalyticsViewProps) {
  const [range, setRange] = useState<RangeFilter>('7d');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'cancelled'>('all');
  const [cancelling, setCancelling] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const rangeOrders = useMemo(() => {
    if (range === 'all') return orders;
    const cutoff = daysAgoDateKey(range === '7d' ? 6 : 29);
    return orders.filter((o) => o.orderDate >= cutoff);
  }, [orders, range]);

  const completedOrders = useMemo(
    () => rangeOrders.filter((o) => o.status === 'completed'),
    [rangeOrders]
  );

  const kpis = useMemo(() => {
    let revenue = 0;
    let profit = 0;
    let unitsSold = 0;
    for (const o of completedOrders) {
      revenue += o.totalAmount;
      profit += o.profit;
      unitsSold += o.itemCount;
    }
    const orderCount = completedOrders.length;
    const aov = orderCount > 0 ? Math.round(revenue / orderCount) : 0;
    const margin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
    return { revenue, profit, unitsSold, orderCount, aov, margin };
  }, [completedOrders]);

  const chartData = useMemo(() => {
    const days = range === '30d' ? 30 : 7;
    const byDate = new Map<string, { revenue: number; profit: number; orders: number }>();

    if (range !== 'all') {
      for (let i = days - 1; i >= 0; i--) {
        byDate.set(daysAgoDateKey(i), { revenue: 0, profit: 0, orders: 0 });
      }
    }

    for (const o of completedOrders) {
      const current = byDate.get(o.orderDate) || { revenue: 0, profit: 0, orders: 0 };
      current.revenue += o.totalAmount;
      current.profit += o.profit;
      current.orders += 1;
      byDate.set(o.orderDate, current);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, vals]) => ({
        dateKey,
        label: formatShortDate(dateKey),
        revenue: vals.revenue,
        profit: vals.profit,
        orders: vals.orders,
      }));
  }, [completedOrders, range]);

  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { code: string; name: string; quantity: number; revenue: number }
    >();
    for (const o of completedOrders) {
      for (const item of o.items) {
        const prev = map.get(item.productId) || {
          code: item.code,
          name: item.name,
          quantity: 0,
          revenue: 0,
        };
        prev.quantity += item.quantity;
        prev.revenue += item.lineTotal;
        map.set(item.productId, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [completedOrders]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const o of completedOrders) {
      for (const item of o.items) {
        const cat = item.category || 'Khác';
        map.set(cat, (map.get(cat) || 0) + item.lineTotal);
        total += item.lineTotal;
      }
    }
    return Array.from(map.entries())
      .map(([category, revenue]) => ({
        category,
        revenue,
        share: total > 0 ? Math.round((revenue / total) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [completedOrders]);

  const visibleOrders = useMemo(() => {
    return rangeOrders.filter((o) => {
      if (statusFilter === 'all') return true;
      return o.status === statusFilter;
    });
  }, [rangeOrders, statusFilter]);

  function handleExportCSV() {
    downloadCSV(
      `trixie-pos-hoa-don-${range}.csv`,
      [
        'Mã hóa đơn',
        'Ngày bán',
        'Khách hàng',
        'Số điện thoại',
        'Số lượng SP',
        'Tạm tính',
        'Giảm giá',
        'Tổng thanh toán',
        'Lợi nhuận gộp',
        'Phương thức',
        'Trạng thái',
        'Ghi chú',
      ],
      visibleOrders.map((o) => [
        o.orderNumber,
        formatFullDate(o.orderDate),
        o.customerName,
        o.customerPhone,
        o.itemCount,
        o.subtotal,
        o.discountAmount,
        o.totalAmount,
        o.profit,
        paymentMethodLabel(o.paymentMethod),
        o.status === 'cancelled' ? 'Đã hủy' : 'Hoàn tất',
        o.note,
      ])
    );
  }

  async function handleConfirmCancel() {
    if (!cancelling) return;
    setSubmittingCancel(true);
    try {
      await onCancelOrder(cancelling, cancelReason);
      setCancelling(null);
      setCancelReason('');
    } finally {
      setSubmittingCancel(false);
    }
  }

  const maxProductRev = topProducts[0]?.revenue || 1;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg self-start">
          {(
            [
              { id: '7d', label: '7 ngày' },
              { id: '30d', label: '30 ngày' },
              { id: 'all', label: 'Tất cả' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRange(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                range === tab.id
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#52606D] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCSV}
          disabled={visibleOrders.length === 0}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-[#111827] bg-white hover:bg-[#F3F4F6] disabled:opacity-50 border border-[#E2E6EA] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Xuất CSV hóa đơn
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Doanh thu thuần</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F766E] mt-1">
            {formatVND(kpis.revenue)}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1">
            {kpis.unitsSold} sản phẩm đã bán
          </div>
        </div>
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Lợi nhuận gộp ước tính</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#111827] mt-1">
            {formatVND(kpis.profit)}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
            Biên gộp {kpis.margin}%
          </div>
        </div>
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Hóa đơn hoàn tất</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#111827] mt-1">
            {kpis.orderCount}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1">
            {rangeOrders.length - completedOrders.length} đơn đã hủy
          </div>
        </div>
        <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
          <div className="text-xs text-[#52606D]">Giá trị đơn trung bình</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#111827] mt-1">
            {formatVND(kpis.aov)}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-1">Trung bình mỗi hóa đơn</div>
        </div>
      </div>

      {/* Revenue Chart + Top Products */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-white border border-[#E2E6EA] rounded-xl p-5">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">Doanh thu &amp; lợi nhuận theo ngày</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Chỉ tính hóa đơn có trạng thái hoàn tất.
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#52606D] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F766E]" />
                Doanh thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#94A3B8]" />
                Lợi nhuận
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#6B7280]">
                Chưa có dữ liệu hóa đơn trong khoảng thời gian này.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEFF2" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    axisLine={{ stroke: '#E2E6EA' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactVND(Number(v))}
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatVND(Number(value)),
                      name === 'revenue' ? 'Doanh thu' : 'Lợi nhuận gộp',
                    ]}
                    labelFormatter={(label) => `Ngày ${label}`}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E6EA',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="profit" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="xl:col-span-4 space-y-6">
          <div className="bg-white border border-[#E2E6EA] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#111827] mb-3.5">Sản phẩm bán chạy</h2>
            {topProducts.length === 0 ? (
              <p className="text-xs text-[#6B7280]">Chưa có dữ liệu bán hàng.</p>
            ) : (
              <div className="space-y-3">
                {topProducts.map((item) => (
                  <div key={item.code} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-[#111827] truncate">{item.name}</span>
                      <span className="font-mono tabular-nums text-[#52606D] whitespace-nowrap">
                        {formatVND(item.revenue)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0F766E] rounded-full"
                        style={{ width: `${Math.max(4, Math.round((item.revenue / maxProductRev) * 100))}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                      {item.code} · {item.quantity} cái đã bán
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E2E6EA] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#111827] mb-3">Tỷ trọng theo danh mục</h2>
            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-[#6B7280]">Chưa có dữ liệu danh mục.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {categoryBreakdown.map((c) => (
                  <div key={c.category} className="flex items-center justify-between gap-2">
                    <span className="text-[#374151]">{c.category}</span>
                    <span className="font-mono tabular-nums text-[#52606D]">
                      {formatVND(c.revenue)} · {c.share}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Invoice history */}
      <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E2E6EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#111827]">Lịch sử hóa đơn</h2>
          <div className="inline-flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'completed', label: 'Hoàn tất' },
                { id: 'cancelled', label: 'Đã hủy' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#52606D] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visibleOrders.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6B7280]">
            Chưa có hóa đơn nào phù hợp bộ lọc.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-[#52606D]">
                  <th className="py-2.5 px-4 text-left font-medium">Mã đơn</th>
                  <th className="py-2.5 px-4 text-left font-medium">Ngày</th>
                  <th className="py-2.5 px-4 text-left font-medium">Khách hàng</th>
                  <th className="py-2.5 px-4 text-right font-medium">SL</th>
                  <th className="py-2.5 px-4 text-right font-medium">Tổng tiền</th>
                  <th className="py-2.5 px-4 text-right font-medium">Lợi nhuận</th>
                  <th className="py-2.5 px-4 text-left font-medium">Thanh toán</th>
                  <th className="py-2.5 px-4 text-left font-medium">Trạng thái</th>
                  <th className="py-2.5 px-4 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visibleOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#111827] whitespace-nowrap">
                      {order.orderNumber}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
                      {formatFullDate(order.orderDate)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#111827]">{order.customerName}</div>
                      {order.customerPhone && (
                        <div className="text-[11px] font-mono text-[#6B7280]">
                          {order.customerPhone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#52606D]">
                      {order.itemCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#111827] whitespace-nowrap">
                      {formatVND(order.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#15803D] whitespace-nowrap">
                      {order.status === 'cancelled' ? '—' : formatVND(order.profit)}
                    </td>
                    <td className="py-3 px-4 text-[#52606D] whitespace-nowrap">
                      {paymentMethodLabel(order.paymentMethod)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          order.status === 'cancelled' ? 'text-[#B91C1C]' : 'text-[#15803D]'
                        }`}
                      >
                        {order.status === 'cancelled' ? 'Đã hủy' : 'Hoàn tất'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onViewReceipt(order)}
                          className="p-1.5 text-[#52606D] hover:text-[#0F766E] hover:bg-teal-50 rounded-md"
                          title="Xem & in hóa đơn"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {order.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelling(order);
                              setCancelReason('');
                            }}
                            className="p-1.5 text-[#52606D] hover:text-[#B91C1C] hover:bg-red-50 rounded-md"
                            title="Hủy đơn & hoàn kho"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cancel Order Modal */}
      {cancelling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-sm p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#111827]">
                Hủy hóa đơn {cancelling.orderNumber}?
              </h3>
              <p className="text-xs text-[#52606D] mt-1.5 leading-relaxed">
                Hệ thống sẽ tự động cộng lại tồn kho cho {cancelling.itemCount} sản phẩm và trừ doanh thu khỏi báo cáo. Hành động này không thể hoàn tác.
              </p>
            </div>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Lý do hủy đơn (tùy chọn)"
              className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelling(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#52606D] hover:bg-[#ECEFF2] rounded-lg"
              >
                Giữ lại
              </button>
              <button
                type="button"
                disabled={submittingCancel}
                onClick={handleConfirmCancel}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#B91C1C] hover:bg-red-800 rounded-lg disabled:opacity-60"
              >
                {submittingCancel ? 'Đang hủy...' : 'Xác nhận hủy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
