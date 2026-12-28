import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatVND, sanitizeCode } from '../lib/format';
import { CustomerInput } from '../services/storeService';
import { Customer, LIMITS } from '../types';

interface CustomersViewProps {
  customers: Customer[];
  onCreate: (input: CustomerInput) => Promise<Customer>;
  onUpdate: (customerId: string, input: CustomerInput) => Promise<void>;
  onDelete: (customerId: string) => Promise<void>;
}

const EMPTY_FORM: CustomerInput = {
  code: '',
  name: '',
  phone: '',
  email: '',
  note: '',
};

export function CustomersView({ customers, onCreate, onUpdate, onDelete }: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerInput>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Customer | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customers, search]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      code: `KH-${String(customers.length + 1).padStart(3, '0')}`,
    });
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setForm({
      code: c.code,
      name: c.name,
      phone: c.phone,
      email: c.email,
      note: c.note,
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const code = sanitizeCode(form.code);
    if (!code) {
      setFormError('Mã khách hàng không hợp lệ.');
      return;
    }
    if (!form.name.trim()) {
      setFormError('Vui lòng nhập tên khách hàng.');
      return;
    }
    const duplicate = customers.find((c) => c.code === code && c.id !== editing?.id);
    if (duplicate) {
      setFormError(`Mã khách hàng "${code}" đã tồn tại.`);
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form, code };
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    await onDelete(confirmDelete.id);
    setConfirmDelete(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên, mã KH, số điện thoại..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E6EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Thêm khách hàng
        </button>
      </div>

      <div className="bg-white border border-[#E2E6EA] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-[#111827]">Chưa có khách hàng phù hợp</p>
            <p className="text-xs text-[#6B7280]">
              Lưu thông tin khách quen để theo dõi lịch sử mua và tổng chi tiêu.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EA] bg-[#F9FAFB] text-xs text-[#52606D]">
                  <th className="py-3 px-4 text-left font-medium">Mã KH</th>
                  <th className="py-3 px-4 text-left font-medium">Khách hàng</th>
                  <th className="py-3 px-4 text-left font-medium">Số điện thoại</th>
                  <th className="py-3 px-4 text-right font-medium">Số đơn</th>
                  <th className="py-3 px-4 text-right font-medium">Tổng chi tiêu</th>
                  <th className="py-3 px-4 text-left font-medium">Ghi chú</th>
                  <th className="py-3 px-4 text-right font-medium w-24">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-4 font-mono text-xs text-[#52606D] whitespace-nowrap">
                      {c.code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-[#111827]">{c.name}</div>
                      {c.email && <div className="text-[11px] text-[#6B7280]">{c.email}</div>}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#52606D] whitespace-nowrap">
                      {c.phone || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#111827]">
                      {c.orderCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-[#0F766E] whitespace-nowrap">
                      {formatVND(c.totalSpent)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B7280] max-w-xs truncate">
                      {c.note || '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 text-[#52606D] hover:text-[#0F766E] hover:bg-teal-50 rounded-md"
                          aria-label="Sửa khách hàng"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(c)}
                          className="p-1.5 text-[#52606D] hover:text-[#B91C1C] hover:bg-red-50 rounded-md"
                          aria-label="Xóa khách hàng"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E6EA] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#111827]">
                {editing ? 'Chỉnh sửa khách hàng' : 'Thêm khách hàng mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#52606D] hover:bg-[#F3F4F6] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              {formError && (
                <div className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3.5 py-2">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Mã KH *</label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.CODE_MAX}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Họ tên *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.CUSTOMER_NAME_MAX}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.PHONE_MAX}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Email</label>
                  <input
                    type="email"
                    maxLength={LIMITS.EMAIL_MAX}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Ghi chú</label>
                <textarea
                  rows={2}
                  maxLength={LIMITS.NOTE_MAX}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  placeholder="Size ưa thích, thói quen mua hàng..."
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E2E6EA] bg-[#F9FAFB] flex justify-end gap-2">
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
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm khách hàng'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm delete */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-sm p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#111827]">Xóa khách hàng?</h3>
              <p className="text-xs text-[#52606D] mt-1.5">
                Xóa hồ sơ <strong className="text-[#111827]">{confirmDelete.name}</strong> ({confirmDelete.code})? Hóa đơn đã xuất vẫn giữ nguyên tên khách.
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
                onClick={handleDelete}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#B91C1C] hover:bg-red-800 rounded-lg"
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
