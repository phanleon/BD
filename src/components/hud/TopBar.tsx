import {
  Flame,
  RotateCcw,
  Share2,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface TopBarProps {
  ornamentCount: number;
  onlineCount: number;
  socialBadgeCount: number;
  isMuted: boolean;
  onToggleAudio: () => void;
  onLaunchFireworks: () => void;
  onResetCamera: () => void;
  onOpenShare: () => void;
  onOpenSocial: () => void;
}

export function TopBar({
  ornamentCount,
  onlineCount,
  socialBadgeCount,
  isMuted,
  onToggleAudio,
  onLaunchFireworks,
  onResetCamera,
  onOpenShare,
  onOpenSocial,
}: TopBarProps) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-10 flex flex-col gap-2.5 p-3 sm:p-5">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2">
        {/* Top-Left: Brand + Live Stats Pill */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="glass-hud flex items-center gap-2.5 rounded-2xl px-3.5 py-2 sm:px-4">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5C76B]/15 text-[#F5C76B]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <h1 className="font-display text-lg font-semibold tracking-wide text-[#F4F7FC] sm:text-xl">
                Noel Lumina
              </h1>
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#A8B6CC]">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {onlineCount} online
                </span>
                <span>·</span>
                <span>
                  <span className="text-[#F5C76B]">{ornamentCount}</span> Thiệp
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Top-Right: Online/Social, Audio, Reset Camera, Share QR */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenSocial}
            title="Người online, trò chuyện & ghép đôi"
            aria-label="Người online, trò chuyện và ghép đôi"
            className="glass-hud relative flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#F4F7FC] transition-all hover:border-[#F5C76B]/55 hover:text-[#F5C76B]"
          >
            <Users className="h-4 w-4 text-[#F5C76B]" />
            <span>{onlineCount}</span>
            {socialBadgeCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C92A42] px-1 text-[10px] font-bold text-white">
                {socialBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onLaunchFireworks}
            title="Bắn pháo hoa Giáng Sinh"
            aria-label="Bắn pháo hoa Giáng Sinh"
            className="glass-hud flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#F5C76B] transition-all hover:border-[#F5C76B]/60 hover:bg-[#F5C76B]/15 sm:w-auto sm:gap-1.5 sm:px-3.5"
          >
            <Flame className="h-4 w-4 text-[#FF8C42]" />
            <span className="hidden text-xs font-medium lg:inline">Pháo hoa</span>
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            title={isMuted ? 'Bật âm thanh Giáng Sinh' : 'Tắt âm thanh'}
            aria-label={isMuted ? 'Bật âm thanh Giáng Sinh' : 'Tắt âm thanh'}
            className={`glass-hud flex h-10 w-10 cursor-pointer items-center justify-center rounded-full transition-all hover:border-[#F5C76B]/50 sm:w-auto sm:gap-2 sm:px-3.5 ${
              !isMuted ? 'text-[#F5C76B] border-[#F5C76B]/45' : 'text-[#A8B6CC] hover:text-[#F4F7FC]'
            }`}
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span className="hidden text-xs font-medium lg:inline">
              {isMuted ? 'Âm thanh' : 'Đang phát'}
            </span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            title="Đặt lại góc nhìn"
            aria-label="Đặt lại góc nhìn"
            className="glass-hud flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#A8B6CC] transition-all hover:border-[#F5C76B]/50 hover:text-[#F4F7FC]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            title="Chia sẻ & Mã QR"
            aria-label="Chia sẻ & Mã QR"
            className="glass-hud flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#A8B6CC] transition-all hover:border-[#F5C76B]/50 hover:text-[#F5C76B] sm:w-auto sm:gap-2 sm:px-3.5"
          >
            <Share2 className="h-4 w-4" />
            <span className="hidden text-xs font-medium lg:inline">Chia sẻ</span>
          </button>
        </div>
      </div>
    </header>
  );
}
