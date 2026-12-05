import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Heart,
  HeartHandshake,
  MessageCircle,
  Send,
  Share2,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AVATAR_OPTIONS,
  MOOD_OPTIONS,
  type ChatMessage,
  type MatchRequest,
  type OnlineUser,
} from '../../types';
import { getChristmasIcebreaker, getPrivateRoomId } from '../../services/socialService';
import { formatVietnameseTime } from '../../utils/sanitize';

export type SocialTab = 'online' | 'public' | 'pair';

interface SocialLoungeDrawerProps {
  isOpen: boolean;
  activeTab: SocialTab;
  onChangeTab: (tab: SocialTab) => void;
  selfProfile: OnlineUser;
  onlineUsers: OnlineUser[];
  messages: ChatMessage[];
  matchRequests: MatchRequest[];
  pairedPartner: OnlineUser | null;
  selectedDmUser: OnlineUser | null;
  onSelectDmUser: (user: OnlineUser | null) => void;
  onUpdateProfile: (partial: Partial<Pick<OnlineUser, 'nickname' | 'avatar' | 'mood'>>) => void;
  onSendMessage: (roomId: string, content: string) => Promise<void>;
  onSendMatchRequest: (targetUser: OnlineUser) => Promise<void>;
  onRespondMatchRequest: (request: MatchRequest, status: 'accepted' | 'declined') => Promise<void>;
  onUnpair: () => void;
  onOpenShare: () => void;
  onClose: () => void;
}

const QUICK_REACTIONS = [
  '🎄 Chúc Giáng Sinh an lành!',
  '❄️ Tuyết rơi đẹp quá',
  '✨ Ai muốn ghép đôi không?',
];

export function SocialLoungeDrawer({
  isOpen,
  activeTab,
  onChangeTab,
  selfProfile,
  onlineUsers,
  messages,
  matchRequests,
  pairedPartner,
  selectedDmUser,
  onSelectDmUser,
  onUpdateProfile,
  onSendMessage,
  onSendMatchRequest,
  onRespondMatchRequest,
  onUnpair,
  onOpenShare,
  onClose,
}: SocialLoungeDrawerProps) {
  const [nicknameDraft, setNicknameDraft] = useState(selfProfile.nickname);
  const [editingProfile, setEditingProfile] = useState(false);
  const [publicInput, setPublicInput] = useState('');
  const [privateInput, setPrivateInput] = useState('');
  const [isMatchingAnim, setIsMatchingAnim] = useState(false);
  const [icebreaker, setIcebreaker] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const publicEndRef = useRef<HTMLDivElement>(null);
  const privateEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNicknameDraft(selfProfile.nickname);
  }, [selfProfile.nickname]);

  const otherUsers = useMemo(
    () => onlineUsers.filter((u) => u.id !== selfProfile.id),
    [onlineUsers, selfProfile.id]
  );

  const incomingRequests = useMemo(
    () =>
      matchRequests.filter(
        (r) => r.to_user_id === selfProfile.id && r.status === 'pending'
      ),
    [matchRequests, selfProfile.id]
  );

  const outgoingPendingIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of matchRequests) {
      if (r.from_user_id === selfProfile.id && r.status === 'pending') {
        set.add(r.to_user_id);
      }
    }
    return set;
  }, [matchRequests, selfProfile.id]);

  const publicMessages = useMemo(
    () => messages.filter((m) => m.room_id === 'public'),
    [messages]
  );

  const activeChatTarget = selectedDmUser ?? pairedPartner;

  const privateRoomId = useMemo(() => {
    if (!activeChatTarget) return null;
    return getPrivateRoomId(selfProfile.id, activeChatTarget.id);
  }, [selfProfile.id, activeChatTarget]);

  const privateMessages = useMemo(() => {
    if (!privateRoomId) return [];
    return messages.filter((m) => m.room_id === privateRoomId);
  }, [messages, privateRoomId]);

  useEffect(() => {
    if (isOpen && activeTab === 'public') {
      publicEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, activeTab, publicMessages.length]);

  useEffect(() => {
    if (isOpen && activeTab === 'pair' && activeChatTarget) {
      privateEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, activeTab, activeChatTarget, privateMessages.length]);

  const handleSaveNickname = (e: FormEvent) => {
    e.preventDefault();
    onUpdateProfile({ nickname: nicknameDraft });
    setEditingProfile(false);
  };

  const handleRandomPair = async () => {
    if (otherUsers.length === 0 || isMatchingAnim) return;
    setIsMatchingAnim(true);

    // Prefer users who want to pair or aren't currently paired
    const candidates = otherUsers.filter(
      (u) => u.id !== pairedPartner?.id && !outgoingPendingIds.has(u.id)
    );
    const pool = candidates.length > 0 ? candidates : otherUsers;
    const preferred = pool.filter((u) => u.mood.includes('ghép đôi'));
    const pickPool = preferred.length > 0 ? preferred : pool;
    const chosen = pickPool[Math.floor(Math.random() * pickPool.length)];

    window.setTimeout(async () => {
      try {
        await onSendMatchRequest(chosen);
        onChangeTab('pair');
      } finally {
        setIsMatchingAnim(false);
      }
    }, 900);
  };

  const handleSendPublic = async (e: FormEvent) => {
    e.preventDefault();
    if (!publicInput.trim() || sending) return;
    setSending(true);
    try {
      await onSendMessage('public', publicInput);
      setPublicInput('');
    } finally {
      setSending(false);
    }
  };

  const handleSendPrivate = async (e: FormEvent) => {
    e.preventDefault();
    if (!privateInput.trim() || !privateRoomId || !activeChatTarget || sending) return;
    setSending(true);
    try {
      await onSendMessage(privateRoomId, privateInput);
      setPrivateInput('');
    } finally {
      setSending(false);
    }
  };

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
            className="glass-panel flex h-full w-full max-w-md flex-col border-l border-[#F5C76B]/25 p-4 sm:p-5"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F5C76B]">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  Đang kết nối trực tuyến
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#F4F7FC] sm:text-3xl">
                  Giao Lưu & Ghép Đôi Noel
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

            {/* 3 Segmented Tabs */}
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-[#050914]/65 p-1">
              <button
                type="button"
                onClick={() => onChangeTab('online')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-all ${
                  activeTab === 'online'
                    ? 'bg-gradient-to-r from-[#F5C76B] to-[#E5A93B] text-[#050914] font-semibold shadow'
                    : 'text-[#A8B6CC] hover:text-[#F4F7FC]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Online ({onlineUsers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('public')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-all ${
                  activeTab === 'public'
                    ? 'bg-gradient-to-r from-[#F5C76B] to-[#E5A93B] text-[#050914] font-semibold shadow'
                    : 'text-[#A8B6CC] hover:text-[#F4F7FC]'
                }`}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Phòng Chung</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('pair')}
                className={`relative flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-all ${
                  activeTab === 'pair'
                    ? 'bg-gradient-to-r from-[#F5C76B] to-[#E5A93B] text-[#050914] font-semibold shadow'
                    : 'text-[#A8B6CC] hover:text-[#F4F7FC]'
                }`}
              >
                <HeartHandshake className="h-3.5 w-3.5" />
                <span>Ghép Đôi</span>
                {(incomingRequests.length > 0 || pairedPartner) && (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      incomingRequests.length > 0 ? 'bg-[#FF4D6D] animate-ping' : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
            </div>

            {/* TAB 1: ONLINE VISITORS + PROFILE + RANDOM PAIR */}
            {activeTab === 'online' && (
              <div className="mt-3 flex flex-1 flex-col gap-3 overflow-y-auto pr-1 custom-scrollbar">
                {/* Compact Editable Self Profile */}
                <div className="rounded-2xl border border-[#F5C76B]/25 bg-[#0B1528]/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#F5C76B]/35 bg-[#050914]/70 text-xl">
                        {selfProfile.avatar}
                      </span>
                      <div>
                        <p className="text-xs text-[#A8B6CC]">Hồ sơ của bạn</p>
                        <p className="text-sm font-semibold text-[#F4F7FC]">
                          {selfProfile.nickname}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingProfile((prev) => !prev)}
                      className="cursor-pointer rounded-full border border-white/15 px-3 py-1 text-[11px] font-medium text-[#F5C76B] hover:border-[#F5C76B]/50"
                    >
                      {editingProfile ? 'Xong' : 'Chỉnh sửa'}
                    </button>
                  </div>

                  {editingProfile ? (
                    <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
                      <form onSubmit={handleSaveNickname} className="flex gap-2">
                        <input
                          type="text"
                          maxLength={40}
                          value={nicknameDraft}
                          onChange={(e) => setNicknameDraft(e.target.value)}
                          placeholder="Nhập tên hiển thị..."
                          className="flex-1 rounded-xl border border-white/15 bg-[#050914]/75 px-3 py-1.5 text-xs text-[#F4F7FC] outline-none focus:border-[#F5C76B]/60"
                        />
                        <button
                          type="submit"
                          className="btn-gold flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Lưu</span>
                        </button>
                      </form>

                      <div>
                        <p className="mb-1 text-[11px] text-[#A8B6CC]">Biểu tượng Giáng Sinh:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {AVATAR_OPTIONS.map((av) => (
                            <button
                              key={av}
                              type="button"
                              onClick={() => onUpdateProfile({ avatar: av })}
                              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-base transition-all ${
                                selfProfile.avatar === av
                                  ? 'border-[#F5C76B] bg-[#F5C76B]/20'
                                  : 'border-white/10 bg-[#050914]/50 hover:border-white/30'
                              }`}
                            >
                              {av}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[11px] text-[#A8B6CC]">Trạng thái đêm nay:</p>
                        <div className="grid grid-cols-1 gap-1.5">
                          {MOOD_OPTIONS.map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => onUpdateProfile({ mood: m })}
                              className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-all ${
                                selfProfile.mood === m
                                  ? 'border-[#F5C76B] bg-[#F5C76B]/15 text-[#F5C76B]'
                                  : 'border-white/10 bg-[#050914]/40 text-[#A8B6CC] hover:text-[#F4F7FC]'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 inline-block rounded-full border border-[#F5C76B]/20 bg-[#F5C76B]/10 px-2.5 py-0.5 text-[11px] text-[#F5C76B]">
                      {selfProfile.mood}
                    </p>
                  )}
                </div>

                {/* Random Pairing CTA */}
                <button
                  type="button"
                  disabled={isMatchingAnim || otherUsers.length === 0}
                  onClick={() => void handleRandomPair()}
                  className="btn-gold flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 text-sm disabled:opacity-70"
                >
                  <Sparkles className={`h-4 w-4 ${isMatchingAnim ? 'animate-spin' : ''}`} />
                  <span>
                    {isMatchingAnim
                      ? 'Đang tìm nhịp đập Noel phù hợp...'
                      : 'Ghép Đôi Ngẫu Nhiên Đêm Noel ✨'}
                  </span>
                </button>

                {/* Online Visitors List */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#A8B6CC]">
                    Người truy cập khác đang online ({otherUsers.length})
                  </p>

                  {otherUsers.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#0B1528]/50 p-5 text-center">
                      <Users className="mx-auto h-8 w-8 text-[#F5C76B]/80" />
                      <p className="mt-2.5 text-sm font-semibold text-[#F4F7FC]">
                        Chưa có người truy cập nào khác đang online
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#A8B6CC]">
                        Tính năng ghép đôi chỉ kết nối với người thật đang cùng truy cập. Bạn có thể gửi đường dẫn mời bạn bè hoặc mở thêm một tab mới để thử trò chuyện & ghép đôi trực tiếp!
                      </p>
                      <button
                        type="button"
                        onClick={onOpenShare}
                        className="mt-3.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F5C76B]/40 bg-[#F5C76B]/15 px-4 py-2 text-xs font-semibold text-[#F5C76B] transition-colors hover:bg-[#F5C76B]/25"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Chia sẻ link mời bạn bè</span>
                      </button>
                    </div>
                  ) : (
                    otherUsers.map((user) => {
                      const isPaired = pairedPartner?.id === user.id;
                      const isPending = outgoingPendingIds.has(user.id);

                      return (
                        <div
                          key={user.id}
                          className="rounded-2xl border border-white/10 bg-[#0B1528]/60 p-3 transition-all hover:border-[#F5C76B]/35"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#050914]/70 text-lg">
                                {user.avatar}
                                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#0B1528] bg-emerald-400" />
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold text-[#F4F7FC]">
                                    {user.nickname}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-[#F5C76B]/90">{user.mood}</p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectDmUser(user);
                                onChangeTab('pair');
                              }}
                              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#050914]/60 py-1.5 text-xs font-medium text-[#F4F7FC] transition-colors hover:border-[#F5C76B]/45 hover:text-[#F5C76B]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Nhắn tin</span>
                            </button>

                            <button
                              type="button"
                              disabled={isPaired || isPending}
                              onClick={() => {
                                void onSendMatchRequest(user);
                                onChangeTab('pair');
                              }}
                              className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold transition-all ${
                                isPaired
                                  ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 cursor-default'
                                  : isPending
                                    ? 'border border-[#F5C76B]/30 bg-[#F5C76B]/10 text-[#F5C76B] cursor-default'
                                    : 'btn-crimson'
                              }`}
                            >
                              <Heart className="h-3.5 w-3.5" />
                              <span>
                                {isPaired ? 'Đã ghép đôi' : isPending ? 'Đã gửi lời mời' : 'Ghép đôi'}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: PUBLIC CHRISTMAS CHAT ROOM */}
            {activeTab === 'public' && (
              <div className="mt-3 flex flex-1 flex-col overflow-hidden">
                <div className="flex-1 space-y-2.5 overflow-y-auto pr-1 custom-scrollbar">
                  {publicMessages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[#A8B6CC]">
                      Chưa có tin nhắn nào trong phòng chung. Hãy gửi lời chúc Giáng Sinh đầu tiên cho mọi người nhé ✨
                    </div>
                  ) : (
                    publicMessages.map((msg) => {
                      const isMine = msg.sender_id === selfProfile.id;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[#A8B6CC]">
                            {!isMine && <span>{msg.sender_avatar}</span>}
                            <span className={isMine ? 'text-[#F5C76B]' : 'font-medium text-[#F4F7FC]'}>
                              {isMine ? 'Bạn' : msg.sender_name}
                            </span>
                            <span className="text-[10px] opacity-70">
                              · {formatVietnameseTime(msg.created_at)}
                            </span>
                          </div>
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed sm:text-[13px] ${
                              isMine
                                ? 'bg-gradient-to-br from-[#F5C76B] to-[#E5A93B] text-[#050914] font-medium'
                                : 'border border-white/10 bg-[#0B1528]/80 text-[#F4F7FC]'
                            }`}
                          >
                            {msg.content}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={publicEndRef} />
                </div>

                {/* Quick reaction chips */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {QUICK_REACTIONS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void onSendMessage('public', chip)}
                      className="cursor-pointer rounded-full border border-[#F5C76B]/25 bg-[#F5C76B]/10 px-2.5 py-1 text-[11px] text-[#F5C76B] transition-colors hover:bg-[#F5C76B]/20"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Message Composer */}
                <form onSubmit={handleSendPublic} className="mt-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={300}
                    value={publicInput}
                    onChange={(e) => setPublicInput(e.target.value)}
                    placeholder="Nhắn gì đó với mọi người đêm Noel..."
                    className="flex-1 rounded-xl border border-white/12 bg-[#050914]/75 px-3.5 py-2.5 text-xs text-[#F4F7FC] placeholder-[#A8B6CC]/55 outline-none focus:border-[#F5C76B]/60 sm:text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sending || !publicInput.trim()}
                    aria-label="Gửi tin nhắn"
                    className="btn-gold flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}

            {/* TAB 3: PAIRING & PRIVATE 1-ON-1 CHAT */}
            {activeTab === 'pair' && (
              <div className="mt-3 flex flex-1 flex-col gap-3 overflow-hidden">
                {/* Incoming Match Requests */}
                {incomingRequests.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#F5C76B]">
                      Lời mời ghép đôi dành cho bạn ({incomingRequests.length})
                    </p>
                    {incomingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-2xl border border-[#C92A42]/50 bg-[#9E1B32]/20 p-3"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{req.from_avatar}</span>
                          <p className="text-xs text-[#F4F7FC]">
                            <strong className="text-[#F5C76B]">{req.from_name}</strong> muốn ghép đôi cùng bạn đêm Noel!
                          </p>
                        </div>
                        <div className="mt-2.5 flex gap-2">
                          <button
                            type="button"
                            onClick={() => void onRespondMatchRequest(req, 'accepted')}
                            className="btn-gold flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs"
                          >
                            <Heart className="h-3.5 w-3.5 fill-current" />
                            <span>Đồng ý ghép đôi ❤️</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRespondMatchRequest(req, 'declined')}
                            className="cursor-pointer rounded-xl border border-white/15 px-3 py-1.5 text-xs text-[#A8B6CC] hover:text-[#F4F7FC]"
                          >
                            Để sau
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Active Matched Partner Banner */}
                {pairedPartner && (
                  <div className="rounded-2xl border border-[#F5C76B]/45 bg-gradient-to-br from-[#9E1B32]/30 via-[#0B1528]/80 to-[#F5C76B]/15 p-3.5 shadow-[0_0_24px_rgba(245,199,107,0.15)]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#F5C76B]/50 bg-[#050914]/70 text-xl">
                          {pairedPartner.avatar}
                        </div>
                        <div>
                          <p className="flex items-center gap-1 text-[11px] font-semibold text-[#F5C76B]">
                            <UserCheck className="h-3.5 w-3.5" />
                            Cặp Đôi Đêm Noel ✨
                          </p>
                          <p className="text-sm font-semibold text-[#F4F7FC]">
                            {selfProfile.nickname} & {pairedPartner.nickname}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onUnpair}
                        className="cursor-pointer rounded-full border border-white/15 px-2.5 py-1 text-[10px] text-[#A8B6CC] hover:border-[#C92A42]/60 hover:text-[#FFD6DC]"
                      >
                        Hủy ghép đôi
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIcebreaker(getChristmasIcebreaker())}
                        className="cursor-pointer rounded-full border border-[#F5C76B]/35 bg-[#F5C76B]/15 px-3 py-1 text-[11px] font-medium text-[#F5C76B] hover:bg-[#F5C76B]/25"
                      >
                        ✨ Gợi ý câu hỏi làm quen
                      </button>
                      {selectedDmUser && selectedDmUser.id !== pairedPartner.id && (
                        <button
                          type="button"
                          onClick={() => onSelectDmUser(pairedPartner)}
                          className="cursor-pointer rounded-full border border-white/15 px-3 py-1 text-[11px] text-[#F4F7FC]"
                        >
                          Mở chat cặp đôi
                        </button>
                      )}
                    </div>

                    {icebreaker && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#F5C76B]/25 bg-[#050914]/65 px-3 py-2 text-[11px] text-[#F4F7FC]">
                        <span className="italic">“{icebreaker}”</span>
                        <button
                          type="button"
                          onClick={() => {
                            setPrivateInput(icebreaker);
                            setIcebreaker(null);
                          }}
                          className="shrink-0 cursor-pointer font-semibold text-[#F5C76B]"
                        >
                          Dùng câu này
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* 1-on-1 Private Chat Section */}
                {activeChatTarget ? (
                  <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#050914]/45 p-3">
                    <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-base">{activeChatTarget.avatar}</span>
                        <div>
                          <p className="text-xs font-semibold text-[#F4F7FC]">
                            Trò chuyện riêng với {activeChatTarget.nickname}
                          </p>
                          <p className="text-[10px] text-emerald-400">Đang trực tuyến</p>
                        </div>
                      </div>
                      {pairedPartner && activeChatTarget.id !== pairedPartner.id && (
                        <button
                          type="button"
                          onClick={() => onSelectDmUser(null)}
                          className="cursor-pointer text-[11px] text-[#F5C76B]"
                        >
                          Quay lại cặp đôi
                        </button>
                      )}
                    </div>

                    <div className="flex-1 space-y-2 overflow-y-auto pr-1 custom-scrollbar">
                      {privateMessages.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[#A8B6CC]">
                          Hãy gửi lời chào Giáng Sinh đầu tiên đến {activeChatTarget.nickname} ✨
                        </p>
                      ) : (
                        privateMessages.map((msg) => {
                          const isMine = msg.sender_id === selfProfile.id;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                                  isMine
                                    ? 'bg-gradient-to-br from-[#F5C76B] to-[#E5A93B] text-[#050914] font-medium'
                                    : 'border border-white/10 bg-[#0B1528]/90 text-[#F4F7FC]'
                                }`}
                              >
                                {msg.content}
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={privateEndRef} />
                    </div>

                    <form onSubmit={handleSendPrivate} className="mt-2.5 flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={300}
                        value={privateInput}
                        onChange={(e) => setPrivateInput(e.target.value)}
                        placeholder={`Nhắn riêng cho ${activeChatTarget.nickname}...`}
                        className="flex-1 rounded-xl border border-white/12 bg-[#050914]/75 px-3 py-2 text-xs text-[#F4F7FC] placeholder-[#A8B6CC]/55 outline-none focus:border-[#F5C76B]/60"
                      />
                      <button
                        type="submit"
                        disabled={sending || !privateInput.trim()}
                        aria-label="Gửi tin nhắn riêng"
                        className="btn-gold flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0B1528]/40 p-6 text-center">
                    <HeartHandshake className="h-10 w-10 text-[#F5C76B]" />
                    <h3 className="mt-3 font-display text-xl font-semibold text-[#F4F7FC]">
                      Tìm Một Người Bạn Đêm Noel
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A8B6CC]">
                      Chọn một người từ danh sách <strong>Online</strong> để nhắn tin riêng hoặc nhấn nút bên dưới để ghép đôi ngẫu nhiên dưới ánh đèn cây thông.
                    </p>
                    <button
                      type="button"
                      disabled={isMatchingAnim || otherUsers.length === 0}
                      onClick={() => void handleRandomPair()}
                      className="btn-gold mt-4 flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-xs"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {isMatchingAnim ? 'Đang kết nối...' : 'Ghép Đôi Ngẫu Nhiên ✨'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
