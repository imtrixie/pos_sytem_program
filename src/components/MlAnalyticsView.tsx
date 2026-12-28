import { ChangeEvent, useMemo, useRef, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Code2,
  Database,
  Download,
  Loader2,
  Minus,
  PackagePlus,
  Search,
  Upload,
} from 'lucide-react';
import {
  downloadCSV,
  formatCompactVND,
  formatFullDate,
  formatShortDate,
  formatVND,
} from '../lib/format';
import {
  buildPythonTrainingScript,
  DEFAULT_USD_TO_VND,
  downloadTextFile,
  loadBundledKaggleDataset,
  OUTLIER_THRESHOLD_USD,
  parseFashionRetailCsv,
} from '../lib/kaggleDataset';
import {
  computeDemandForecast,
  computeRevenueTimeSeriesForecast,
  computeRfmSegmentation,
  CUSTOMER_SEGMENTS,
  CustomerSegmentId,
  DemandForecastRow,
  StockRiskLevel,
} from '../lib/mlAnalytics';
import { Customer, Order, Product, StockMovementType } from '../types';

interface MlAnalyticsViewProps {
  products: Product[];
  customers: Customer[];
  orders: Order[];
  onQuickRestock: (
    product: Product,
    params: { type: StockMovementType; quantityDelta: number; reason: string }
  ) => Promise<void>;
}

type MlTab = 'rfm' | 'demand' | 'revenue';
type DataSourceMode = 'store' | 'kaggle';

const RISK_META: Record<StockRiskLevel, { label: string; textClass: string; color: string }> = {
  critical: { label: 'Cần nhập ngay', textClass: 'text-[#B91C1C]', color: '#DC2626' },
  warning: { label: 'Sắp cạn kho', textClass: 'text-[#B45309]', color: '#D97706' },
  healthy: { label: 'An toàn', textClass: 'text-[#0F766E]', color: '#0F766E' },
  slow: { label: 'Bán chậm', textClass: 'text-[#6B7280]', color: '#94A3B8' },
};

export function MlAnalyticsView({
  products,
  customers,
  orders,
  onQuickRestock,
}: MlAnalyticsViewProps) {
  const [tab, setTab] = useState<MlTab>('rfm');
  const [dataSource, setDataSource] = useState<DataSourceMode>('store');

  // Kaggle / Custom CSV state
  const [rawCsv, setRawCsv] = useState<string | null>(null);
  const [csvSourceName, setCsvSourceName] = useState('Fashion_Retail_Sales.csv (Kaggle)');
  const [excludeOutliers, setExcludeOutliers] = useState(true);
  const [loadingCsv, setLoadingCsv] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // RFM state
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegmentId>('all');
  const [rfmSearch, setRfmSearch] = useState('');

  // Demand forecast state
  const [lookbackDays, setLookbackDays] = useState<7 | 14 | 30>(14);
  const [targetCoverageDays, setTargetCoverageDays] = useState<14 | 21 | 30>(21);
  const [safetyDays, setSafetyDays] = useState<2 | 3 | 5>(3);
  const [riskFilter, setRiskFilter] = useState<'all' | StockRiskLevel>('all');
  const [restockingId, setRestockingId] = useState<string | null>(null);

  // Revenue forecast state
  const [horizonDays, setHorizonDays] = useState<14 | 30 | 60>(30);

  const kaggleDataset = useMemo(() => {
    if (!rawCsv) return null;
    try {
      return parseFashionRetailCsv(rawCsv, {
        sourceName: csvSourceName,
        excludeOutliers,
        outlierThresholdUsd: OUTLIER_THRESHOLD_USD,
        usdToVndRate: DEFAULT_USD_TO_VND,
      });
    } catch {
      return null;
    }
  }, [rawCsv, csvSourceName, excludeOutliers]);

  const isKaggleMode = dataSource === 'kaggle' && kaggleDataset !== null;
  const activeProducts = isKaggleMode ? kaggleDataset.products : products;
  const activeCustomers = isKaggleMode ? kaggleDataset.customers : customers;
  const activeOrders = isKaggleMode ? kaggleDataset.orders : orders;
  const activeRefDate = isKaggleMode ? kaggleDataset.referenceDateKey : undefined;

  async function handleSwitchToKaggle() {
    setCsvError(null);
    if (rawCsv) {
      setDataSource('kaggle');
      return;
    }
    setLoadingCsv(true);
    try {
      const loaded = await loadBundledKaggleDataset({ excludeOutliers });
      setCsvSourceName(loaded.dataset.report.sourceName);
      setRawCsv(loaded.rawCsv);
      setDataSource('kaggle');
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Không tải được dữ liệu Kaggle.');
    } finally {
      setLoadingCsv(false);
    }
  }

  async function handleUploadCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCsvError(null);
    try {
      const text = await file.text();
      // Validate before activating
      parseFashionRetailCsv(text, {
        sourceName: file.name,
        excludeOutliers,
        usdToVndRate: DEFAULT_USD_TO_VND,
      });
      setCsvSourceName(file.name);
      setRawCsv(text);
      setDataSource('kaggle');
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'File CSV không hợp lệ.');
    }
  }

  function handleDownloadPythonScript() {
    downloadTextFile('train_fashion_pos_ml.py', buildPythonTrainingScript(), 'text/x-python;charset=utf-8');
  }

  const rfmResult = useMemo(
    () => computeRfmSegmentation(activeCustomers, activeOrders, activeRefDate),
    [activeCustomers, activeOrders, activeRefDate]
  );

  const filteredRfmRows = useMemo(() => {
    const q = rfmSearch.trim().toLowerCase();
    return rfmResult.rows.filter((r) => {
      if (segmentFilter !== 'all' && r.segment !== segmentFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
  }, [rfmResult.rows, segmentFilter, rfmSearch]);

  const scatterSeries = useMemo(() => {
    return (['vip', 'regular', 'new', 'at_risk'] as CustomerSegmentId[]).map((segId) => ({
      id: segId,
      meta: CUSTOMER_SEGMENTS[segId],
      data: rfmResult.rows
        .filter((r) => r.segment === segId && r.hasOrders)
        .map((r) => ({
          name: r.name,
          code: r.code,
          recencyDays: r.recencyDays,
          monetary: r.monetary,
          frequency: r.frequency,
          rfmScore: r.rfmScore,
        })),
    }));
  }, [rfmResult.rows]);

  const forecastResult = useMemo(
    () =>
      computeDemandForecast(activeProducts, activeOrders, {
        lookbackDays,
        targetCoverageDays,
        safetyDays,
        leadTimeDays: 3,
        referenceDateKey: activeRefDate,
      }),
    [activeProducts, activeOrders, lookbackDays, targetCoverageDays, safetyDays, activeRefDate]
  );

  const filteredForecastRows = useMemo(() => {
    if (riskFilter === 'all') return forecastResult.rows;
    return forecastResult.rows.filter((r) => r.risk === riskFilter);
  }, [forecastResult.rows, riskFilter]);

  const forecastChartData = useMemo(() => {
    return forecastResult.rows
      .filter((r) => r.daysUntilStockout !== null || r.product.stock === 0)
      .slice(0, 12)
      .map((r) => {
        const rawDays = r.daysUntilStockout === null ? 0 : Math.round(r.daysUntilStockout * 10) / 10;
        return {
          code: r.product.code,
          name: r.product.name,
          displayDays: Math.min(60, rawDays),
          rawDays,
          risk: r.risk,
          color: RISK_META[r.risk].color,
        };
      });
  }, [forecastResult.rows]);

  const revenueTsResult = useMemo(
    () => computeRevenueTimeSeriesForecast(activeOrders, horizonDays),
    [activeOrders, horizonDays]
  );

  const revenueChartData = useMemo(() => {
    if (!revenueTsResult.sufficient) return [];
    // Keep last 120 historical days + all forecast days for crisp readability on 1-year series
    const pts = revenueTsResult.points;
    const futureCount = revenueTsResult.horizonDays;
    const historySliceStart = Math.max(0, pts.length - futureCount - 140);
    return pts.slice(historySliceStart).map((p) => ({
      ...p,
      label: formatShortDate(p.dateKey),
    }));
  }, [revenueTsResult]);

  function handleExportRfmCsv() {
    downloadCSV(
      isKaggleMode ? 'kaggle-rfm-khach-hang.csv' : 'trixie-pos-rfm-khach-hang.csv',
      [
        'Mã KH',
        'Tên khách hàng',
        'Số điện thoại',
        'Recency (ngày)',
        'Frequency (đơn)',
        'Monetary (VND)',
        'Điểm R',
        'Điểm F',
        'Điểm M',
        'Mã RFM',
        'Cụm K-Means',
        'Phân nhóm',
        'Lần mua gần nhất',
      ],
      rfmResult.rows.map((r) => [
        r.code,
        r.name,
        r.phone,
        r.hasOrders ? r.recencyDays : '',
        r.frequency,
        r.monetary,
        r.rScore,
        r.fScore,
        r.mScore,
        r.rfmScore,
        r.clusterIndex === null ? '' : r.clusterIndex + 1,
        CUSTOMER_SEGMENTS[r.segment].label,
        r.lastOrderDate ? formatFullDate(r.lastOrderDate) : '',
      ])
    );
  }

  function handleExportDemandCsv() {
    downloadCSV(
      isKaggleMode
        ? `kaggle-du-bao-ton-kho-${lookbackDays}d.csv`
        : `trixie-pos-du-bao-ton-kho-${lookbackDays}d.csv`,
      [
        'Mã SKU',
        'Tên sản phẩm',
        'Tồn hiện tại',
        `Đã bán (${lookbackDays} ngày)`,
        'Bán TB/ngày',
        'Tốc độ có trọng số/ngày',
        'Xu hướng',
        'Dự kiến còn (ngày)',
        'Điểm đặt lại (ROP)',
        'Tồn mục tiêu',
        'Đề xuất nhập',
        'Chi phí dự kiến (VND)',
        'Mức độ rủi ro',
      ],
      forecastResult.rows.map((r) => [
        r.product.code,
        r.product.name,
        r.product.stock,
        r.soldInWindow,
        r.avgDailySales.toFixed(2),
        r.weightedDailySales.toFixed(2),
        r.trend === 'up' ? 'Tăng' : r.trend === 'down' ? 'Giảm' : 'Ổn định',
        r.daysUntilStockout === null ? '' : r.daysUntilStockout.toFixed(1),
        r.reorderPoint,
        r.targetStock,
        r.suggestedReorderQty,
        r.estimatedReorderCost,
        RISK_META[r.risk].label,
      ])
    );
  }

  function handleExportRevenueCsv() {
    downloadCSV(
      `trixie-pos-du-bao-doanh-thu-${horizonDays}d.csv`,
      ['Ngày', 'Giai đoạn', 'Doanh thu thực tế (VND)', 'Dự đoán Test (VND)', 'Dự báo tương lai (VND)'],
      revenueTsResult.points.map((p) => [
        p.dateKey,
        p.phase === 'train' ? 'Train' : p.phase === 'test' ? 'Test' : 'Forecast',
        p.actual ?? '',
        p.testPredicted ?? '',
        p.forecast ?? '',
      ])
    );
  }

  async function handleQuickRestock(row: DemandForecastRow) {
    if (isKaggleMode || row.suggestedReorderQty <= 0 || restockingId) return;
    setRestockingId(row.product.id);
    try {
      await onQuickRestock(row.product, {
        type: 'restock',
        quantityDelta: row.suggestedReorderQty,
        reason: `Nhập theo dự báo nhu cầu ${targetCoverageDays} ngày (${row.weightedDailySales.toFixed(1)} sp/ngày)`,
      });
    } finally {
      setRestockingId(null);
    }
  }

  const handleExportCurrentTab = () => {
    if (tab === 'rfm') handleExportRfmCsv();
    else if (tab === 'demand') handleExportDemandCsv();
    else handleExportRevenueCsv();
  };

  const exportDisabled =
    tab === 'rfm'
      ? rfmResult.rows.length === 0
      : tab === 'demand'
        ? forecastResult.rows.length === 0
        : !revenueTsResult.sufficient;

  return (
    <div className="space-y-6">
      {/* Data Source Switcher + Cleaning Summary */}
      <div className="bg-white border border-[#E2E6EA] rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-[#52606D] flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" />
              Nguồn dữ liệu:
            </span>
            <div className="inline-flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg">
              <button
                type="button"
                onClick={() => setDataSource('store')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dataSource === 'store'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#52606D] hover:text-[#111827]'
                }`}
              >
                Dữ liệu cửa hàng
              </button>
              <button
                type="button"
                onClick={handleSwitchToKaggle}
                disabled={loadingCsv}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dataSource === 'kaggle'
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#52606D] hover:text-[#111827]'
                }`}
              >
                {loadingCsv && <Loader2 className="w-3 h-3 animate-spin" />}
                Demo Kaggle (Fashion Retail)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleUploadCsv}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#374151] bg-white hover:bg-[#F3F4F6] border border-[#E2E6EA] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Tải CSV khác
            </button>
            <button
              type="button"
              onClick={handleDownloadPythonScript}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F766E] bg-white hover:bg-teal-50 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              Tải script Python (.py)
            </button>
          </div>
        </div>

        {csvError && (
          <div className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {csvError}
          </div>
        )}

        {isKaggleMode && kaggleDataset && (
          <div className="pt-3 border-t border-[#F1F5F9] flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-[11px] text-[#52606D]">
            <div className="leading-relaxed">
              <strong className="text-[#111827]">{kaggleDataset.report.sourceName}</strong>
              {' · '}
              {kaggleDataset.report.totalRows.toLocaleString('vi-VN')} dòng gốc
              {' → '}
              <strong className="font-mono tabular-nums text-[#0F766E]">
                {kaggleDataset.report.validRows.toLocaleString('vi-VN')} hợp lệ
              </strong>
              {' · '}
              bỏ {kaggleDataset.report.droppedMissingAmount.toLocaleString('vi-VN')} thiếu giá
              {' · '}
              {kaggleDataset.report.uniqueCustomers} KH
              {' · '}
              {kaggleDataset.report.uniqueItems} SP
              {' · '}
              {formatFullDate(kaggleDataset.report.minDate)}–{formatFullDate(kaggleDataset.report.maxDate)}
              {kaggleDataset.report.avgRating !== null && (
                <>
                  {' · '}
                  đánh giá TB {kaggleDataset.report.avgRating}/5
                </>
              )}
              {' · '}
              quy đổi 1 USD = {DEFAULT_USD_TO_VND.toLocaleString('vi-VN')} ₫
            </div>

            <label className="inline-flex items-center gap-2 text-[#111827] font-medium cursor-pointer shrink-0 whitespace-nowrap select-none">
              <input
                type="checkbox"
                checked={excludeOutliers}
                onChange={(e) => setExcludeOutliers(e.target.checked)}
                className="rounded border-[#CBD5E1] text-[#0F766E] focus:ring-[#0F766E]"
              />
              Loại bỏ ngoại lai &ge; ${OUTLIER_THRESHOLD_USD.toLocaleString('en-US')} (
              {kaggleDataset.report.outlierRowsTotal} đơn)
            </label>
          </div>
        )}
      </div>

      {/* Top tab switch + export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setTab('rfm')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'rfm'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#52606D] hover:text-[#111827]'
            }`}
          >
            Phân nhóm khách hàng (RFM)
          </button>
          <button
            type="button"
            onClick={() => setTab('demand')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'demand'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#52606D] hover:text-[#111827]'
            }`}
          >
            Dự báo hết hàng
          </button>
          <button
            type="button"
            onClick={() => setTab('revenue')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'revenue'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#52606D] hover:text-[#111827]'
            }`}
          >
            Dự báo doanh thu (Train/Test)
          </button>
        </div>

        <button
          type="button"
          onClick={handleExportCurrentTab}
          disabled={exportDisabled}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-[#111827] bg-white hover:bg-[#F3F4F6] disabled:opacity-50 border border-[#E2E6EA] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {tab === 'rfm'
            ? 'Xuất CSV RFM'
            : tab === 'demand'
              ? 'Xuất CSV tồn kho'
              : 'Xuất CSV dự báo DT'}
        </button>
      </div>

      {/* TAB 1: RFM / K-MEANS */}
      {tab === 'rfm' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E6EA] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#52606D]">
            <span>
              Phương pháp hiện tại:{' '}
              <strong className="text-[#111827]">
                {rfmResult.method === 'kmeans'
                  ? `Phân cụm K-Means 4 cụm (chuẩn hóa z-score, hội tụ sau ${rfmResult.iterations} vòng)`
                  : 'Chấm điểm & phân nhóm RFM theo quy tắc'}
              </strong>
            </span>
            <span className="font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
              {rfmResult.activeCustomerCount} khách có đơn · {rfmResult.rows.length} tổng khách
              {isKaggleMode && activeRefDate ? ` · Mốc ${formatFullDate(activeRefDate)}` : ''}
            </span>
          </div>

          {rfmResult.method === 'rfm_rules' && (
            <div className="text-xs text-[#52606D] bg-[#F1F5F9] border border-[#E2E6EA] rounded-lg px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                Cần tối thiểu <strong>4 khách hàng có hóa đơn hoàn tất</strong> để chạy thuật toán
                K-Means 4 cụm. Hoặc chuyển sang <strong>Demo Kaggle</strong> để xem K-Means chạy
                trên 166 khách hàng thật.
              </span>
              <button
                type="button"
                onClick={handleSwitchToKaggle}
                className="text-[#0F766E] font-medium hover:underline whitespace-nowrap self-start sm:self-auto"
              >
                Mở Demo Kaggle &rarr;
              </button>
            </div>
          )}

          {/* 4 segment summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {rfmResult.summaries.map((s) => {
              const revShare =
                rfmResult.totalRevenue > 0
                  ? Math.round((s.totalRevenue / rfmResult.totalRevenue) * 100)
                  : 0;
              const isActive = segmentFilter === s.meta.id;
              return (
                <button
                  key={s.meta.id}
                  type="button"
                  onClick={() =>
                    setSegmentFilter((prev) => (prev === s.meta.id ? 'all' : s.meta.id))
                  }
                  className={`text-left bg-white border rounded-xl p-4 transition-colors space-y-2 ${
                    isActive ? 'border-[#111827]' : 'border-[#E2E6EA] hover:border-[#9CA3AF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${s.meta.textClass}`}>
                      {s.meta.label}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#6B7280]">
                      {s.sharePercent}% khách
                    </span>
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#111827]">
                    {s.count}
                  </div>
                  <div className="text-[11px] text-[#52606D] font-mono tabular-nums">
                    {formatVND(s.totalRevenue)} · {revShare}% DT
                  </div>
                  <div className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                    R {s.avgRecency}d · F {s.avgFrequency} đơn
                  </div>
                  <p className="text-[11px] text-[#6B7280] leading-relaxed pt-1 border-t border-[#F1F5F9]">
                    {s.meta.actionHint}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Scatter Chart + Diagnostics */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              rfmResult.diagnostics.length > 0 ? 'xl:grid-cols-3' : ''
            }`}
          >
            <div
              className={`bg-white border border-[#E2E6EA] rounded-xl p-5 ${
                rfmResult.diagnostics.length > 0 ? 'xl:col-span-2' : ''
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#111827]">
                    Phân bố khách hàng theo Độ gần đây &amp; Chi tiêu
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Trục ngang: số ngày từ lần mua cuối (gần 0 là mới mua). Trục dọc: tổng chi tiêu.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52606D]">
                  {(['vip', 'regular', 'new', 'at_risk'] as CustomerSegmentId[]).map((id) => (
                    <span key={id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: CUSTOMER_SEGMENTS[id].color }}
                      />
                      {CUSTOMER_SEGMENTS[id].label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="h-[260px] w-full">
                {rfmResult.activeCustomerCount === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#6B7280]">
                    Chưa có khách hàng có hóa đơn hoàn tất để vẽ biểu đồ phân cụm.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ECEFF2" />
                      <XAxis
                        type="number"
                        dataKey="recencyDays"
                        name="Recency"
                        unit="d"
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={{ stroke: '#E2E6EA' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="number"
                        dataKey="monetary"
                        name="Chi tiêu"
                        tickFormatter={(v) => formatCompactVND(Number(v))}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <ZAxis type="number" dataKey="frequency" range={[50, 220]} name="Số đơn" />
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0].payload as {
                            name: string;
                            code: string;
                            recencyDays: number;
                            monetary: number;
                            frequency: number;
                            rfmScore: string;
                          };
                          return (
                            <div className="bg-white border border-[#E2E6EA] rounded-lg px-3 py-2 text-xs space-y-0.5 shadow-xs">
                              <div className="font-semibold text-[#111827]">{d.name}</div>
                              <div className="font-mono text-[11px] text-[#6B7280]">
                                {d.code} · RFM {d.rfmScore}
                              </div>
                              <div className="font-mono tabular-nums text-[#374151]">
                                Lần mua cuối: {d.recencyDays} ngày trước
                              </div>
                              <div className="font-mono tabular-nums text-[#374151]">
                                Tần suất: {d.frequency} đơn · {formatVND(d.monetary)}
                              </div>
                            </div>
                          );
                        }}
                      />
                      {scatterSeries.map((series) => (
                        <Scatter
                          key={series.id}
                          name={series.meta.label}
                          data={series.data}
                          fill={series.meta.color}
                          fillOpacity={0.85}
                        />
                      ))}
                    </ScatterChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {rfmResult.diagnostics.length > 0 && (
              <div className="bg-white border border-[#E2E6EA] rounded-xl p-5 flex flex-col">
                <div className="mb-3">
                  <h2 className="text-sm font-semibold text-[#111827]">
                    Đánh giá số cụm K (k = 2..6)
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Cột: Inertia (WCSS, càng thấp cụm càng chặt). Đường: Silhouette (càng gần 1 tách
                    cụm càng rõ).
                  </p>
                </div>
                <div className="h-[220px] w-full flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={rfmResult.diagnostics}
                      margin={{ top: 10, right: 8, bottom: 0, left: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEFF2" />
                      <XAxis
                        dataKey="k"
                        tickFormatter={(v) => `k=${v}`}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={{ stroke: '#E2E6EA' }}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="left"
                        tick={{ fontSize: 10, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={34}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        domain={[0, 1]}
                        tick={{ fontSize: 10, fill: '#0F766E' }}
                        axisLine={false}
                        tickLine={false}
                        width={32}
                      />
                      <Tooltip
                        formatter={(value: unknown, name: unknown) => [
                          Number(value).toFixed(name === 'Silhouette' ? 3 : 1),
                          String(name),
                        ]}
                        labelFormatter={(label) => `Số cụm k = ${label}`}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E6EA',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar yAxisId="left" dataKey="inertia" name="Inertia" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={28}>
                        {rfmResult.diagnostics.map((d) => (
                          <Cell key={d.k} fill={d.k === 4 ? '#334155' : '#CBD5E1'} />
                        ))}
                      </Bar>
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="silhouette"
                        name="Silhouette"
                        stroke="#0F766E"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#0F766E' }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <div className="pt-3 mt-2 border-t border-[#F1F5F9] text-[11px] font-mono tabular-nums text-[#52606D] flex justify-between">
                  <span>
                    k=4 Silhouette:{' '}
                    <strong className="text-[#0F766E]">
                      {rfmResult.diagnostics.find((d) => d.k === 4)?.silhouette.toFixed(3) ?? '—'}
                    </strong>
                  </span>
                  <span>
                    Inertia:{' '}
                    <strong className="text-[#111827]">
                      {rfmResult.diagnostics.find((d) => d.k === 4)?.inertia.toFixed(1) ?? '—'}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* RFM Table */}
          <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#E2E6EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-[#111827]">Bảng chi tiết RFM</h2>
                {segmentFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSegmentFilter('all')}
                    className="text-xs text-[#0F766E] hover:underline"
                  >
                    Hiển thị tất cả
                  </button>
                )}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={rfmSearch}
                  onChange={(e) => setRfmSearch(e.target.value)}
                  placeholder="Tìm khách hàng, mã KH..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E2E6EA] rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            {filteredRfmRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#6B7280]">
                Không có khách hàng nào trong nhóm lọc này.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-[#52606D]">
                      <th className="py-2.5 px-4 text-left font-medium">Khách hàng</th>
                      <th className="py-2.5 px-4 text-right font-medium">Recency</th>
                      <th className="py-2.5 px-4 text-right font-medium">Frequency</th>
                      <th className="py-2.5 px-4 text-right font-medium">Monetary</th>
                      <th className="py-2.5 px-4 text-center font-medium">Điểm RFM</th>
                      <th className="py-2.5 px-4 text-left font-medium">Nhóm phân loại</th>
                      <th className="py-2.5 px-4 text-left font-medium">Gợi ý chăm sóc</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredRfmRows.slice(0, 100).map((row) => {
                      const meta = CUSTOMER_SEGMENTS[row.segment];
                      return (
                        <tr key={row.customerId} className="hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#111827]">{row.name}</div>
                            <div className="text-[11px] font-mono text-[#6B7280]">
                              {row.code}
                              {row.phone ? ` · ${row.phone}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#52606D] whitespace-nowrap">
                            {row.hasOrders ? `${row.recencyDays} ngày` : 'Chưa mua'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                            {row.frequency} đơn
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#111827] whitespace-nowrap">
                            {formatVND(row.monetary)}
                          </td>
                          <td className="py-3 px-4 text-center font-mono tabular-nums text-[#52606D] whitespace-nowrap">
                            {row.rfmScore}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
                            {row.clusterIndex !== null && (
                              <span className="ml-1.5 text-[11px] font-mono text-[#6B7280]">
                                · C{row.clusterIndex + 1}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#52606D] max-w-xs">{meta.actionHint}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredRfmRows.length > 100 && (
                  <div className="px-4 py-2.5 text-[11px] text-[#6B7280] border-t border-[#F1F5F9]">
                    Đang hiển thị 100/{filteredRfmRows.length} khách hàng. Nhấn{' '}
                    <strong>Xuất CSV RFM</strong> để tải toàn bộ.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DEMAND FORECASTING */}
      {tab === 'demand' && (
        <div className="space-y-6">
          {isKaggleMode && (
            <div className="text-xs text-[#52606D] bg-[#F1F5F9] border border-[#E2E6EA] rounded-lg px-4 py-2.5">
              <strong>Lưu ý minh bạch dữ liệu demo:</strong> File Kaggle Fashion Retail Sales không
              có cột tồn kho và giá vốn, nên hai thông số này được mô phỏng ổn định theo tốc độ bán
              30 ngày cuối (mốc {activeRefDate ? formatFullDate(activeRefDate) : 'cuối tập dữ liệu'})
              để minh họa quy tắc điểm đặt lại (ROP).
            </div>
          )}

          {/* Parameters bar */}
          <div className="bg-white border border-[#E2E6EA] rounded-xl p-4 flex flex-wrap items-center gap-6 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[#52606D] font-medium">Chu kỳ đo tốc độ bán:</span>
              <div className="inline-flex border border-[#E2E6EA] rounded-lg overflow-hidden">
                {([7, 14, 30] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setLookbackDays(d)}
                    className={`px-2.5 py-1 font-mono tabular-nums transition-colors ${
                      lookbackDays === d
                        ? 'bg-[#111827] text-white'
                        : 'bg-white text-[#52606D] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[#52606D] font-medium">Mục tiêu phủ kho:</span>
              <div className="inline-flex border border-[#E2E6EA] rounded-lg overflow-hidden">
                {([14, 21, 30] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTargetCoverageDays(d)}
                    className={`px-2.5 py-1 font-mono tabular-nums transition-colors ${
                      targetCoverageDays === d
                        ? 'bg-[#111827] text-white'
                        : 'bg-white text-[#52606D] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[#52606D] font-medium">Đệm an toàn:</span>
              <div className="inline-flex border border-[#E2E6EA] rounded-lg overflow-hidden">
                {([2, 3, 5] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSafetyDays(d)}
                    className={`px-2.5 py-1 font-mono tabular-nums transition-colors ${
                      safetyDays === d
                        ? 'bg-[#111827] text-white'
                        : 'bg-white text-[#52606D] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
              <div className="text-xs text-[#52606D]">Cần nhập ngay (&le;7 ngày)</div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  forecastResult.summary.criticalCount > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {forecastResult.summary.criticalCount}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-1">Mã sản phẩm rủi ro cao</div>
            </div>
            <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
              <div className="text-xs text-[#52606D]">Sắp cạn kho (8–14 ngày)</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
                {forecastResult.summary.warningCount}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-1">
                {forecastResult.summary.healthyCount} an toàn · {forecastResult.summary.slowCount} bán chậm
              </div>
            </div>
            <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
              <div className="text-xs text-[#52606D]">Tổng SL đề xuất nhập</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#111827] mt-1">
                {forecastResult.summary.totalSuggestedUnits.toLocaleString('vi-VN')}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-1">
                Đủ bán trong {targetCoverageDays} ngày tới
              </div>
            </div>
            <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
              <div className="text-xs text-[#52606D]">Ngân sách nhập dự kiến</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F766E] mt-1">
                {formatVND(forecastResult.summary.totalEstimatedBudget)}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-1">Tính theo giá vốn hiện tại</div>
            </div>
          </div>

          {/* Days until stockout chart */}
          <div className="bg-white border border-[#E2E6EA] rounded-xl p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-[#111827]">
                Số ngày tồn kho còn lại theo sản phẩm (Top rủi ro cao nhất)
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Tồn kho chia tốc độ bán có trọng số (60% nửa gần nhất, 40% nửa trước). Vạch đứt là
                ngưỡng 7 ngày và 14 ngày.
              </p>
            </div>
            <div className="h-[260px] w-full">
              {forecastChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[#6B7280]">
                  Chưa có sản phẩm phát sinh lượt bán trong {lookbackDays} ngày qua.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={forecastChartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEFF2" />
                    <XAxis
                      dataKey="code"
                      tick={{ fontSize: 10, fill: '#6B7280' }}
                      axisLine={{ stroke: '#E2E6EA' }}
                      tickLine={false}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      height={42}
                    />
                    <YAxis
                      domain={[0, 60]}
                      unit="d"
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      axisLine={false}
                      tickLine={false}
                      width={42}
                    />
                    <ReferenceLine y={7} stroke="#DC2626" strokeDasharray="4 4" />
                    <ReferenceLine y={14} stroke="#D97706" strokeDasharray="4 4" />
                    <Tooltip
                      formatter={(
                        _value: unknown,
                        _name: unknown,
                        item: { payload?: { rawDays?: number; name?: string } }
                      ) => [
                        `${item?.payload?.rawDays ?? 0} ngày`,
                        item?.payload?.name || 'Còn lại',
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E6EA',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="displayDays" radius={[4, 4, 0, 0]} maxBarSize={36}>
                      {forecastChartData.map((entry) => (
                        <Cell key={entry.code} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Forecast Table */}
          <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#E2E6EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#111827]">
                Đề xuất nhập hàng theo từng SKU
              </h2>
              <div className="inline-flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg self-start overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'critical', label: 'Cần nhập ngay' },
                    { id: 'warning', label: 'Sắp cạn' },
                    { id: 'healthy', label: 'An toàn' },
                    { id: 'slow', label: 'Bán chậm' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRiskFilter(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      riskFilter === item.id
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#52606D] hover:text-[#111827]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredForecastRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#6B7280]">
                Không có sản phẩm nào trong mức rủi ro này.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-[#52606D]">
                      <th className="py-2.5 px-4 text-left font-medium">Sản phẩm</th>
                      <th className="py-2.5 px-4 text-right font-medium">Tồn kho</th>
                      <th className="py-2.5 px-4 text-right font-medium">Bán/ngày</th>
                      <th className="py-2.5 px-4 text-left font-medium">Xu hướng</th>
                      <th className="py-2.5 px-4 text-right font-medium">Dự kiến còn</th>
                      <th className="py-2.5 px-4 text-right font-medium">Đề xuất nhập</th>
                      <th className="py-2.5 px-4 text-right font-medium">Chi phí nhập</th>
                      <th className="py-2.5 px-4 text-left font-medium">Trạng thái</th>
                      <th className="py-2.5 px-4 text-right font-medium">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredForecastRows.map((row) => {
                      const meta = RISK_META[row.risk];
                      return (
                        <tr key={row.product.id} className="hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#111827]">{row.product.name}</div>
                            <div className="text-[11px] font-mono text-[#6B7280]">
                              {row.product.code} · Bán {row.soldInWindow} sp/{lookbackDays}d · ROP{' '}
                              {row.reorderPoint}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#111827]">
                            {row.product.stock}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#52606D]">
                            {row.weightedDailySales > 0 ? row.weightedDailySales.toFixed(2) : '0.00'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {row.trend === 'up' ? (
                              <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                                <ArrowUpRight className="w-3.5 h-3.5" />
                                Tăng
                              </span>
                            ) : row.trend === 'down' ? (
                              <span className="inline-flex items-center gap-1 text-[#B91C1C] font-medium">
                                <ArrowDownRight className="w-3.5 h-3.5" />
                                Giảm
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[#6B7280]">
                                <Minus className="w-3.5 h-3.5" />
                                Ổn định
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${meta.textClass}`}
                          >
                            {row.daysUntilStockout === null
                              ? row.product.stock <= 0
                                ? '0 ngày'
                                : '—'
                              : `${Math.round(row.daysUntilStockout)} ngày`}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F766E]">
                            {row.suggestedReorderQty > 0 ? `+${row.suggestedReorderQty}` : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#52606D] whitespace-nowrap">
                            {row.estimatedReorderCost > 0
                              ? formatVND(row.estimatedReorderCost)
                              : '—'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {isKaggleMode ? (
                              <span className="text-[11px] text-[#9CA3AF]">Demo CSV</span>
                            ) : row.suggestedReorderQty > 0 ? (
                              <button
                                type="button"
                                disabled={restockingId === row.product.id}
                                onClick={() => handleQuickRestock(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F766E] hover:bg-teal-50 border border-teal-200 rounded-md transition-colors disabled:opacity-50"
                              >
                                <PackagePlus className="w-3.5 h-3.5" />
                                {restockingId === row.product.id
                                  ? 'Đang nhập...'
                                  : `Nhập +${row.suggestedReorderQty}`}
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#9CA3AF]">Không cần</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TIME-SERIES REVENUE FORECASTING (TRAIN / TEST) */}
      {tab === 'revenue' && (
        <div className="space-y-6">
          {!revenueTsResult.sufficient ? (
            <div className="bg-white border border-[#E2E6EA] rounded-xl p-8 text-center space-y-3">
              <div className="text-sm font-semibold text-[#111827]">
                Chưa đủ chuỗi ngày để chia tập Train / Test (cần tối thiểu 21 ngày)
              </div>
              <p className="text-xs text-[#6B7280] max-w-md mx-auto">
                Dữ liệu hiện tại mới trải dài{' '}
                <strong className="font-mono">{revenueTsResult.totalDays}</strong> ngày. Chuyển sang
                bộ dữ liệu <strong>Demo Kaggle</strong> (365 ngày liên tục) để huấn luyện &amp; đánh
                giá MAE / RMSE / MAPE thực tế.
              </p>
              <button
                type="button"
                onClick={handleSwitchToKaggle}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#0D655E] rounded-lg transition-colors"
              >
                Chạy thử trên dữ liệu Kaggle (365 ngày)
              </button>
            </div>
          ) : (
            <>
              <div className="bg-white border border-[#E2E6EA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="text-[#52606D]">
                  Chia theo thời gian:{' '}
                  <strong className="font-mono text-[#111827]">
                    {revenueTsResult.trainDays} ngày Train (80%)
                  </strong>
                  {' · '}
                  <strong className="font-mono text-[#111827]">
                    {revenueTsResult.testDays} ngày Test (20%)
                  </strong>
                  {' · '}
                  mốc tách {formatFullDate(revenueTsResult.splitDateKey)}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[#52606D] font-medium">Dự báo:</span>
                  <div className="inline-flex border border-[#E2E6EA] rounded-lg overflow-hidden">
                    {([14, 30, 60] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setHorizonDays(d)}
                        className={`px-2.5 py-1 font-mono tabular-nums transition-colors ${
                          horizonDays === d
                            ? 'bg-[#111827] text-white'
                            : 'bg-white text-[#52606D] hover:bg-[#F3F4F6]'
                        }`}
                      >
                        +{d}d
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Best model KPIs */}
              {(() => {
                const best = revenueTsResult.metrics.find((m) => m.isBest);
                return (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
                      <div className="text-xs text-[#52606D]">Mô hình tốt nhất (RMSE thấp nhất)</div>
                      <div className="text-base font-bold text-[#111827] mt-1.5 leading-tight">
                        {best?.shortName}
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-1">{best?.paramsLabel}</div>
                    </div>
                    <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
                      <div className="text-xs text-[#52606D]">Sai số RMSE (tập Test)</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-[#111827] mt-1">
                        {formatVND(best?.rmse ?? 0)}
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-1">
                        MAE: {formatVND(best?.mae ?? 0)}
                      </div>
                    </div>
                    <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
                      <div className="text-xs text-[#52606D]">Sai số MAPE (tập Test)</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-[#1D4ED8] mt-1">
                        {best?.mape !== null && best?.mape !== undefined ? `${best.mape}%` : '—'}
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-1">
                        Trên {revenueTsResult.nonZeroTestDays} ngày có doanh thu
                      </div>
                    </div>
                    <div className="bg-white border border-[#E2E6EA] rounded-xl p-4">
                      <div className="text-xs text-[#52606D]">
                        Tổng dự báo {horizonDays} ngày tới
                      </div>
                      <div className="text-xl font-bold font-mono tabular-nums text-[#0F766E] mt-1">
                        {formatVND(revenueTsResult.totalForecastRevenue)}
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
                        TB {formatCompactVND(revenueTsResult.avgDailyForecast)}/ngày
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Time-series forecast chart */}
              <div className="bg-white border border-[#E2E6EA] rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#111827]">
                      Thực tế, kiểm định tập Test &amp; dự báo {horizonDays} ngày tới
                    </h2>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Hiển thị tối đa 140 ngày lịch sử gần nhất + toàn bộ {horizonDays} ngày dự báo
                      kèm vùng dao động ước lượng (&plusmn;1.28&sigma;).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52606D]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#334155]" /> Thực tế
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#2563EB]" /> Dự đoán Test
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#0F766E]" /> Dự báo tương lai
                    </span>
                  </div>
                </div>

                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={revenueChartData}
                      margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEFF2" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#6B7280' }}
                        axisLine={{ stroke: '#E2E6EA' }}
                        tickLine={false}
                        minTickGap={26}
                      />
                      <YAxis
                        tickFormatter={(v) => formatCompactVND(Number(v))}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <ReferenceLine
                        x={formatShortDate(revenueTsResult.splitDateKey)}
                        stroke="#94A3B8"
                        strokeDasharray="4 4"
                      />
                      <Tooltip
                        formatter={(value: unknown, name: unknown) => {
                          if (Array.isArray(value)) {
                            return [
                              `${formatCompactVND(Number(value[0]))} – ${formatCompactVND(Number(value[1]))}`,
                              'Vùng dao động',
                            ];
                          }
                          if (value === null || value === undefined) return ['—', String(name)];
                          return [formatVND(Number(value)), String(name)];
                        }}
                        labelFormatter={(_label, payload) => {
                          const dk = payload?.[0]?.payload?.dateKey;
                          return dk ? formatFullDate(dk) : '';
                        }}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E6EA',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="forecastRange"
                        name="Vùng dao động"
                        fill="#CCFBF1"
                        stroke="none"
                        fillOpacity={0.7}
                      />
                      <Line
                        type="monotone"
                        dataKey="actual"
                        name="Thực tế"
                        stroke="#334155"
                        strokeWidth={1.6}
                        dot={false}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="testPredicted"
                        name="Dự đoán Test"
                        stroke="#2563EB"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={false}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="forecast"
                        name="Dự báo"
                        stroke="#0F766E"
                        strokeWidth={2.2}
                        dot={false}
                        connectNulls={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Model comparison table */}
              <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
                <div className="px-4 py-3.5 border-b border-[#E2E6EA]">
                  <h2 className="text-sm font-semibold text-[#111827]">
                    So sánh kết quả các mô hình trên tập Test (20% ngày cuối)
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-[#52606D]">
                        <th className="py-2.5 px-4 text-left font-medium">Mô hình</th>
                        <th className="py-2.5 px-4 text-left font-medium">Tham số</th>
                        <th className="py-2.5 px-4 text-right font-medium">MAE</th>
                        <th className="py-2.5 px-4 text-right font-medium">RMSE</th>
                        <th className="py-2.5 px-4 text-right font-medium">MAPE</th>
                        <th className="py-2.5 px-4 text-left font-medium">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {revenueTsResult.metrics.map((m) => (
                        <tr key={m.id} className="hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4 font-medium text-[#111827] whitespace-nowrap">
                            {m.name}
                            {m.isBest && (
                              <span className="ml-2 text-[11px] font-semibold text-[#0F766E]">
                                · Chọn dùng
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
                            {m.paramsLabel}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#374151] whitespace-nowrap">
                            {formatVND(m.mae)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#111827] whitespace-nowrap">
                            {formatVND(m.rmse)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#374151] whitespace-nowrap">
                            {m.mape !== null ? `${m.mape}%` : '—'}
                          </td>
                          <td className="py-3 px-4 text-[#52606D]">{m.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
