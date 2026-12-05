import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { SceneCanvas } from './components/scene/SceneCanvas';
import { TopBar } from './components/hud/TopBar';
import { BottomDock } from './components/hud/BottomDock';
import { HangOrnamentModal } from './components/modals/HangOrnamentModal';
import { CardViewerModal } from './components/modals/CardViewerModal';
import { CommunityWallDrawer } from './components/modals/CommunityWallDrawer';
import { ShareQRModal } from './components/modals/ShareQRModal';
import { SocialLoungeDrawer, type SocialTab } from './components/modals/SocialLoungeDrawer';
import {
  createOrnament,
  fetchOrnaments,
  getLikedOrnamentIds,
  likeOrnament,
  subscribeRealtime,
} from './services/dataService';
import {
  broadcastSelfPresence,
  getOrCreateSelfProfile,
  getSavedPairedPartnerId,
  respondMatchRequest,
  savePairedPartnerId,
  sendChatMessage,
  sendMatchRequest,
  subscribeSocial,
  unpairCurrentMatch,
  updateSelfProfile,
} from './services/socialService';
import { audioEngine } from './utils/audioEngine';
import type {
  ChatMessage,
  MatchRequest,
  NewOrnamentInput,
  OnlineUser,
  OrnamentRecord,
  ToastMessage,
} from './types';

export default function App() {
  const [cameraResetTrigger, setCameraResetTrigger] = useState(0);
  const [fireworkTrigger, setFireworkTrigger] = useState(0);
  const [isMuted, setIsMuted] = useState(true);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  // Ornaments state
  const [ornaments, setOrnaments] = useState<OrnamentRecord[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => getLikedOrnamentIds());

  // Online, Chat & Pairing state
  const [selfProfile, setSelfProfile] = useState<OnlineUser>(() => getOrCreateSelfProfile());
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [matchRequests, setMatchRequests] = useState<MatchRequest[]>([]);
  const [pairedPartnerId, setPairedPartnerId] = useState<string | null>(() =>
    getSavedPairedPartnerId()
  );
  const [selectedDmUser, setSelectedDmUser] = useState<OnlineUser | null>(null);
  const [socialOpen, setSocialOpen] = useState(false);
  const [socialTab, setSocialTab] = useState<SocialTab>('online');
  const [unreadMessages, setUnreadMessages] = useState(0);

  const socialOpenRef = useRef(socialOpen);
  socialOpenRef.current = socialOpen;

  // Modals & interactive selections
  const [hangModalOpen, setHangModalOpen] = useState(false);
  const [customBranchPosition, setCustomBranchPosition] = useState<[number, number, number] | null>(null);
  const [selectedOrnament, setSelectedOrnament] = useState<OrnamentRecord | null>(null);
  const [wallOpen, setWallOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  // Celebration stardust burst state
  const [celebrationBurst, setCelebrationBurst] = useState<{
    position: [number, number, number];
    key: number;
  } | null>(null);

  // Vietnamese toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, variant: ToastMessage['variant'] = 'gold') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Initial data load & Realtime sync for ornaments
  useEffect(() => {
    let active = true;

    void fetchOrnaments().then((data) => {
      if (active) setOrnaments(data);
    });

    const unsubscribe = subscribeRealtime({
      onOrnamentInsert: (incoming) => {
        setOrnaments((prev) =>
          prev.some((o) => o.id === incoming.id) ? prev : [incoming, ...prev]
        );
      },
      onOrnamentUpdate: (updated) => {
        setOrnaments((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
        setSelectedOrnament((curr) => (curr && curr.id === updated.id ? updated : curr));
      },
    });

    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Online Presence, Chat & Pairing Realtime Sync
  useEffect(() => {
    const unsubscribeSocial = subscribeSocial(selfProfile, {
      onOnlineUsersChange: (users) => {
        setOnlineUsers(users);
      },
      onMessagesLoaded: (loaded) => {
        setChatMessages(loaded);
      },
      onMessageReceived: (incoming) => {
        setChatMessages((prev) =>
          prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
        );
        if (!socialOpenRef.current && incoming.sender_id !== selfProfile.id) {
          setUnreadMessages((prev) => prev + 1);
        }
      },
      onMatchRequestsLoaded: (loaded) => {
        setMatchRequests(loaded);
      },
      onMatchRequestUpsert: (req) => {
        setMatchRequests((prev) => {
          const exists = prev.some((r) => r.id === req.id);
          return exists ? prev.map((r) => (r.id === req.id ? req : r)) : [req, ...prev];
        });

        if (req.to_user_id === selfProfile.id && req.status === 'pending') {
          pushToast(`${req.from_name} vừa gửi lời mời ghép đôi đêm Noel với bạn ❤️`, 'crimson');
        } else if (req.from_user_id === selfProfile.id && req.status === 'accepted') {
          savePairedPartnerId(req.to_user_id);
          setPairedPartnerId(req.to_user_id);
          audioEngine.playOrnamentChime();
          pushToast(`Chúc mừng! Bạn và ${req.to_name} đã ghép đôi đêm Noel ✨`, 'gold');
        }
      },
    });

    return unsubscribeSocial;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pairedPartner = useMemo(() => {
    if (!pairedPartnerId) return null;
    return onlineUsers.find((u) => u.id === pairedPartnerId) ?? null;
  }, [onlineUsers, pairedPartnerId]);

  const pendingIncomingCount = useMemo(
    () =>
      matchRequests.filter(
        (r) => r.to_user_id === selfProfile.id && r.status === 'pending'
      ).length,
    [matchRequests, selfProfile.id]
  );

  const socialBadgeCount = unreadMessages + pendingIncomingCount;

  const handleToggleAudio = useCallback(() => {
    const nextMuted = audioEngine.setMuted(!isMuted);
    setIsMuted(nextMuted);
    pushToast(
      nextMuted ? 'Đã tắt âm thanh nền' : 'Đang phát giai điệu hộp nhạc Giáng Sinh',
      'info'
    );
  }, [isMuted, pushToast]);

  const handleResetCamera = useCallback(() => {
    setCameraResetTrigger((prev) => prev + 1);
  }, []);

  const handleLaunchFireworks = useCallback(() => {
    setFireworkTrigger((prev) => prev + 1);
    pushToast('Pháo hoa Giáng Sinh đã được bắn lên bầu trời 🎆', 'gold');
  }, [pushToast]);

  const handleFireworkBurst = useCallback(() => {
    audioEngine.playFireworkBurst();
  }, []);

  const handleTreeBranchClick = useCallback((position: [number, number, number]) => {
    setCustomBranchPosition(position);
    setHangModalOpen(true);
  }, []);

  const handlePrimaryAction = useCallback(() => {
    setCustomBranchPosition(null);
    setHangModalOpen(true);
  }, []);

  const handleHangOrnament = useCallback(
    async (input: NewOrnamentInput) => {
      const created = await createOrnament(input, ornaments);
      setOrnaments((prev) =>
        prev.some((o) => o.id === created.id) ? prev : [created, ...prev]
      );
      setCelebrationBurst({
        position: [created.pos_x, created.pos_y, created.pos_z],
        key: Date.now(),
      });
      setFireworkTrigger((prev) => prev + 1);
      audioEngine.playOrnamentChime();
      pushToast(`Đã treo tấm thiệp của ${created.sender_name} lên cây thông ✨`, 'gold');
    },
    [ornaments, pushToast]
  );

  const handleLikeOrnament = useCallback(
    async (ornament: OrnamentRecord) => {
      if (likedIds.has(ornament.id)) return;
      const updated = await likeOrnament(ornament);
      setOrnaments((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setSelectedOrnament((curr) => (curr && curr.id === updated.id ? updated : curr));
      setLikedIds(getLikedOrnamentIds());
      pushToast(`Đã gửi hơi ấm đến tấm thiệp của ${ornament.sender_name} ❤️`, 'crimson');
    },
    [likedIds, pushToast]
  );

  const handleOpenSocial = useCallback(() => {
    setSocialOpen(true);
    setUnreadMessages(0);
    if (pendingIncomingCount > 0) {
      setSocialTab('pair');
    }
  }, [pendingIncomingCount]);

  const handleUpdateProfile = useCallback(
    (partial: Partial<Pick<OnlineUser, 'nickname' | 'avatar' | 'mood'>>) => {
      const updated = updateSelfProfile(selfProfile, partial);
      setSelfProfile(updated);
      setOnlineUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? updated : u))
      );
      broadcastSelfPresence(updated);
      pushToast('Đã cập nhật hồ sơ Noel của bạn ✨', 'info');
    },
    [selfProfile, pushToast]
  );

  const handleSendChatMessage = useCallback(
    async (roomId: string, content: string) => {
      try {
        const sent = await sendChatMessage(roomId, selfProfile, content);
        setChatMessages((prev) =>
          prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
        );
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Không thể gửi tin nhắn.', 'crimson');
      }
    },
    [selfProfile, pushToast]
  );

  const handleSendMatchRequest = useCallback(
    async (targetUser: OnlineUser) => {
      const req = await sendMatchRequest(selfProfile, targetUser);
      setMatchRequests((prev) =>
        prev.some((r) => r.id === req.id) ? prev : [req, ...prev]
      );
      pushToast(`Đã gửi lời mời ghép đôi tới ${targetUser.nickname}. Đang chờ bạn ấy đồng ý ❤️`, 'info');
    },
    [selfProfile, pushToast]
  );

  const handleRespondMatchRequest = useCallback(
    async (request: MatchRequest, status: 'accepted' | 'declined') => {
      const updated = await respondMatchRequest(request, status);
      setMatchRequests((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );

      if (status === 'accepted') {
        savePairedPartnerId(request.from_user_id);
        setPairedPartnerId(request.from_user_id);
        const partner = onlineUsers.find((u) => u.id === request.from_user_id) ?? null;
        if (partner) setSelectedDmUser(partner);
        audioEngine.playOrnamentChime();
        pushToast(`Bạn và ${request.from_name} đã trở thành Cặp Đôi Đêm Noel ✨❤️`, 'gold');
      }
    },
    [onlineUsers, pushToast]
  );

  const handleUnpair = useCallback(() => {
    unpairCurrentMatch();
    setPairedPartnerId(null);
    setSelectedDmUser(null);
    pushToast('Đã hủy ghép đôi hiện tại.', 'info');
  }, [pushToast]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050914] text-[#F4F7FC]">
      {/* Full-Bleed 3D WebGL Viewport */}
      <SceneCanvas
        isMobile={isMobile}
        cameraResetTrigger={cameraResetTrigger}
        fireworkTrigger={fireworkTrigger}
        onFireworkBurst={handleFireworkBurst}
        ornaments={ornaments}
        onlineCount={onlineUsers.length}
        onSelectOrnament={setSelectedOrnament}
        onTreeBranchClick={handleTreeBranchClick}
        celebrationBurst={celebrationBurst}
      />

      {/* Edge-Anchored Top HUD */}
      <TopBar
        ornamentCount={ornaments.length}
        onlineCount={onlineUsers.length}
        socialBadgeCount={socialBadgeCount}
        isMuted={isMuted}
        onToggleAudio={handleToggleAudio}
        onLaunchFireworks={handleLaunchFireworks}
        onResetCamera={handleResetCamera}
        onOpenShare={() => setShareOpen(true)}
        onOpenSocial={handleOpenSocial}
      />

      {/* Edge-Anchored Bottom Action Dock */}
      <BottomDock
        socialBadgeCount={socialBadgeCount}
        onPrimaryAction={handlePrimaryAction}
        onOpenCommunityWall={() => setWallOpen(true)}
        onOpenSocial={handleOpenSocial}
      />

      {/* Toast Notification Stack */}
      <div className="pointer-events-none fixed right-3 top-24 z-40 flex max-w-xs flex-col gap-2 sm:right-5 sm:top-22 sm:max-w-sm">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 24, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              className={`glass-panel flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs font-medium shadow-xl ${
                toast.variant === 'crimson'
                  ? 'border-[#C92A42]/50 text-[#FFE5E9]'
                  : 'border-[#F5C76B]/40 text-[#F4F7FC]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#F5C76B]" />
              <span>{toast.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Modals & Drawers */}
      <HangOrnamentModal
        isOpen={hangModalOpen}
        customPosition={customBranchPosition}
        onClose={() => {
          setHangModalOpen(false);
          setCustomBranchPosition(null);
        }}
        onSubmit={handleHangOrnament}
      />

      <CardViewerModal
        ornament={selectedOrnament}
        hasLiked={selectedOrnament ? likedIds.has(selectedOrnament.id) : false}
        onClose={() => setSelectedOrnament(null)}
        onLike={handleLikeOrnament}
      />

      <CommunityWallDrawer
        isOpen={wallOpen}
        ornaments={ornaments}
        likedIds={likedIds}
        onClose={() => setWallOpen(false)}
        onSelectOrnament={(o) => setSelectedOrnament(o)}
      />

      <SocialLoungeDrawer
        isOpen={socialOpen}
        activeTab={socialTab}
        onChangeTab={(tab) => {
          setSocialTab(tab);
          setUnreadMessages(0);
        }}
        selfProfile={selfProfile}
        onlineUsers={onlineUsers}
        messages={chatMessages}
        matchRequests={matchRequests}
        pairedPartner={pairedPartner}
        selectedDmUser={selectedDmUser}
        onSelectDmUser={setSelectedDmUser}
        onUpdateProfile={handleUpdateProfile}
        onSendMessage={handleSendChatMessage}
        onSendMatchRequest={handleSendMatchRequest}
        onRespondMatchRequest={handleRespondMatchRequest}
        onUnpair={handleUnpair}
        onOpenShare={() => {
          setSocialOpen(false);
          setShareOpen(true);
        }}
        onClose={() => setSocialOpen(false)}
      />

      <ShareQRModal isOpen={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
