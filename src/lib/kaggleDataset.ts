import { Customer, Order, OrderItem, PaymentMethod, Product } from '../types';

export const KAGGLE_CSV_URL = '/assets/aistudio/Fashion_Retail_Sales_cdb730a6.csv';
export const DEFAULT_USD_TO_VND = 25_000;
export const OUTLIER_THRESHOLD_USD = 2_000;

export interface KaggleCleaningReport {
  sourceName: string;
  totalRows: number;
  validRows: number;
  droppedMissingAmount: number;
  droppedInvalidDate: number;
  outlierRowsTotal: number;
  outliersExcluded: number;
  uniqueCustomers: number;
  uniqueItems: number;
  minDate: string;
  maxDate: string;
  avgRating: number | null;
  ratingCount: number;
  medianAmountUsd: number;
  maxAmountUsd: number;
  usdToVndRate: number;
  paymentCounts: {
    card: number;
    cash: number;
  };
}

export interface KaggleParsedDataset {
  products: Product[];
  customers: Customer[];
  orders: Order[];
  report: KaggleCleaningReport;
  referenceDateKey: string;
}

interface RawParsedRow {
  customerRef: string;
  itemName: string;
  amountUsd: number;
  dateKey: string;
  rating: number | null;
  paymentMethod: PaymentMethod;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseDdMmYyyy(raw: string): string | null {
  const parts = raw.trim().split(/[-/]/);
  if (parts.length !== 3) return null;

  let day = Number(parts[0]);
  let month = Number(parts[1]);
  let year = Number(parts[2]);

  // Support YYYY-MM-DD uploads as well
  if (parts[0].length === 4) {
    year = Number(parts[0]);
    month = Number(parts[1]);
    day = Number(parts[2]);
  }

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1990 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function inferCategory(itemName: string): string {
  const lower = itemName.toLowerCase();
  if (/coat|jacket|blazer|hoodie|cardigan|poncho|sweater|vest/.test(lower)) return 'Áo khoác';
  if (/shirt|top|blouse|tunic|camisole|onesie|romper|pajama|dress|jumpsuit/.test(lower)) {
    return 'Áo / Đầm';
  }
  if (/jeans|trousers|pants|shorts|leggings|skirt/.test(lower)) return 'Quần / Váy';
  if (/shoe|boot|sneaker|sandal|loafer|slipper|flip-flop|heel/.test(lower)) return 'Giày dép';
  return 'Phụ kiện';
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeItemCode(name: string, index: number): string {
  const clean = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 8);
  return `KG-${clean || 'ITEM'}-${String(index + 1).padStart(2, '0')}`;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function daysBetween(olderKey: string, newerKey: string): number {
  const a = Date.parse(`${olderKey}T00:00:00Z`);
  const b = Date.parse(`${newerKey}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function parseFashionRetailCsv(
  csvText: string,
  options?: {
    sourceName?: string;
    excludeOutliers?: boolean;
    outlierThresholdUsd?: number;
    usdToVndRate?: number;
  }
): KaggleParsedDataset {
  const sourceName = options?.sourceName || 'Fashion_Retail_Sales.csv';
  const excludeOutliers = options?.excludeOutliers ?? false;
  const outlierThresholdUsd = options?.outlierThresholdUsd ?? OUTLIER_THRESHOLD_USD;
  const usdToVndRate = options?.usdToVndRate ?? DEFAULT_USD_TO_VND;

  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('File CSV không có đủ dữ liệu giao dịch.');
  }

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxCustomer = header.findIndex((h) => h.includes('customer'));
  const idxItem = header.findIndex((h) => h.includes('item') || h.includes('product'));
  const idxAmount = header.findIndex((h) => h.includes('amount') || h.includes('price') || h.includes('total'));
  const idxDate = header.findIndex((h) => h.includes('date'));
  const idxRating = header.findIndex((h) => h.includes('rating'));
  const idxPayment = header.findIndex((h) => h.includes('payment'));

  if (idxCustomer < 0 || idxItem < 0 || idxAmount < 0 || idxDate < 0) {
    throw new Error(
      'File CSV cần có các cột: Customer Reference ID, Item Purchased, Purchase Amount (USD), Date Purchase.'
    );
  }

  let totalRows = 0;
  let droppedMissingAmount = 0;
  let droppedInvalidDate = 0;
  let outlierRowsTotal = 0;
  let outliersExcluded = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let cardCount = 0;
  let cashCount = 0;

  const validRows: RawParsedRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    if (cells.length < 4) continue;
    totalRows++;

    const rawAmount = cells[idxAmount];
    const amountUsd = rawAmount === '' ? NaN : Number(rawAmount);
    if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
      droppedMissingAmount++;
      continue;
    }

    const dateKey = parseDdMmYyyy(cells[idxDate] || '');
    if (!dateKey) {
      droppedInvalidDate++;
      continue;
    }

    const isOutlier = amountUsd >= outlierThresholdUsd;
    if (isOutlier) outlierRowsTotal++;
    if (excludeOutliers && isOutlier) {
      outliersExcluded++;
      continue;
    }

    const rawRating = idxRating >= 0 ? cells[idxRating] : '';
    const ratingVal = rawRating === '' ? null : Number(rawRating);
    const rating =
      ratingVal !== null && Number.isFinite(ratingVal) && ratingVal >= 0 && ratingVal <= 5
        ? ratingVal
        : null;
    if (rating !== null) {
      ratingSum += rating;
      ratingCount++;
    }

    const paymentRaw = idxPayment >= 0 ? (cells[idxPayment] || '').toLowerCase() : '';
    const paymentMethod: PaymentMethod = paymentRaw.includes('cash') ? 'cash' : 'card';
    if (paymentMethod === 'cash') cashCount++;
    else cardCount++;

    validRows.push({
      customerRef: (cells[idxCustomer] || 'UNKNOWN').trim(),
      itemName: (cells[idxItem] || 'Unnamed Item').trim(),
      amountUsd,
      dateKey,
      rating,
      paymentMethod,
    });
  }

  if (validRows.length === 0) {
    throw new Error('Không tìm thấy giao dịch hợp lệ nào sau khi làm sạch dữ liệu.');
  }

  let minDate = validRows[0].dateKey;
  let maxDate = validRows[0].dateKey;
  const amountList: number[] = [];

  const customerStats = new Map<string, { totalSpent: number; orderCount: number }>();
  const itemStats = new Map<
    string,
    { pricesUsd: number[]; totalSold: number; recent30Sold: number; ratings: number[] }
  >();

  for (const row of validRows) {
    if (row.dateKey < minDate) minDate = row.dateKey;
    if (row.dateKey > maxDate) maxDate = row.dateKey;
    amountList.push(row.amountUsd);
  }

  for (const row of validRows) {
    const c = customerStats.get(row.customerRef) || { totalSpent: 0, orderCount: 0 };
    c.totalSpent += Math.round(row.amountUsd * usdToVndRate);
    c.orderCount += 1;
    customerStats.set(row.customerRef, c);

    const item = itemStats.get(row.itemName) || {
      pricesUsd: [],
      totalSold: 0,
      recent30Sold: 0,
      ratings: [],
    };
    item.pricesUsd.push(row.amountUsd);
    item.totalSold += 1;
    if (daysBetween(row.dateKey, maxDate) < 30) {
      item.recent30Sold += 1;
    }
    if (row.rating !== null) item.ratings.push(row.rating);
    itemStats.set(row.itemName, item);
  }

  // Deterministic products with realistic simulated stock relative to 30-day velocity
  const sortedItemNames = Array.from(itemStats.keys()).sort((a, b) => a.localeCompare(b));
  const productByName = new Map<string, Product>();

  const products: Product[] = sortedItemNames.map((name, idx) => {
    const stat = itemStats.get(name)!;
    const medianPriceUsd = median(stat.pricesUsd);
    const salePrice = Math.max(25_000, Math.round((medianPriceUsd * usdToVndRate) / 1_000) * 1_000);
    const costPrice = Math.round((salePrice * 0.55) / 1_000) * 1_000;
    const dailyRate = Math.max(0.05, stat.recent30Sold / 30);

    // Deterministic spread of coverage days (2..26 days) so demo shows critical/warning/healthy mix
    const seedBucket = hashSeed(name) % 10;
    const targetDays =
      seedBucket <= 2 ? 3 + seedBucket : seedBucket <= 5 ? 9 + (seedBucket - 3) * 2 : 18 + (seedBucket - 6) * 4;
    const stock = stat.recent30Sold === 0 ? 4 + (seedBucket % 5) : Math.max(0, Math.round(dailyRate * targetDays));
    const lowStockThreshold = Math.max(3, Math.ceil(dailyRate * 7));

    const product: Product = {
      id: `kg-prod-${idx + 1}`,
      ownerId: 'kaggle-demo',
      code: makeItemCode(name, idx),
      name,
      category: inferCategory(name),
      size: 'Free',
      color: 'Mix',
      costPrice,
      salePrice,
      stock,
      lowStockThreshold,
      imageUrl: '',
      active: true,
    };
    productByName.set(name, product);
    return product;
  });

  const sortedCustomerRefs = Array.from(customerStats.keys()).sort((a, b) => a.localeCompare(b));
  const customers: Customer[] = sortedCustomerRefs.map((ref) => {
    const stat = customerStats.get(ref)!;
    return {
      id: `kg-cust-${ref}`,
      ownerId: 'kaggle-demo',
      code: `KH-${ref}`,
      name: `Khách hàng #${ref}`,
      phone: '',
      email: '',
      note: 'Nguồn: Kaggle Fashion Retail Sales',
      totalSpent: stat.totalSpent,
      orderCount: stat.orderCount,
    };
  });

  const orders: Order[] = validRows.map((row, idx) => {
    const product = productByName.get(row.itemName)!;
    const totalAmount = Math.round(row.amountUsd * usdToVndRate);
    const totalCost = Math.round(product.costPrice);
    const lineItem: OrderItem = {
      productId: product.id,
      code: product.code,
      name: product.name,
      size: product.size,
      color: product.color,
      category: product.category,
      costPrice: totalCost,
      salePrice: totalAmount,
      quantity: 1,
      lineTotal: totalAmount,
    };

    return {
      id: `kg-ord-${idx + 1}`,
      ownerId: 'kaggle-demo',
      orderNumber: `KG-${row.dateKey.replace(/-/g, '')}-${String(idx + 1).padStart(4, '0')}`,
      customerId: `kg-cust-${row.customerRef}`,
      customerName: `Khách hàng #${row.customerRef}`,
      customerPhone: '',
      items: [lineItem],
      itemCount: 1,
      subtotal: totalAmount,
      discountType: 'amount',
      discountValue: 0,
      discountAmount: 0,
      totalAmount,
      totalCost,
      profit: totalAmount - totalCost,
      paymentMethod: row.paymentMethod,
      cashReceived: totalAmount,
      changeAmount: 0,
      status: 'completed',
      note: row.rating !== null ? `Đánh giá: ${row.rating.toFixed(1)}/5` : '',
      orderDate: row.dateKey,
    };
  });

  const maxAmountUsd = amountList.reduce((m, v) => (v > m ? v : m), 0);

  return {
    products,
    customers,
    orders,
    referenceDateKey: maxDate,
    report: {
      sourceName,
      totalRows,
      validRows: validRows.length,
      droppedMissingAmount,
      droppedInvalidDate,
      outlierRowsTotal,
      outliersExcluded,
      uniqueCustomers: customers.length,
      uniqueItems: products.length,
      minDate,
      maxDate,
      avgRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : null,
      ratingCount,
      medianAmountUsd: Math.round(median(amountList) * 100) / 100,
      maxAmountUsd: Math.round(maxAmountUsd * 100) / 100,
      usdToVndRate,
      paymentCounts: {
        card: cardCount,
        cash: cashCount,
      },
    },
  };
}

export async function loadBundledKaggleDataset(options?: {
  excludeOutliers?: boolean;
  usdToVndRate?: number;
}): Promise<{ dataset: KaggleParsedDataset; rawCsv: string }> {
  const res = await fetch(KAGGLE_CSV_URL);
  if (!res.ok) {
    throw new Error('Không thể tải bộ dữ liệu Kaggle mẫu.');
  }
  const rawCsv = await res.text();
  const dataset = parseFashionRetailCsv(rawCsv, {
    sourceName: 'Fashion_Retail_Sales.csv (Kaggle)',
    excludeOutliers: options?.excludeOutliers ?? false,
    usdToVndRate: options?.usdToVndRate ?? DEFAULT_USD_TO_VND,
  });
  return { dataset, rawCsv };
}

export function buildPythonTrainingScript(): string {
  return `"""
Trixie POS - ML Training & Evaluation Script
Dataset: Kaggle Fashion Retail Sales
https://www.kaggle.com/datasets/atharvasoundankar/fashion-retail-sales

Chay tren Google Colab hoac may local:
    pip install pandas numpy scikit-learn
    python train_fashion_pos_ml.py
"""

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, silhouette_score
from sklearn.preprocessing import StandardScaler

CSV_PATH = "Fashion_Retail_Sales.csv"
EXCLUDE_OUTLIERS = True  # Thu doi thanh False de so sanh anh huong cua don >= $2,000

# 1. Doc & lam sach du lieu
df = pd.read_csv(CSV_PATH)
raw_rows = len(df)
df["Purchase Amount (USD)"] = pd.to_numeric(df["Purchase Amount (USD)"], errors="coerce")
df = df.dropna(subset=["Purchase Amount (USD)"]).copy()
df["Date"] = pd.to_datetime(df["Date Purchase"], format="%d-%m-%Y", errors="coerce")
df = df.dropna(subset=["Date"])

outliers = df[df["Purchase Amount (USD)"] >= 2000]
print(f"Tong dong goc: {raw_rows}")
print(f"Hop le (co gia & ngay): {len(df)} | Ngoai lai >= $2,000: {len(outliers)}")

if EXCLUDE_OUTLIERS:
    df = df[df["Purchase Amount (USD)"] < 2000].copy()
    print(f"Sau khi loai ngoai lai: {len(df)} giao dich")

# 2. Phan nhom khach hang RFM + K-Means
ref_date = df["Date"].max()
rfm = (
    df.groupby("Customer Reference ID")
    .agg(
        recency=("Date", lambda s: (ref_date - s.max()).days),
        frequency=("Date", "count"),
        monetary=("Purchase Amount (USD)", "sum"),
    )
    .reset_index()
)

X_raw = np.column_stack([
    -rfm["recency"].values,
    np.log1p(rfm["frequency"].values),
    np.log1p(rfm["monetary"].values),
])
X = StandardScaler().fit_transform(X_raw)

print("\\n--- K-MEANS ELBOW & SILHOUETTE ---")
for k in range(2, 7):
    km = KMeans(n_clusters=k, n_init=20, random_state=42)
    labels = km.fit_predict(X)
    sil = silhouette_score(X, labels)
    print(f"k={k}: inertia={km.inertia_:.2f}, silhouette={sil:.3f}")

kmeans = KMeans(n_clusters=4, n_init=20, random_state=42)
rfm["cluster"] = kmeans.fit_predict(X)
print("\\n--- TOM TAT 4 CUM (k=4) ---")
print(rfm.groupby("cluster")[["recency", "frequency", "monetary"]].agg(["count", "mean"]).round(2))

# 3. Du bao doanh thu theo ngay (Train/Test 80/20)
daily = df.groupby("Date")["Purchase Amount (USD)"].sum().sort_index()
full_idx = pd.date_range(daily.index.min(), daily.index.max(), freq="D")
daily = daily.reindex(full_idx, fill_value=0.0)

split_idx = int(len(daily) * 0.8)
train = daily.iloc[:split_idx]
test = daily.iloc[split_idx:]

def build_features(dates, start_date):
    t = (dates - start_date).days.values.reshape(-1, 1)
    dow = pd.get_dummies(dates.dayofweek, prefix="dow", drop_first=True, dtype=float)
    for col in [f"dow_{i}" for i in range(1, 7)]:
        if col not in dow.columns:
            dow[col] = 0.0
    dow = dow[[f"dow_{i}" for i in range(1, 7)]]
    return np.hstack([t, dow.values])

X_train = build_features(train.index, daily.index[0])
X_test = build_features(test.index, daily.index[0])

# Model 1: Moving Average 7 ngay
ma_val = train.iloc[-7:].mean()
pred_ma = np.full(len(test), ma_val)

# Model 2: Ridge Regression (Trend + Mua vu thu trong tuan)
reg = Ridge(alpha=1.0).fit(X_train, train.values)
pred_ols = np.clip(reg.predict(X_test), 0, None)

print(f"\\n--- DANH GIA DU BAO DOANH THU (Train={len(train)}d, Test={len(test)}d) ---")
for name, pred in [("MA-7 baseline", pred_ma), ("OLS/Ridge + Weekday", pred_ols)]:
    mae = mean_absolute_error(test.values, pred)
    rmse = np.sqrt(mean_squared_error(test.values, pred))
    mask = test.values > 0
    mape = np.mean(np.abs((test.values[mask] - pred[mask]) / test.values[mask])) * 100
    print(f"{name:22s} | MAE: \${mae:8.2f} | RMSE: \${rmse:8.2f} | MAPE: {mape:5.1f}%")
`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
