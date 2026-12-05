import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Sparkles, X } from 'lucide-react';
import { ORNAMENT_OPTIONS, type OrnamentRecord } from '../../types';
import { formatVietnameseTime } from '../../utils/sanitize';

interface CardViewerModalProps {
  ornament: OrnamentRecord | null;
  hasLiked: boolean;
  onClose: () => void;
  onLike: (ornament: OrnamentRecord) => Promise<void>;
}

export function CardViewerModal({
  ornament,
  hasLiked,
  onClose,
  onLike,
}: CardViewerModalProps) {
  const optionMeta = ornament
    ? ORNAMENT_OPTIONS.find((o) => o.type === ornament.ornament_type)
    : null;

  return (
    <AnimatePresence>
      {ornament && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-30 flex items-end justify-center bg-[#050914]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel relative w-full max-w-md overflow-hidden rounded-t-3xl p-6 sm:rounded-3xl"
          >
            {/* Subtle golden top ornament border */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-[#F5C76B] to-transparent opacity-70" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng thiệp"
              className="absolute right-4 top-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 text-[#A8B6CC] transition-colors hover:border-[#F5C76B]/40 hover:text-[#F4F7FC]"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Crimson Wax Seal Emblem */}
            <div className="flex flex-col items-center text-center">
              <div className="wax-seal flex h-14 w-14 items-center justify-center rounded-full border border-[#F5C76B]/40">
                <Sparkles className="h-6 w-6 text-[#FFE08A]" />
              </div>

              <span className="mt-3 rounded-full border border-[#F5C76B]/30 bg-[#F5C76B]/10 px-3 py-0.5 text-[11px] font-medium text-[#F5C76B]">
                {optionMeta?.label ?? 'Thiệp Giáng Sinh'}
              </span>

              <h3 className="mt-2 font-display text-2xl font-semibold text-[#F4F7FC]">
                Từ {ornament.sender_name}
              </h3>
              <p className="text-[11px] text-[#A8B6CC]">
                {formatVietnameseTime(ornament.created_at)}
              </p>
            </div>

            {/* Greeting Parchment Box */}
            <div className="mt-5 rounded-2xl border border-[#F5C76B]/20 bg-[#050914]/55 p-4 text-center">
              <p className="font-display text-xl leading-relaxed text-[#F4F7FC]/95 italic">
                “{ornament.message}”
              </p>
            </div>

            {/* Footer: Persisted Like ("Gửi hơi ấm ❤️") */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="text-xs text-[#A8B6CC]">
                {ornament.likes > 0
                  ? `${ornament.likes} lượt gửi hơi ấm`
                  : 'Hãy là người đầu tiên gửi hơi ấm'}
              </span>

              <button
                type="button"
                disabled={hasLiked}
                onClick={() => void onLike(ornament)}
                className={`flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                  hasLiked
                    ? 'border border-[#C92A42]/50 bg-[#9E1B32]/30 text-[#FFD6DC] cursor-default'
                    : 'btn-crimson'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${hasLiked ? 'fill-[#FF7A8F] text-[#FF7A8F]' : 'fill-current'}`} />
                <span>{hasLiked ? 'Đã gửi hơi ấm ❤️' : 'Gửi hơi ấm ❤️'}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
