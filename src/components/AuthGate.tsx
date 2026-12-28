import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Eye,
  EyeOff,
  PackageCheck,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import {
  deleteLocalAccount,
  listSavedAccounts,
  LocalSessionUser,
  loginLocalAccount,
  registerLocalAccount,
} from '../services/localAuthService';
import { LIMITS } from '../types';

interface AuthGateProps {
  onAuthenticated: (user: LocalSessionUser) => void;
}

type AuthTab = 'login' | 'register';

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [savedAccounts, setSavedAccounts] = useState(() => listSavedAccounts());
  const [tab, setTab] = useState<AuthTab>(() =>
    listSavedAccounts().length > 0 ? 'login' : 'register'
  );

  // Shared inputs
  const [companyName, setCompanyName] = useState('');
  const [username, setUsername] = useState(() => listSavedAccounts()[0]?.username ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function refreshSaved() {
    const next = listSavedAccounts();
    setSavedAccounts(next);
    if (next.length === 0) setTab('register');
  }

  function handleSelectSaved(accUsername: string) {
    setUsername(accUsername);
    setPassword('');
    setError('');
    setTab('login');
  }

  function handleRemoveSaved(accountId: string) {
    deleteLocalAccount(accountId);
    setConfirmDeleteId(null);
    const next = listSavedAccounts();
    setSavedAccounts(next);
    if (next.length === 0) {
      setUsername('');
      setTab('register');
    } else if (!next.some((a) => a.username === username)) {
      setUsername(next[0].username);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (tab === 'register' && password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      const user =
        tab === 'register'
          ? await registerLocalAccount({
              companyName,
              username,
              password,
              rememberMe,
            })
          : await loginLocalAccount({
              username,
              password,
              rememberMe,
            });
      refreshSaved();
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác không thành công.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-6 border-b border-[#E2E6EA]">
        <span className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 font-[var(--font-display)]">
          Trixie POS
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === 'login'
                ? 'bg-[#111827] text-white'
                : 'text-[#52606D] hover:bg-[#ECEFF2] hover:text-[#111827]'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === 'register'
                ? 'bg-[#0F766E] text-white'
                : 'text-[#0F766E] hover:bg-teal-50'
            }`}
          >
            Tạo tài khoản
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 lg:py-16 grid lg:grid-cols-12 gap-12 items-center">
        {/* Left intro */}
        <div className="lg:col-span-6 space-y-6">
          <h1 className="text-3xl lg:text-5xl font-bold tracking-tight text-[#111827] leading-[1.12] [text-wrap:balance]">
            Tài khoản riêng cho từng cửa hàng, tự quản lý và ghi nhớ sẵn.
          </h1>
          <p className="text-base text-[#52606D] leading-relaxed max-w-xl">
            Mỗi công ty hoặc chi nhánh có thể tự tạo tài khoản nội bộ với kho sản phẩm, danh sách
            khách hàng, hóa đơn và phân tích ML tách biệt hoàn toàn — không phụ thuộc đăng nhập
            Google hay Firebase.
          </p>

          <div className="pt-6 grid sm:grid-cols-3 gap-6 border-t border-[#E2E6EA]">
            <div className="space-y-1.5">
              <ReceiptText className="w-4 h-4 text-[#0F766E]" />
              <div className="text-sm font-semibold text-[#111827]">Bán hàng tại quầy</div>
              <p className="text-xs text-[#52606D] leading-relaxed">
                Giỏ hàng nhanh, chiết khấu, tiền thừa và in hóa đơn.
              </p>
            </div>
            <div className="space-y-1.5">
              <PackageCheck className="w-4 h-4 text-[#0F766E]" />
              <div className="text-sm font-semibold text-[#111827]">Kiểm soát tồn kho</div>
              <p className="text-xs text-[#52606D] leading-relaxed">
                Tự động trừ kho khi bán, cảnh báo sắp hết và nhật ký nhập xuất.
              </p>
            </div>
            <div className="space-y-1.5">
              <BarChart3 className="w-4 h-4 text-[#0F766E]" />
              <div className="text-sm font-semibold text-[#111827]">Doanh thu &amp; ML</div>
              <p className="text-xs text-[#52606D] leading-relaxed">
                Phân cụm RFM/K-Means, dự báo hết hàng và kiểm định Train/Test.
              </p>
            </div>
          </div>
        </div>

        {/* Right auth card */}
        <div className="lg:col-span-6 w-full max-w-md lg:ml-auto">
          <div className="bg-white border border-[#E2E6EA] rounded-xl p-6 space-y-5">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  tab === 'login'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#52606D] hover:text-[#111827]'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  tab === 'register'
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#52606D] hover:text-[#111827]'
                }`}
              >
                Tạo tài khoản mới
              </button>
            </div>

            {/* Saved accounts quick-picker */}
            {tab === 'login' && savedAccounts.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-[#6B7280]">
                  Tài khoản đã tạo trên thiết bị này
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {savedAccounts.map((acc) => {
                    const selected = username.trim().toLowerCase() === acc.username;
                    const confirming = confirmDeleteId === acc.id;
                    return (
                      <div
                        key={acc.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                          selected
                            ? 'border-[#0F766E] bg-teal-50/60'
                            : 'border-[#E2E6EA] bg-[#F9FAFB] hover:border-[#CBD5E1]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSaved(acc.username)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <Building2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#111827] truncate">
                              {acc.companyName}
                            </div>
                            <div className="font-mono text-[11px] text-[#6B7280] truncate">
                              {acc.username}
                            </div>
                          </div>
                        </button>

                        {confirming ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRemoveSaved(acc.id)}
                              className="px-2 py-0.5 text-[11px] font-medium text-white bg-[#DC2626] rounded hover:bg-[#B91C1C]"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-0.5 text-[11px] text-[#52606D] hover:text-[#111827]"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(acc.id)}
                            title="Xóa tài khoản này khỏi thiết bị"
                            className="p-1 text-[#9CA3AF] hover:text-[#B91C1C] rounded transition-colors shrink-0"
                            aria-label={`Xóa tài khoản ${acc.companyName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1.5">
                    Tên cửa hàng / công ty *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.STORE_NAME_MAX}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ví dụ: Trixie Boutique"
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1.5">
                  Tên đăng nhập (hoặc email nội bộ) *
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ví dụ: trixie_admin"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1.5">
                  Mật khẩu *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'register' ? 'Tối thiểu 4 ký tự' : 'Nhập mật khẩu'}
                    className="w-full pl-3 pr-10 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="p-1.5 text-[#6B7280] hover:text-[#111827] absolute right-1.5 top-1/2 -translate-y-1/2"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1.5">
                    Nhập lại mật khẩu *
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu giống ở trên"
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-[#374151] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-[#CBD5E1] text-[#0F766E] focus:ring-[#0F766E]"
                />
                Ghi nhớ đăng nhập trên thiết bị này
              </label>

              {error && (
                <p className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg transition-colors"
              >
                <span>
                  {submitting
                    ? 'Đang xử lý...'
                    : tab === 'register'
                      ? 'Tạo tài khoản & Vào cửa hàng'
                      : 'Đăng nhập'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <p className="text-[11px] text-[#6B7280] leading-relaxed pt-3 border-t border-[#F1F5F9]">
              Tài khoản (mã hóa SHA-256) và dữ liệu từng cửa hàng được lưu tách biệt trên trình
              duyệt này — không liên kết Google hay Firebase.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
