import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Search, Sparkles, X } from 'lucide-react';
import type { OrnamentRecord } from '../../types';
import { formatVietnameseTime } from '../../utils/sanitize';

interface CommunityWallDrawerProps {
  isOpen: boolean;
  ornaments: OrnamentRecord[];
  likedIds: Set<string>;
  onClose: () => void;
  onSelectOrnament: (ornament: OrnamentRecord) => void;
}

export function CommunityWallDrawer({
  isOpen,
  ornaments,
  likedIds,
  onClose,
  onSelectOrnament,
}: CommunityWallDrawerProps) {
  const [query, setQuery] = useState('');

  const filteredOrnaments = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ornaments;
    return ornaments.filter(
      (o) =>
        o.sender_name.toLowerCase().includes(q) ||
        o.message.toLowerCase().includes(q)
    );
  }, [ornaments, query]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-30 flex justify-end bg-[#050914]/65 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex h-full w-full max-w-md flex-col border-l border-[#F5C76B]/25 p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5C76B]">
                  Cộng đồng Noel Lumina
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#F4F7FC] sm:text-3xl">
                  Tường Lời Chúc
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

            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B6CC]/70" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm lời chúc hoặc tên người gửi..."
                className="w-full rounded-xl border border-white/12 bg-[#050914]/70 py-2.5 pl-10 pr-3.5 text-xs text-[#F4F7FC] placeholder-[#A8B6CC]/55 outline-none focus:border-[#F5C76B]/60 sm:text-sm"
              />
            </div>

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 custom-scrollbar">
              {filteredOrnaments.length > 0 ? (
                filteredOrnaments.map((item) => {
                  const liked = likedIds.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectOrnament(item);
                        onClose();
                      }}
                      className="w-full cursor-pointer rounded-2xl border border-white/10 bg-[#0B1528]/60 p-4 text-left transition-all hover:border-[#F5C76B]/45 hover:bg-[#0B1528]/90"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full border border-white/30"
                            style={{ backgroundColor: item.color_hex }}
                          />
                          <span className="text-sm font-semibold text-[#F5C76B]">
                            {item.sender_name}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#A8B6CC]">
                          {formatVietnameseTime(item.created_at)}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#F4F7FC]/90 sm:text-[13px]">
                        {item.message}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#A8B6CC]">
                        <span className="flex items-center gap-1 text-[#F5C76B]/85">
                          <Sparkles className="h-3 w-3" />
                          Xem tấm thiệp
                        </span>
                        <span className="flex items-center gap-1">
                          <Heart
                            className={`h-3 w-3 ${
                              liked ? 'fill-[#C92A42] text-[#C92A42]' : 'text-[#A8B6CC]'
                            }`}
                          />
                          {item.likes}
                        </span>
                      </div>
                    </button>
                  );
                })
              ) : (
                <p className="py-12 text-center text-sm text-[#A8B6CC]">
                  {query.trim()
                    ? 'Chưa tìm thấy lời chúc nào phù hợp.'
                    : 'Chưa có lời chúc nào được treo lên cây. Hãy là người đầu tiên gửi lời chúc Giáng Sinh thật lòng nhé ✨'}
                </p>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
