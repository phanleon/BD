import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, Sparkles, X } from 'lucide-react';
import {
  ORNAMENT_OPTIONS,
  type NewOrnamentInput,
  type OrnamentType,
} from '../../types';

interface HangOrnamentModalProps {
  isOpen: boolean;
  customPosition?: [number, number, number] | null;
  onClose: () => void;
  onSubmit: (input: NewOrnamentInput) => Promise<void>;
}

export function HangOrnamentModal({
  isOpen,
  customPosition,
  onClose,
  onSubmit,
}: HangOrnamentModalProps) {
  const [senderName, setSenderName] = useState('');
  const [message, setMessage] = useState('');
  const [selectedType, setSelectedType] = useState<OrnamentType>('gold_bauble');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMeta =
    ORNAMENT_OPTIONS.find((opt) => opt.type === selectedType) ?? ORNAMENT_OPTIONS[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await onSubmit({
        sender_name: senderName,
        message,
        ornament_type: selectedType,
        color_hex: selectedMeta.defaultColor,
        customPosition: customPosition ?? undefined,
      });
      setSenderName('');
      setMessage('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể treo thiệp lúc này. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-30 flex items-end justify-center bg-[#050914]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-6 custom-scrollbar"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5C76B]">
                  Quảng Trường Cây Thông
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#F4F7FC] sm:text-3xl">
                  Treo Thiệp Lên Cây Thông
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 text-[#A8B6CC] transition-colors hover:border-[#F5C76B]/40 hover:text-[#F4F7FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {customPosition && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#F5C76B]/30 bg-[#F5C76B]/10 px-3 py-2 text-xs text-[#F5C76B]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>Đã chọn vị trí trực tiếp trên cành thông cho tấm thiệp của bạn.</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* 6 Ornament Type Picker */}
              <div>
                <label className="mb-2 block text-xs font-medium text-[#A8B6CC]">
                  Chọn vật trang trí Giáng Sinh
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ORNAMENT_OPTIONS.map((option) => {
                    const active = selectedType === option.type;
                    return (
                      <button
                        key={option.type}
                        type="button"
                        onClick={() => setSelectedType(option.type)}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-[#F5C76B] bg-[#F5C76B]/15 shadow-[0_0_16px_rgba(245,199,107,0.22)]'
                            : 'border-white/10 bg-[#0B1528]/50 hover:border-[#F5C76B]/35'
                        }`}
                      >
                        <span
                          className="h-5 w-5 shrink-0 rounded-full border border-white/25 shadow-inner"
                          style={{ backgroundColor: option.defaultColor }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#F4F7FC]">
                            {option.label}
                          </p>
                          <p className="truncate text-[10px] text-[#A8B6CC]">
                            {option.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sender Name */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="ornament-sender" className="font-medium text-[#A8B6CC]">
                    Tên của bạn
                  </label>
                  <span className="text-[11px] text-[#A8B6CC]/70">{senderName.length}/40</span>
                </div>
                <input
                  id="ornament-sender"
                  type="text"
                  maxLength={40}
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Ví dụ: Minh Anh, Gia đình nhỏ..."
                  className="w-full rounded-xl border border-white/12 bg-[#050914]/70 px-3.5 py-2.5 text-sm text-[#F4F7FC] placeholder-[#A8B6CC]/50 outline-none transition-colors focus:border-[#F5C76B]/70"
                />
              </div>

              {/* Greeting Message */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="ornament-message" className="font-medium text-[#A8B6CC]">
                    Lời chúc Giáng Sinh
                  </label>
                  <span className="text-[11px] text-[#A8B6CC]/70">{message.length}/280</span>
                </div>
                <textarea
                  id="ornament-message"
                  rows={4}
                  maxLength={280}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Gửi một lời chúc an lành, ấm áp đến những người bạn yêu thương trong đêm Noel này..."
                  className="w-full resize-none rounded-xl border border-white/12 bg-[#050914]/70 px-3.5 py-2.5 text-sm leading-relaxed text-[#F4F7FC] placeholder-[#A8B6CC]/50 outline-none transition-colors focus:border-[#F5C76B]/70"
                />
              </div>

              {error && (
                <p className="rounded-xl border border-[#C92A42]/50 bg-[#9E1B32]/20 px-3.5 py-2 text-xs text-[#FFD6DC]">
                  {error}
                </p>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-full px-4 py-2.5 text-xs font-medium text-[#A8B6CC] transition-colors hover:text-[#F4F7FC]"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-gold flex cursor-pointer items-center gap-2 rounded-full px-6 py-2.5 text-sm disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{submitting ? 'Đang treo lên cây...' : 'Treo Lên Cây Thông'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
