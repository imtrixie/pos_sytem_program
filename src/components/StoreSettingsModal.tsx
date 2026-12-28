import React, { useState } from 'react';
import { X } from 'lucide-react';
import { LIMITS, StoreProfile } from '../types';

interface StoreSettingsModalProps {
  profile: StoreProfile | null;
  onSave: (data: { storeName: string; phone: string; address: string }) => Promise<void>;
  onClose: () => void;
}

export function StoreSettingsModal({ profile, onSave, onClose }: StoreSettingsModalProps) {
  const [storeName, setStoreName] = useState(profile?.storeName || 'Trixie POS');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!storeName.trim()) return;
    setSaving(true);
    try {
      await onSave({ storeName, phone, address });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E6EA] rounded-xl w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E6EA] flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#111827]">Thông tin cửa hàng</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#52606D] hover:text-[#111827] rounded-lg hover:bg-[#F3F4F6]"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#52606D]">
            Thông tin này được hiển thị trên tiêu đề hóa đơn khi in cho khách hàng.
          </p>
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Tên cửa hàng *
            </label>
            <input
              type="text"
              required
              maxLength={LIMITS.STORE_NAME_MAX}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
              placeholder="Ví dụ: Trixie Boutique"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Số điện thoại
            </label>
            <input
              type="text"
              maxLength={LIMITS.PHONE_MAX}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
              placeholder="0901 234 567"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Địa chỉ
            </label>
            <input
              type="text"
              maxLength={LIMITS.ADDRESS_MAX}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
              placeholder="123 Nguyễn Trãi, Quận 1, TP.HCM"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E6EA] bg-[#F9FAFB] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#52606D] hover:text-[#111827] hover:bg-[#ECEFF2] rounded-lg transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg transition-colors"
          >
            {saving ? 'Đang lưu...' : 'Lưu thông tin'}
          </button>
        </div>
      </form>
    </div>
  );
}
