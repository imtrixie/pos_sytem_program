import { Customer, Order, Product } from '../types';
import { daysAgoDateKey, toDateKey } from './format';

export type CustomerSegmentId = 'vip' | 'regular' | 'new' | 'at_risk';

export interface CustomerSegmentMeta {
  id: CustomerSegmentId;
  label: string;
  description: string;
  actionHint: string;
  color: string;
  textClass: string;
  barClass: string;
}

export const CUSTOMER_SEGMENTS: Record<CustomerSegmentId, CustomerSegmentMeta> = {
  vip: {
    id: 'vip',
    label: 'VIP',
    description: 'Chi tiêu cao, mua thường xuyên và mới quay lại gần đây.',
    actionHint: 'Tặng quyền lợi sớm bộ sưu tập mới và ưu đãi tri ân riêng.',
    color: '#0F766E',
    textClass: 'text-[#0F766E]',
    barClass: 'bg-[#0F766E]',
  },
  regular: {
    id: 'regular',
    label: 'Khách thường xuyên',
    description: 'Tần suất mua ổn định, đóng góp doanh thu đều đặn.',
    actionHint: 'Gợi ý phối đồ bán kèm và tích điểm để nâng lên hạng VIP.',
    color: '#2563EB',
    textClass: 'text-[#1D4ED8]',
    barClass: 'bg-[#2563EB]',
  },
  new: {
    id: 'new',
    label: 'Khách mới',
    description: 'Vừa mua lần đầu hoặc chưa phát sinh nhiều hóa đơn.',
    actionHint: 'Gửi lời cảm ơn và mã giảm nhẹ cho đơn thứ hai trong 14 ngày.',
    color: '#D97706',
    textClass: 'text-[#B45309]',
    barClass: 'bg-[#D97706]',
  },
  at_risk: {
    id: 'at_risk',
    label: 'Nguy cơ rời bỏ',
    description: 'Đã lâu chưa quay lại mua hàng so với mặt bằng chung.',
    actionHint: 'Nhắn hỏi thăm kèm ưu đãi nhắc nhớ để kéo khách quay lại.',
    color: '#DC2626',
    textClass: 'text-[#B91C1C]',
    barClass: 'bg-[#DC2626]',
  },
};

export interface CustomerRfmRow {
  customerId: string;
  code: string;
  name: string;
  phone: string;
  recencyDays: number;
  hasOrders: boolean;
  frequency: number;
  monetary: number;
  lastOrderDate: string;
  rScore: number;
  fScore: number;
  mScore: number;
  rfmScore: string;
  clusterIndex: number | null;
  segment: CustomerSegmentId;
}

export interface RfmSegmentSummary {
  meta: CustomerSegmentMeta;
  count: number;
  sharePercent: number;
  totalRevenue: number;
  avgRecency: number;
  avgFrequency: number;
  avgMonetary: number;
}

export interface KMeansDiagnosticPoint {
  k: number;
  inertia: number;
  silhouette: number;
}

export interface RfmAnalysisResult {
  method: 'kmeans' | 'rfm_rules';
  iterations: number;
  rows: CustomerRfmRow[];
  summaries: RfmSegmentSummary[];
  diagnostics: KMeansDiagnosticPoint[];
  activeCustomerCount: number;
  totalRevenue: number;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  if (!Number.isFinite(ms)) return daysAgoDateKey(Math.max(0, -deltaDays));
  const d = new Date(ms + deltaDays * 86_400_000);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function daysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const a = Date.parse(`${olderKey}T00:00:00Z`);
  const b = Date.parse(`${newerKey}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

function assignQuintileScores(values: number[], higherIsBetter: boolean): number[] {
  const n = values.length;
  if (n === 0) return [];
  if (n === 1) return [3];
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const scores = new Array<number>(n).fill(3);

  for (let rank = 0; rank < n; rank++) {
    const pct = rank / (n - 1);
    let score = 1;
    if (pct >= 0.8) score = 5;
    else if (pct >= 0.6) score = 4;
    else if (pct >= 0.4) score = 3;
    else if (pct >= 0.2) score = 2;
    else score = 1;

    scores[indexed[rank].i] = higherIsBetter ? score : 6 - score;
  }
  return scores;
}

function zScoreNormalize(matrix: number[][]): number[][] {
  if (matrix.length === 0) return [];
  const dims = matrix[0].length;
  const means = new Array<number>(dims).fill(0);
  const stds = new Array<number>(dims).fill(0);

  for (const row of matrix) {
    for (let d = 0; d < dims; d++) means[d] += row[d];
  }
  for (let d = 0; d < dims; d++) means[d] /= matrix.length;

  for (const row of matrix) {
    for (let d = 0; d < dims; d++) stds[d] += (row[d] - means[d]) ** 2;
  }
  for (let d = 0; d < dims; d++) {
    const v = Math.sqrt(stds[d] / matrix.length);
    stds[d] = v > 1e-9 ? v : 1;
  }

  return matrix.map((row) => row.map((val, d) => (val - means[d]) / stds[d]));
}

function euclideanSq(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return sum;
}

function runDeterministicKMeans(
  points: number[][],
  k: number,
  maxIterations = 25
): { assignments: number[]; iterations: number; inertia: number } {
  const n = points.length;
  if (n === 0) return { assignments: [], iterations: 0, inertia: 0 };

  // Sort deterministically by composite score (-recency + freq + monetary)
  const sortedIdx = points
    .map((p, idx) => ({ idx, score: p[0] + p[1] + p[2] }))
    .sort((a, b) => a.score - b.score)
    .map((x) => x.idx);

  const centroids: number[][] = [];
  for (let c = 0; c < k; c++) {
    const pos = Math.round((c * (n - 1)) / Math.max(1, k - 1));
    centroids.push([...points[sortedIdx[pos]]]);
  }

  let assignments = new Array<number>(n).fill(0);
  let iterations = 0;

  for (let iter = 1; iter <= maxIterations; iter++) {
    iterations = iter;
    let changed = false;
    const nextAssignments = new Array<number>(n);

    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const d = euclideanSq(points[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      nextAssignments[i] = bestC;
      if (bestC !== assignments[i]) changed = true;
    }

    assignments = nextAssignments;
    if (!changed && iter > 1) break;

    const dims = points[0].length;
    const sums = Array.from({ length: k }, () => new Array<number>(dims).fill(0));
    const counts = new Array<number>(k).fill(0);

    for (let i = 0; i < n; i++) {
      const c = assignments[i];
      counts[c] += 1;
      for (let d = 0; d < dims; d++) sums[c][d] += points[i][d];
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = sums[c].map((s) => s / counts[c]);
      }
    }
  }

  let inertia = 0;
  for (let i = 0; i < n; i++) {
    inertia += euclideanSq(points[i], centroids[assignments[i]]);
  }

  return { assignments, iterations, inertia };
}

function computeSilhouetteScore(points: number[][], assignments: number[], k: number): number {
  const n = points.length;
  if (n < 3 || k < 2) return 0;

  const clusterMembers: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < n; i++) {
    clusterMembers[assignments[i]].push(i);
  }
  const nonEmptyClusters = clusterMembers.filter((m) => m.length > 0).length;
  if (nonEmptyClusters < 2) return 0;

  let totalScore = 0;
  for (let i = 0; i < n; i++) {
    const ci = assignments[i];
    const same = clusterMembers[ci];
    if (same.length <= 1) continue;

    let intraSum = 0;
    for (const j of same) {
      if (j === i) continue;
      intraSum += Math.sqrt(euclideanSq(points[i], points[j]));
    }
    const a = intraSum / (same.length - 1);

    let b = Infinity;
    for (let c = 0; c < k; c++) {
      if (c === ci || clusterMembers[c].length === 0) continue;
      let interSum = 0;
      for (const j of clusterMembers[c]) {
        interSum += Math.sqrt(euclideanSq(points[i], points[j]));
      }
      const meanDist = interSum / clusterMembers[c].length;
      if (meanDist < b) b = meanDist;
    }

    const denom = Math.max(a, b);
    if (denom > 1e-9 && Number.isFinite(denom)) {
      totalScore += (b - a) / denom;
    }
  }

  return Number((totalScore / n).toFixed(3));
}

function computeKMeansDiagnostics(points: number[][]): KMeansDiagnosticPoint[] {
  if (points.length < 6) return [];
  const maxK = Math.min(6, points.length - 1);
  const results: KMeansDiagnosticPoint[] = [];

  for (let k = 2; k <= maxK; k++) {
    const { assignments, inertia } = runDeterministicKMeans(points, k, 25);
    results.push({
      k,
      inertia: Number(inertia.toFixed(2)),
      silhouette: computeSilhouetteScore(points, assignments, k),
    });
  }
  return results;
}

function classifyByRfmRules(
  row: { recencyDays: number; frequency: number; monetary: number; hasOrders: boolean },
  rScore: number,
  fScore: number,
  mScore: number
): CustomerSegmentId {
  if (!row.hasOrders) return 'new';
  if (rScore >= 4 && (fScore >= 4 || mScore >= 4)) return 'vip';
  if (row.recencyDays >= 30 || (rScore <= 2 && row.recencyDays >= 7)) return 'at_risk';
  if (row.frequency <= 1 && row.recencyDays <= 14) return 'new';
  return 'regular';
}

export function computeRfmSegmentation(
  customers: Customer[],
  orders: Order[],
  referenceDateKey: string = toDateKey(new Date())
): RfmAnalysisResult {
  const completedOrders = orders.filter((o) => o.status === 'completed');

  const aggMap = new Map<
    string,
    {
      customerId: string;
      code: string;
      name: string;
      phone: string;
      frequency: number;
      monetary: number;
      lastOrderDate: string;
      hasOrders: boolean;
    }
  >();

  for (const c of customers) {
    aggMap.set(c.id, {
      customerId: c.id,
      code: c.code,
      name: c.name,
      phone: c.phone,
      frequency: 0,
      monetary: 0,
      lastOrderDate: '',
      hasOrders: false,
    });
  }

  for (const o of completedOrders) {
    if (!o.customerId) continue;
    const prev = aggMap.get(o.customerId) || {
      customerId: o.customerId,
      code: 'KH-OLD',
      name: o.customerName,
      phone: o.customerPhone,
      frequency: 0,
      monetary: 0,
      lastOrderDate: '',
      hasOrders: false,
    };
    prev.frequency += 1;
    prev.monetary += o.totalAmount;
    prev.hasOrders = true;
    if (!prev.lastOrderDate || o.orderDate > prev.lastOrderDate) {
      prev.lastOrderDate = o.orderDate;
    }
    aggMap.set(o.customerId, prev);
  }

  const allEntries = Array.from(aggMap.values());
  const activeEntries = allEntries.filter((e) => e.hasOrders);

  const rValues = activeEntries.map((e) => daysBetweenDateKeys(e.lastOrderDate, referenceDateKey));
  const fValues = activeEntries.map((e) => e.frequency);
  const mValues = activeEntries.map((e) => e.monetary);

  const rScores = assignQuintileScores(rValues, false);
  const fScores = assignQuintileScores(fValues, true);
  const mScores = assignQuintileScores(mValues, true);

  const useKMeans = activeEntries.length >= 4;
  let method: 'kmeans' | 'rfm_rules' = 'rfm_rules';
  let iterations = 0;
  let clusterAssignments: number[] = [];
  let diagnostics: KMeansDiagnosticPoint[] = [];
  let clusterToSegment = new Map<number, CustomerSegmentId>();

  if (useKMeans) {
    method = 'kmeans';
    // Features: [-recency, log1p(frequency), log1p(monetary)]
    const rawMatrix = activeEntries.map((e, i) => [
      -rValues[i],
      Math.log1p(e.frequency),
      Math.log1p(e.monetary),
    ]);
    const normalized = zScoreNormalize(rawMatrix);
    diagnostics = computeKMeansDiagnostics(normalized);
    const result = runDeterministicKMeans(normalized, 4, 25);
    clusterAssignments = result.assignments;
    iterations = result.iterations;

    // Build cluster centroids in raw domain to map to meaningful retail segments
    const clusterStats = Array.from({ length: 4 }, (_, clusterId) => {
      const idxs = clusterAssignments
        .map((c, idx) => (c === clusterId ? idx : -1))
        .filter((i) => i >= 0);
      if (idxs.length === 0) {
        return { clusterId, count: 0, avgR: 0, avgF: 0, avgM: 0, valueScore: -Infinity };
      }
      const avgR = idxs.reduce((s, i) => s + rValues[i], 0) / idxs.length;
      const avgF = idxs.reduce((s, i) => s + fValues[i], 0) / idxs.length;
      const avgM = idxs.reduce((s, i) => s + mValues[i], 0) / idxs.length;
      const avgNormValue =
        idxs.reduce((s, i) => s + normalized[i][1] + normalized[i][2], 0) / idxs.length;
      return { clusterId, count: idxs.length, avgR, avgF, avgM, valueScore: avgNormValue };
    }).filter((c) => c.count > 0);

    const remaining = new Set(clusterStats.map((c) => c.clusterId));

    // 1. Highest combined frequency + monetary -> VIP
    const vipCluster = [...clusterStats].sort((a, b) => b.valueScore - a.valueScore)[0];
    if (vipCluster) {
      clusterToSegment.set(vipCluster.clusterId, 'vip');
      remaining.delete(vipCluster.clusterId);
    }

    // 2. Among remaining, highest recencyDays (longest absent) -> At risk
    const remAfterVip = clusterStats.filter((c) => remaining.has(c.clusterId));
    const atRiskCluster = [...remAfterVip].sort((a, b) => b.avgR - a.avgR)[0];
    if (atRiskCluster) {
      clusterToSegment.set(atRiskCluster.clusterId, 'at_risk');
      remaining.delete(atRiskCluster.clusterId);
    }

    // 3. Among remaining, highest frequency/monetary -> Regular
    const remAfterRisk = clusterStats.filter((c) => remaining.has(c.clusterId));
    const regularCluster = [...remAfterRisk].sort((a, b) => b.valueScore - a.valueScore)[0];
    if (regularCluster) {
      clusterToSegment.set(regularCluster.clusterId, 'regular');
      remaining.delete(regularCluster.clusterId);
    }

    // 4. Last remaining -> New
    for (const cid of remaining) {
      clusterToSegment.set(cid, 'new');
    }
  }

  const rows: CustomerRfmRow[] = [];
  const activeIdToRowIdx = new Map<string, number>();
  activeEntries.forEach((e, i) => activeIdToRowIdx.set(e.customerId, i));

  for (const e of allEntries) {
    const activeIdx = activeIdToRowIdx.get(e.customerId);
    if (activeIdx === undefined) {
      rows.push({
        customerId: e.customerId,
        code: e.code,
        name: e.name,
        phone: e.phone,
        recencyDays: 0,
        hasOrders: false,
        frequency: 0,
        monetary: 0,
        lastOrderDate: '',
        rScore: 0,
        fScore: 0,
        mScore: 0,
        rfmScore: '—',
        clusterIndex: null,
        segment: 'new',
      });
      continue;
    }

    const rDays = rValues[activeIdx];
    const rScore = rScores[activeIdx];
    const fScore = fScores[activeIdx];
    const mScore = mScores[activeIdx];
    const clusterIdx = useKMeans ? clusterAssignments[activeIdx] : null;
    const segment =
      useKMeans && clusterIdx !== null
        ? clusterToSegment.get(clusterIdx) || 'regular'
        : classifyByRfmRules(
            { recencyDays: rDays, frequency: e.frequency, monetary: e.monetary, hasOrders: true },
            rScore,
            fScore,
            mScore
          );

    rows.push({
      customerId: e.customerId,
      code: e.code,
      name: e.name,
      phone: e.phone,
      recencyDays: rDays,
      hasOrders: true,
      frequency: e.frequency,
      monetary: e.monetary,
      lastOrderDate: e.lastOrderDate,
      rScore,
      fScore,
      mScore,
      rfmScore: `${rScore}${fScore}${mScore}`,
      clusterIndex: clusterIdx,
      segment,
    });
  }

  const segmentOrder: Record<CustomerSegmentId, number> = {
    vip: 0,
    regular: 1,
    new: 2,
    at_risk: 3,
  };
  rows.sort((a, b) => {
    const diff = segmentOrder[a.segment] - segmentOrder[b.segment];
    if (diff !== 0) return diff;
    return b.monetary - a.monetary;
  });

  const totalRevenue = rows.reduce((s, r) => s + r.monetary, 0);
  const totalCount = Math.max(1, rows.length);

  const summaries: RfmSegmentSummary[] = (
    ['vip', 'regular', 'new', 'at_risk'] as CustomerSegmentId[]
  ).map((segId) => {
    const list = rows.filter((r) => r.segment === segId);
    const activeList = list.filter((r) => r.hasOrders);
    const segRev = list.reduce((s, r) => s + r.monetary, 0);
    return {
      meta: CUSTOMER_SEGMENTS[segId],
      count: list.length,
      sharePercent: Math.round((list.length / totalCount) * 100),
      totalRevenue: segRev,
      avgRecency:
        activeList.length > 0
          ? Math.round(activeList.reduce((s, r) => s + r.recencyDays, 0) / activeList.length)
          : 0,
      avgFrequency:
        activeList.length > 0
          ? Number(
              (activeList.reduce((s, r) => s + r.frequency, 0) / activeList.length).toFixed(1)
            )
          : 0,
      avgMonetary:
        activeList.length > 0 ? Math.round(segRev / activeList.length) : 0,
    };
  });

  return {
    method,
    iterations,
    rows,
    summaries,
    diagnostics,
    activeCustomerCount: activeEntries.length,
    totalRevenue,
  };
}

export type StockRiskLevel = 'critical' | 'warning' | 'healthy' | 'slow';
export type DemandTrend = 'up' | 'stable' | 'down';

export interface DemandForecastRow {
  product: Product;
  soldInWindow: number;
  recentSold: number;
  earlierSold: number;
  avgDailySales: number;
  weightedDailySales: number;
  trend: DemandTrend;
  daysUntilStockout: number | null;
  reorderPoint: number;
  targetStock: number;
  suggestedReorderQty: number;
  estimatedReorderCost: number;
  risk: StockRiskLevel;
}

export interface DemandForecastSummary {
  criticalCount: number;
  warningCount: number;
  healthyCount: number;
  slowCount: number;
  totalSuggestedUnits: number;
  totalEstimatedBudget: number;
}

export function computeDemandForecast(
  products: Product[],
  orders: Order[],
  params: {
    lookbackDays: number;
    targetCoverageDays: number;
    safetyDays: number;
    leadTimeDays?: number;
    referenceDateKey?: string;
  }
): { rows: DemandForecastRow[]; summary: DemandForecastSummary } {
  const {
    lookbackDays,
    targetCoverageDays,
    safetyDays,
    leadTimeDays = 3,
    referenceDateKey,
  } = params;
  const effectiveRef = referenceDateKey || toDateKey(new Date());
  const cutoffDate = shiftDateKey(effectiveRef, -(Math.max(1, lookbackDays) - 1));
  const halfDays = Math.max(1, Math.floor(lookbackDays / 2));
  const midCutoff = shiftDateKey(effectiveRef, -(halfDays - 1));
  const olderDays = Math.max(1, lookbackDays - halfDays);

  const completedInWindow = orders.filter(
    (o) =>
      o.status === 'completed' &&
      o.orderDate >= cutoffDate &&
      o.orderDate <= effectiveRef
  );

  const salesByProduct = new Map<string, { total: number; recent: number; earlier: number }>();

  for (const o of completedInWindow) {
    const isRecent = o.orderDate >= midCutoff;
    for (const item of o.items) {
      const prev = salesByProduct.get(item.productId) || { total: 0, recent: 0, earlier: 0 };
      prev.total += item.quantity;
      if (isRecent) prev.recent += item.quantity;
      else prev.earlier += item.quantity;
      salesByProduct.set(item.productId, prev);
    }
  }

  const rows: DemandForecastRow[] = products
    .filter((p) => p.active)
    .map((product) => {
      const s = salesByProduct.get(product.id) || { total: 0, recent: 0, earlier: 0 };
      const avgDailySales = s.total / lookbackDays;
      const recentRate = s.recent / halfDays;
      const earlierRate = s.earlier / olderDays;

      // Weighted velocity favors recent momentum (60% recent rate, 40% earlier rate when both exist)
      const weightedDailySales =
        s.total === 0 ? 0 : Math.max(0.01, recentRate * 0.6 + earlierRate * 0.4);

      let trend: DemandTrend = 'stable';
      if (recentRate > earlierRate * 1.2 && s.recent >= 1) trend = 'up';
      else if (earlierRate > 0 && recentRate < earlierRate * 0.7) trend = 'down';

      const daysUntilStockout =
        weightedDailySales > 0 ? Math.max(0, product.stock / weightedDailySales) : null;

      const reorderPoint =
        weightedDailySales > 0
          ? Math.ceil(weightedDailySales * (leadTimeDays + safetyDays))
          : product.lowStockThreshold;

      const targetStock =
        weightedDailySales > 0
          ? Math.ceil(weightedDailySales * (targetCoverageDays + safetyDays))
          : Math.max(product.lowStockThreshold * 2, 0);

      let risk: StockRiskLevel = 'healthy';
      if (product.stock <= 0 || (daysUntilStockout !== null && daysUntilStockout <= 7)) {
        risk = 'critical';
      } else if (
        (daysUntilStockout !== null && daysUntilStockout <= 14) ||
        product.stock <= product.lowStockThreshold
      ) {
        risk = 'warning';
      } else if (s.total === 0) {
        risk = 'slow';
      }

      const needsReorder =
        risk === 'critical' || risk === 'warning' || product.stock <= reorderPoint;
      const suggestedReorderQty =
        needsReorder && targetStock > product.stock ? targetStock - product.stock : 0;

      return {
        product,
        soldInWindow: s.total,
        recentSold: s.recent,
        earlierSold: s.earlier,
        avgDailySales,
        weightedDailySales,
        trend,
        daysUntilStockout,
        reorderPoint,
        targetStock,
        suggestedReorderQty,
        estimatedReorderCost: suggestedReorderQty * product.costPrice,
        risk,
      };
    });

  const riskOrder: Record<StockRiskLevel, number> = {
    critical: 0,
    warning: 1,
    healthy: 2,
    slow: 3,
  };

  rows.sort((a, b) => {
    const rDiff = riskOrder[a.risk] - riskOrder[b.risk];
    if (rDiff !== 0) return rDiff;
    const da = a.daysUntilStockout ?? 9999;
    const db = b.daysUntilStockout ?? 9999;
    return da - db;
  });

  const summary: DemandForecastSummary = {
    criticalCount: rows.filter((r) => r.risk === 'critical').length,
    warningCount: rows.filter((r) => r.risk === 'warning').length,
    healthyCount: rows.filter((r) => r.risk === 'healthy').length,
    slowCount: rows.filter((r) => r.risk === 'slow').length,
    totalSuggestedUnits: rows.reduce((sum, r) => sum + r.suggestedReorderQty, 0),
    totalEstimatedBudget: rows.reduce((sum, r) => sum + r.estimatedReorderCost, 0),
  };

  return { rows, summary };
}

/* ============================================================
 * TIME-SERIES REVENUE FORECASTING (80/20 Train / Test Evaluation)
 * ============================================================ */

export type TimeSeriesModelId = 'ma7' | 'ses' | 'ols_seasonal';

export interface TimeSeriesModelMetric {
  id: TimeSeriesModelId;
  name: string;
  shortName: string;
  description: string;
  mae: number;
  rmse: number;
  mape: number | null;
  paramsLabel: string;
  isBest: boolean;
}

export interface RevenueForecastPoint {
  dateKey: string;
  actual: number | null;
  testPredicted: number | null;
  forecast: number | null;
  forecastRange: [number, number] | null;
  phase: 'train' | 'test' | 'future';
}

export interface RevenueTimeSeriesResult {
  sufficient: boolean;
  totalDays: number;
  trainDays: number;
  testDays: number;
  horizonDays: number;
  splitDateKey: string;
  bestModelId: TimeSeriesModelId;
  bestModelName: string;
  metrics: TimeSeriesModelMetric[];
  points: RevenueForecastPoint[];
  totalForecastRevenue: number;
  avgDailyActual: number;
  avgDailyForecast: number;
  nonZeroTestDays: number;
}

function computeErrors(actuals: number[], preds: number[]): {
  mae: number;
  rmse: number;
  mape: number | null;
  nonZeroCount: number;
} {
  const n = Math.min(actuals.length, preds.length);
  if (n === 0) return { mae: 0, rmse: 0, mape: null, nonZeroCount: 0 };

  let absSum = 0;
  let sqSum = 0;
  let apeSum = 0;
  let nonZeroCount = 0;

  for (let i = 0; i < n; i++) {
    const err = actuals[i] - preds[i];
    absSum += Math.abs(err);
    sqSum += err * err;
    if (actuals[i] > 0) {
      apeSum += Math.abs(err) / actuals[i];
      nonZeroCount++;
    }
  }

  return {
    mae: Math.round(absSum / n),
    rmse: Math.round(Math.sqrt(sqSum / n)),
    mape: nonZeroCount > 0 ? Number(((apeSum / nonZeroCount) * 100).toFixed(1)) : null,
    nonZeroCount,
  };
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    const tmp = M[col];
    M[col] = M[pivot];
    M[pivot] = tmp;

    const diag = Math.abs(M[col][col]) > 1e-12 ? M[col][col] : 1e-12;
    for (let j = col; j <= n; j++) M[col][j] /= diag;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

function dayOfWeekUtc(dateKey: string): number {
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  return Number.isFinite(ms) ? new Date(ms).getUTCDay() : 0;
}

function buildOlsFeatures(tIndex: number, dateKey: string, totalScale: number): number[] {
  const dow = dayOfWeekUtc(dateKey);
  const feat = [1, tIndex / Math.max(1, totalScale), 0, 0, 0, 0, 0, 0];
  if (dow >= 1 && dow <= 6) feat[1 + dow] = 1;
  return feat;
}

function fitRidgeSeasonalOls(
  trainValues: number[],
  trainDates: string[],
  startOffset: number,
  totalScale: number,
  lambda = 1.0
): number[] {
  const d = 8;
  const XtX = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  const Xty = new Array<number>(d).fill(0);

  for (let i = 0; i < trainValues.length; i++) {
    const x = buildOlsFeatures(startOffset + i, trainDates[i], totalScale);
    const y = trainValues[i];
    for (let r = 0; r < d; r++) {
      Xty[r] += x[r] * y;
      for (let c = 0; c < d; c++) {
        XtX[r][c] += x[r] * x[c];
      }
    }
  }

  // Do not penalize intercept
  for (let r = 1; r < d; r++) {
    XtX[r][r] += lambda;
  }

  return solveLinearSystem(XtX, Xty);
}

function predictRidgeSeasonalOls(
  weights: number[],
  dates: string[],
  startOffset: number,
  totalScale: number
): number[] {
  return dates.map((dk, idx) => {
    const x = buildOlsFeatures(startOffset + idx, dk, totalScale);
    let pred = 0;
    for (let i = 0; i < weights.length; i++) pred += weights[i] * x[i];
    return Math.max(0, Math.round(pred));
  });
}

function fitSimpleExponentialSmoothing(values: number[]): { alpha: number; level: number } {
  const candidates = [0.05, 0.1, 0.15, 0.25, 0.35, 0.5, 0.65, 0.8];
  let bestAlpha = 0.2;
  let bestMse = Infinity;
  let bestLevel = values[values.length - 1] ?? 0;

  for (const alpha of candidates) {
    let level = values[0] ?? 0;
    let sqErr = 0;
    let count = 0;
    for (let i = 1; i < values.length; i++) {
      const err = values[i] - level;
      sqErr += err * err;
      count++;
      level = alpha * values[i] + (1 - alpha) * level;
    }
    const mse = count > 0 ? sqErr / count : Infinity;
    if (mse < bestMse) {
      bestMse = mse;
      bestAlpha = alpha;
      bestLevel = level;
    }
  }

  return { alpha: bestAlpha, level: bestLevel };
}

export function computeRevenueTimeSeriesForecast(
  orders: Order[],
  horizonDays = 30
): RevenueTimeSeriesResult {
  const completed = orders.filter((o) => o.status === 'completed' && o.orderDate);
  if (completed.length === 0) {
    return {
      sufficient: false,
      totalDays: 0,
      trainDays: 0,
      testDays: 0,
      horizonDays,
      splitDateKey: '',
      bestModelId: 'ma7',
      bestModelName: 'Trung bình trượt 7 ngày',
      metrics: [],
      points: [],
      totalForecastRevenue: 0,
      avgDailyActual: 0,
      avgDailyForecast: 0,
      nonZeroTestDays: 0,
    };
  }

  const dailyMap = new Map<string, number>();
  let minDate = completed[0].orderDate;
  let maxDate = completed[0].orderDate;

  for (const o of completed) {
    if (o.orderDate < minDate) minDate = o.orderDate;
    if (o.orderDate > maxDate) maxDate = o.orderDate;
    dailyMap.set(o.orderDate, (dailyMap.get(o.orderDate) || 0) + o.totalAmount);
  }

  const totalDays = daysBetweenDateKeys(minDate, maxDate) + 1;
  if (totalDays < 21) {
    return {
      sufficient: false,
      totalDays,
      trainDays: 0,
      testDays: 0,
      horizonDays,
      splitDateKey: '',
      bestModelId: 'ma7',
      bestModelName: 'Trung bình trượt 7 ngày',
      metrics: [],
      points: [],
      totalForecastRevenue: 0,
      avgDailyActual: 0,
      avgDailyForecast: 0,
      nonZeroTestDays: 0,
    };
  }

  const dates: string[] = [];
  const values: number[] = [];
  for (let i = 0; i < totalDays; i++) {
    const dk = shiftDateKey(minDate, i);
    dates.push(dk);
    values.push(Math.round(dailyMap.get(dk) || 0));
  }

  const testDays = Math.max(7, Math.round(totalDays * 0.2));
  const trainDays = totalDays - testDays;

  const trainDates = dates.slice(0, trainDays);
  const trainValues = values.slice(0, trainDays);
  const testDates = dates.slice(trainDays);
  const testValues = values.slice(trainDays);

  // 1. Moving Average (7-day window) baseline
  const maWindow = trainValues.slice(-7);
  const maLevel = Math.max(
    0,
    Math.round(maWindow.reduce((s, v) => s + v, 0) / Math.max(1, maWindow.length))
  );
  const predMaTest = new Array<number>(testDays).fill(maLevel);
  const errMa = computeErrors(testValues, predMaTest);

  // 2. Simple Exponential Smoothing (alpha tuned on train)
  const sesFit = fitSimpleExponentialSmoothing(trainValues);
  const predSesTest = new Array<number>(testDays).fill(Math.max(0, Math.round(sesFit.level)));
  const errSes = computeErrors(testValues, predSesTest);

  // 3. Ridge OLS Linear Trend + Day-of-Week Seasonality
  const olsWeights = fitRidgeSeasonalOls(trainValues, trainDates, 0, totalDays, 1.0);
  const predOlsTest = predictRidgeSeasonalOls(olsWeights, testDates, trainDays, totalDays);
  const errOls = computeErrors(testValues, predOlsTest);

  const rawMetrics: Omit<TimeSeriesModelMetric, 'isBest'>[] = [
    {
      id: 'ma7',
      name: 'Trung bình trượt 7 ngày',
      shortName: 'MA-7',
      description: 'Baseline lấy trung bình 7 ngày cuối tập Train.',
      mae: errMa.mae,
      rmse: errMa.rmse,
      mape: errMa.mape,
      paramsLabel: 'cửa sổ = 7 ngày',
    },
    {
      id: 'ses',
      name: 'San bằng mũ đơn (SES)',
      shortName: 'SES',
      description: 'Ưu tiên dữ liệu gần nhất bằng hệ số α tự chọn trên Train.',
      mae: errSes.mae,
      rmse: errSes.rmse,
      mape: errSes.mape,
      paramsLabel: `α = ${sesFit.alpha.toFixed(2)}`,
    },
    {
      id: 'ols_seasonal',
      name: 'Hồi quy tuyến tính + Mùa vụ thứ',
      shortName: 'Ridge OLS',
      description: 'Học đồng thời xu hướng dài hạn và chu kỳ thứ 2–CN.',
      mae: errOls.mae,
      rmse: errOls.rmse,
      mape: errOls.mape,
      paramsLabel: 'λ = 1.0 · 8 biến',
    },
  ];

  const sortedByRmse = [...rawMetrics].sort((a, b) => a.rmse - b.rmse);
  const bestModelId = sortedByRmse[0].id;
  const bestModelName = sortedByRmse[0].name;

  const metrics: TimeSeriesModelMetric[] = rawMetrics.map((m) => ({
    ...m,
    isBest: m.id === bestModelId,
  }));

  const bestTestPreds =
    bestModelId === 'ols_seasonal'
      ? predOlsTest
      : bestModelId === 'ses'
        ? predSesTest
        : predMaTest;

  // Residual std on held-out Test set for ~80% interval band (±1.28 * σ)
  const residuals = testValues.map((actual, i) => actual - bestTestPreds[i]);
  const resVar = residuals.reduce((s, r) => s + r * r, 0) / Math.max(1, residuals.length);
  const residualStd = Math.sqrt(resVar);

  // Refit best model on 100% history for future forecast
  const futureDates: string[] = [];
  for (let i = 1; i <= horizonDays; i++) {
    futureDates.push(shiftDateKey(maxDate, i));
  }

  let futurePreds: number[];
  if (bestModelId === 'ols_seasonal') {
    const fullWeights = fitRidgeSeasonalOls(values, dates, 0, totalDays, 1.0);
    futurePreds = predictRidgeSeasonalOls(fullWeights, futureDates, totalDays, totalDays);
  } else if (bestModelId === 'ses') {
    const fullSes = fitSimpleExponentialSmoothing(values);
    futurePreds = new Array<number>(horizonDays).fill(Math.max(0, Math.round(fullSes.level)));
  } else {
    const tail = values.slice(-7);
    const fullMa = Math.max(0, Math.round(tail.reduce((s, v) => s + v, 0) / Math.max(1, tail.length)));
    futurePreds = new Array<number>(horizonDays).fill(fullMa);
  }

  const points: RevenueForecastPoint[] = [];
  for (let i = 0; i < totalDays; i++) {
    const isTest = i >= trainDays;
    points.push({
      dateKey: dates[i],
      actual: values[i],
      testPredicted: isTest ? bestTestPreds[i - trainDays] : null,
      forecast: null,
      forecastRange: null,
      phase: isTest ? 'test' : 'train',
    });
  }

  for (let i = 0; i < horizonDays; i++) {
    const center = futurePreds[i];
    const band = Math.round(1.28 * residualStd);
    points.push({
      dateKey: futureDates[i],
      actual: null,
      testPredicted: null,
      forecast: center,
      forecastRange: [Math.max(0, center - band), center + band],
      phase: 'future',
    });
  }

  const totalForecastRevenue = futurePreds.reduce((s, v) => s + v, 0);
  const avgDailyActual = Math.round(values.reduce((s, v) => s + v, 0) / totalDays);
  const avgDailyForecast = Math.round(totalForecastRevenue / Math.max(1, horizonDays));

  return {
    sufficient: true,
    totalDays,
    trainDays,
    testDays,
    horizonDays,
    splitDateKey: dates[trainDays],
    bestModelId,
    bestModelName,
    metrics,
    points,
    totalForecastRevenue,
    avgDailyActual,
    avgDailyForecast,
    nonZeroTestDays: errOls.nonZeroCount,
  };
}
