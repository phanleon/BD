import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

interface ShareQRModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShareQRModal({ isOpen, onClose }: ShareQRModalProps) {
  const [copied, setCopied] = useState(false);
  const shareUrl = typeof window !== 'undefined' ? window.location.href : 'https://noel-lumina.pages.dev';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback for older browsers
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-30 flex items-end justify-center bg-[#050914]/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-sm rounded-t-3xl p-6 text-center sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-2 text-left">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5C76B]">
                  <QrCode className="h-3.5 w-3.5" />
                  Mời Bạn Bè Cùng Tham Gia
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#F4F7FC]">
                  Chia Sẻ Noel Lumina
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 text-[#A8B6CC] hover:border-[#F5C76B]/40 hover:text-[#F4F7FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-left text-xs leading-relaxed text-[#A8B6CC]">
              Quét mã QR hoặc gửi đường dẫn để người thân cùng treo thiệp chúc an lành và thắp nến trong đêm Giáng Sinh.
            </p>

            {/* Scannable QR Code */}
            <div className="mx-auto mt-5 inline-flex rounded-2xl border border-[#F5C76B]/35 bg-[#F4F7FC] p-4 shadow-[0_0_32px_rgba(245,199,107,0.18)]">
              <QRCodeSVG
                value={shareUrl}
                size={176}
                bgColor="#F4F7FC"
                fgColor="#050914"
                level="M"
              />
            </div>

            {/* Link Box + Copy Button */}
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/12 bg-[#050914]/70 p-1.5 pl-3">
              <span className="flex-1 truncate text-left text-xs text-[#A8B6CC]">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="btn-gold flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Sao chép</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
