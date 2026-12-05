import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import {
  AVATAR_OPTIONS,
  MOOD_OPTIONS,
  type ChatMessage,
  type MatchRequest,
  type OnlineUser,
} from '../types';
import { sanitizeText } from '../utils/sanitize';

const SESSION_PROFILE_KEY = 'noel_lumina_session_profile_v2';
const CHAT_STORAGE_KEY = 'noel_lumina_chat_v2';
const MATCH_STORAGE_KEY = 'noel_lumina_matches_v2';
const PAIR_SESSION_KEY = 'noel_lumina_pair_partner_v2';
const BROADCAST_CHANNEL_NAME = 'noel_lumina_social_real';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const hasSupabaseConfig =
  Boolean(supabaseUrl && supabaseUrl.trim().startsWith('http')) &&
  Boolean(supabaseAnonKey && supabaseAnonKey.trim().length > 20);

const supabase: SupabaseClient | null = hasSupabaseConfig
  ? createClient(supabaseUrl!.trim(), supabaseAnonKey!.trim())
  : null;

export const isRealtimeSocialEnabled = Boolean(supabase);

const ACCENT_COLORS = ['#F5C76B', '#C92A42', '#64B5F6', '#81C784', '#FFB74D', '#CE93D8'];

const ICEBREAKERS: string[] = [
  'Kỷ niệm Giáng Sinh nào khiến bạn nhớ mãi không quên?',
  'Đêm Noel này bạn thích nhâm nhi cacao nóng hay trà gừng ấm hơn?',
  'Nếu được treo một điều ước thầm kín lên ngọn cây thông, bạn sẽ ước điều gì?',
  'Bài hát Giáng Sinh nào luôn khiến bạn mỉm cười mỗi khi giai điệu vang lên?',
  'Điều tuyệt vời nhất đã đến với bạn trong năm nay là gì?',
  'Giáng Sinh năm nay bạn đang ở bên gia đình hay đón lễ cùng bạn bè?',
];

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getPrivateRoomId(idA: string, idB: string): string {
  const [first, second] = [idA, idB].sort();
  return `dm:${first}:${second}`;
}

export function getChristmasIcebreaker(): string {
  return ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)];
}

/**
 * Stores each browser tab / visitor's identity in sessionStorage so two tabs
 * or two devices are always distinct real visitors who can chat and pair live.
 */
export function getOrCreateSelfProfile(): OnlineUser {
  try {
    const raw = window.sessionStorage.getItem(SESSION_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OnlineUser;
      if (parsed && parsed.id && parsed.nickname) {
        return {
          ...parsed,
          isSelf: true,
          lastSeen: new Date().toISOString(),
        };
      }
    }
  } catch {
    // Fallback to generating fresh session profile
  }

  const randomSuffix = Math.floor(100 + Math.random() * 899);
  const avatar = AVATAR_OPTIONS[Math.floor(Math.random() * AVATAR_OPTIONS.length)];
  const accentColor = ACCENT_COLORS[Math.floor(Math.random() * ACCENT_COLORS.length)];
  const profile: OnlineUser = {
    id: generateId('visitor'),
    nickname: `Khách Noel #${randomSuffix}`,
    avatar,
    accentColor,
    mood: MOOD_OPTIONS[0],
    isSelf: true,
    lastSeen: new Date().toISOString(),
    pairedWithId: null,
  };

  saveSelfProfile(profile);
  return profile;
}

function saveSelfProfile(profile: OnlineUser): void {
  try {
    window.sessionStorage.setItem(SESSION_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

export function updateSelfProfile(
  current: OnlineUser,
  partial: Partial<Pick<OnlineUser, 'nickname' | 'avatar' | 'mood' | 'pairedWithId'>>
): OnlineUser {
  const cleanNickname =
    partial.nickname !== undefined
      ? sanitizeText(partial.nickname, 40) || current.nickname
      : current.nickname;

  const updated: OnlineUser = {
    ...current,
    ...partial,
    nickname: cleanNickname,
    isSelf: true,
    lastSeen: new Date().toISOString(),
  };
  saveSelfProfile(updated);
  return updated;
}

function loadLocalMessages(): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback
  }
  return [];
}

function saveLocalMessages(messages: ChatMessage[]): void {
  try {
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-150)));
  } catch {
    // Ignore storage quota
  }
}

function loadLocalMatchRequests(): MatchRequest[] {
  try {
    const raw = window.localStorage.getItem(MATCH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MatchRequest[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback
  }
  return [];
}

function saveLocalMatchRequests(requests: MatchRequest[]): void {
  try {
    window.localStorage.setItem(MATCH_STORAGE_KEY, JSON.stringify(requests.slice(-60)));
  } catch {
    // Ignore storage quota
  }
}

export function getSavedPairedPartnerId(): string | null {
  try {
    return window.sessionStorage.getItem(PAIR_SESSION_KEY);
  } catch {
    return null;
  }
}

export function savePairedPartnerId(partnerId: string | null): void {
  try {
    if (partnerId) {
      window.sessionStorage.setItem(PAIR_SESSION_KEY, partnerId);
    } else {
      window.sessionStorage.removeItem(PAIR_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota
  }
}

export interface SocialSubscriptionCallbacks {
  onOnlineUsersChange: (users: OnlineUser[]) => void;
  onMessagesLoaded: (messages: ChatMessage[]) => void;
  onMessageReceived: (message: ChatMessage) => void;
  onMatchRequestsLoaded: (requests: MatchRequest[]) => void;
  onMatchRequestUpsert: (request: MatchRequest) => void;
}

type BroadcastPayload =
  | { type: 'presence_ping'; user: OnlineUser }
  | { type: 'presence'; user: OnlineUser }
  | { type: 'presence_leave'; userId: string }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'match'; request: MatchRequest };

let activeBroadcastChannel: BroadcastChannel | null = null;
let activePresenceChannel: RealtimeChannel | null = null;

function postBroadcast(payload: BroadcastPayload): void {
  try {
    activeBroadcastChannel?.postMessage(payload);
  } catch {
    // Ignore broadcast failures
  }
}

export function broadcastSelfPresence(self: OnlineUser): void {
  postBroadcast({ type: 'presence', user: self });
  if (activePresenceChannel) {
    void activePresenceChannel.track({
      ...self,
      isSelf: false,
      lastSeen: new Date().toISOString(),
    });
  }
}

/**
 * Subscribes strictly to real online visitors via Supabase Realtime Presence (across devices)
 * and BroadcastChannel (instant sync across local browser tabs). Zero fake bots.
 */
export function subscribeSocial(
  initialSelf: OnlineUser,
  callbacks: SocialSubscriptionCallbacks
): () => void {
  let active = true;
  const realPeers = new Map<string, OnlineUser>();
  let currentSelf = initialSelf;

  const emitRealUsers = () => {
    if (!active) return;
    const peers = Array.from(realPeers.values()).filter((u) => u.id !== currentSelf.id);
    callbacks.onOnlineUsersChange([{ ...currentSelf, isSelf: true }, ...peers]);
  };

  // Initial local load
  callbacks.onMessagesLoaded(loadLocalMessages());
  callbacks.onMatchRequestsLoaded(loadLocalMatchRequests());
  emitRealUsers();

  // Setup BroadcastChannel for instant multi-tab real-visitor sync
  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    activeBroadcastChannel = bc;

    bc.onmessage = (event: MessageEvent<BroadcastPayload>) => {
      const payload = event.data;
      if (!payload) return;

      if (payload.type === 'presence_ping') {
        if (payload.user.id !== currentSelf.id) {
          realPeers.set(payload.user.id, { ...payload.user, isSelf: false });
          emitRealUsers();
          // Immediately announce ourselves back to the newly joined visitor
          currentSelf = getOrCreateSelfProfile();
          postBroadcast({ type: 'presence', user: currentSelf });
        }
      } else if (payload.type === 'presence') {
        if (payload.user.id !== currentSelf.id) {
          realPeers.set(payload.user.id, { ...payload.user, isSelf: false });
          emitRealUsers();
        }
      } else if (payload.type === 'presence_leave') {
        if (realPeers.delete(payload.userId)) {
          emitRealUsers();
        }
      } else if (payload.type === 'chat') {
        const list = loadLocalMessages();
        if (!list.some((m) => m.id === payload.message.id)) {
          saveLocalMessages([...list, payload.message]);
        }
        callbacks.onMessageReceived(payload.message);
      } else if (payload.type === 'match') {
        const list = loadLocalMatchRequests();
        const exists = list.some((r) => r.id === payload.request.id);
        const next = exists
          ? list.map((r) => (r.id === payload.request.id ? payload.request : r))
          : [payload.request, ...list];
        saveLocalMatchRequests(next);
        callbacks.onMatchRequestUpsert(payload.request);
      }
    };

    bc.postMessage({ type: 'presence_ping', user: currentSelf } satisfies BroadcastPayload);
  }

  const heartbeatId = window.setInterval(() => {
    currentSelf = getOrCreateSelfProfile();
    postBroadcast({ type: 'presence', user: currentSelf });

    // Prune stale local tab peers (>12s without heartbeat)
    const now = Date.now();
    let removed = false;
    for (const [id, peer] of realPeers.entries()) {
      if (now - new Date(peer.lastSeen).getTime() > 12_000) {
        realPeers.delete(id);
        removed = true;
      }
    }
    if (removed) emitRealUsers();
  }, 4000);

  // Supabase Realtime + Presence for live multi-device public visitors
  let dbChannel: RealtimeChannel | null = null;
  let presenceChannel: RealtimeChannel | null = null;

  if (supabase) {
    void supabase
      .from('chat_messages')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(120)
      .then(({ data, error }) => {
        if (!error && data && active) {
          callbacks.onMessagesLoaded(data as ChatMessage[]);
        }
      });

    void supabase
      .from('match_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60)
      .then(({ data, error }) => {
        if (!error && data && active) {
          callbacks.onMatchRequestsLoaded(data as MatchRequest[]);
        }
      });

    presenceChannel = supabase.channel('noel-lumina-presence', {
      config: { presence: { key: initialSelf.id } },
    });
    activePresenceChannel = presenceChannel;

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        if (!presenceChannel || !active) return;
        const state = presenceChannel.presenceState<OnlineUser>();
        const activeSupabaseIds = new Set<string>();
        for (const entries of Object.values(state)) {
          for (const entry of entries) {
            if (entry.id && entry.id !== currentSelf.id) {
              activeSupabaseIds.add(entry.id);
              realPeers.set(entry.id, { ...entry, isSelf: false });
            }
          }
        }
        // Remove peers that left Supabase Presence
        for (const id of Array.from(realPeers.keys())) {
          if (!activeSupabaseIds.has(id)) {
            realPeers.delete(id);
          }
        }
        emitRealUsers();
      })
      .on('presence', { event: 'leave' }, ({ leftPresences }) => {
        for (const left of leftPresences as unknown as OnlineUser[]) {
          if (left?.id) realPeers.delete(left.id);
        }
        emitRealUsers();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && presenceChannel) {
          void presenceChannel.track({
            ...currentSelf,
            isSelf: false,
            lastSeen: new Date().toISOString(),
          });
        }
      });

    dbChannel = supabase
      .channel('noel-lumina-social-db')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        (payload) => {
          if (payload.new && active) {
            callbacks.onMessageReceived(payload.new as ChatMessage);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_requests' },
        (payload) => {
          if (payload.new && active) {
            callbacks.onMatchRequestUpsert(payload.new as MatchRequest);
          }
        }
      )
      .subscribe();
  }

  const handleBeforeUnload = () => {
    postBroadcast({ type: 'presence_leave', userId: currentSelf.id });
  };
  window.addEventListener('beforeunload', handleBeforeUnload);

  return () => {
    active = false;
    window.clearInterval(heartbeatId);
    window.removeEventListener('beforeunload', handleBeforeUnload);
    postBroadcast({ type: 'presence_leave', userId: currentSelf.id });

    if (bc) {
      bc.close();
      if (activeBroadcastChannel === bc) activeBroadcastChannel = null;
    }
    if (supabase && presenceChannel) {
      void supabase.removeChannel(presenceChannel);
      if (activePresenceChannel === presenceChannel) activePresenceChannel = null;
    }
    if (supabase && dbChannel) {
      void supabase.removeChannel(dbChannel);
    }
  };
}

export async function sendChatMessage(
  roomId: string,
  self: OnlineUser,
  rawContent: string
): Promise<ChatMessage> {
  const content = sanitizeText(rawContent, 300);
  if (!content) {
    throw new Error('Vui lòng nhập nội dung tin nhắn.');
  }

  const payload = {
    room_id: roomId,
    sender_id: self.id,
    sender_name: self.nickname,
    sender_avatar: self.avatar,
    content,
  };

  if (supabase) {
    const { data, error } = await supabase
      .from('chat_messages')
      .insert(payload)
      .select('*')
      .single();

    if (!error && data) {
      return data as ChatMessage;
    }
  }

  const created: ChatMessage = {
    id: generateId('msg'),
    ...payload,
    created_at: new Date().toISOString(),
  };
  const next = [...loadLocalMessages(), created];
  saveLocalMessages(next);
  postBroadcast({ type: 'chat', message: created });
  return created;
}

export async function sendMatchRequest(
  self: OnlineUser,
  targetUser: OnlineUser
): Promise<MatchRequest> {
  const payload = {
    from_user_id: self.id,
    from_name: self.nickname,
    from_avatar: self.avatar,
    to_user_id: targetUser.id,
    to_name: targetUser.nickname,
    status: 'pending' as const,
  };

  if (supabase) {
    const { data, error } = await supabase
      .from('match_requests')
      .insert(payload)
      .select('*')
      .single();

    if (!error && data) {
      return data as MatchRequest;
    }
  }

  const created: MatchRequest = {
    id: generateId('match'),
    ...payload,
    created_at: new Date().toISOString(),
  };
  const next = [created, ...loadLocalMatchRequests()];
  saveLocalMatchRequests(next);
  postBroadcast({ type: 'match', request: created });
  return created;
}

export async function respondMatchRequest(
  request: MatchRequest,
  status: 'accepted' | 'declined'
): Promise<MatchRequest> {
  const updated: MatchRequest = { ...request, status };

  if (supabase) {
    const { data, error } = await supabase
      .from('match_requests')
      .update({ status })
      .eq('id', request.id)
      .select('*')
      .single();

    if (!error && data) {
      return data as MatchRequest;
    }
  }

  const list = loadLocalMatchRequests();
  const next = list.map((r) => (r.id === request.id ? updated : r));
  saveLocalMatchRequests(next);
  postBroadcast({ type: 'match', request: updated });
  return updated;
}

export function unpairCurrentMatch(): void {
  savePairedPartnerId(null);
}
