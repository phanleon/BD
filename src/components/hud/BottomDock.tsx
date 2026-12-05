import { HeartHandshake, MessageSquareHeart, Plus } from 'lucide-react';

interface BottomDockProps {
  socialBadgeCount: number;
  onPrimaryAction: () => void;
  onOpenCommunityWall: () => void;
  onOpenSocial: () => void;
}

export function BottomDock({
  socialBadgeCount,
  onPrimaryAction,
  onOpenCommunityWall,
  onOpenSocial,
}: BottomDockProps) {
  return (
    <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2.5 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onPrimaryAction}
          className="btn-gold flex cursor-pointer items-center gap-2 rounded-full px-5 py-3 text-sm sm:px-6 sm:py-3.5"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Treo Thiệp Lên Cây</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommunityWall}
          className="glass-hud flex cursor-pointer items-center gap-2 rounded-full px-4 py-3 text-xs font-medium text-[#F4F7FC] transition-all hover:border-[#F5C76B]/50 hover:text-[#F5C76B] sm:px-5 sm:py-3.5 sm:text-sm"
        >
          <MessageSquareHeart className="h-4 w-4 text-[#F5C76B]" />
          <span className="hidden sm:inline">Tường Lời Chúc</span>
          <span className="sm:hidden">Lời Chúc</span>
        </button>

        <button
          type="button"
          onClick={onOpenSocial}
          className="glass-hud relative flex cursor-pointer items-center gap-2 rounded-full px-4 py-3 text-xs font-medium text-[#F4F7FC] transition-all hover:border-[#F5C76B]/50 hover:text-[#F5C76B] sm:px-5 sm:py-3.5 sm:text-sm"
        >
          <HeartHandshake className="h-4 w-4 text-[#C92A42]" />
          <span className="hidden sm:inline">Trò Chuyện & Ghép Đôi</span>
          <span className="sm:hidden">Ghép Đôi</span>
          {socialBadgeCount > 0 && (
            <span className="h-2.5 w-2.5 rounded-full bg-[#C92A42] animate-ping" />
          )}
        </button>
      </div>

      <p className="hidden text-[11px] text-[#A8B6CC]/75 sm:block">
        Kéo để xoay 360° ngắm hồ tuyết & cây thông · Nhấn vào vật trang trí để đọc thiệp · Nhấn đúp lên cành thông để chọn vị trí treo
      </p>
    </footer>
  );
}
