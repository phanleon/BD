import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { NewOrnamentInput, OrnamentRecord } from '../types';
import { findNextAvailableTreePosition, projectPointToTreeSurface } from '../utils/fibonacciTree';
import {
  getRemainingCooldownSeconds,
  recordSubmissionTimestamp,
  sanitizeText,
} from '../utils/sanitize';

const ORNAMENTS_STORAGE_KEY = 'noel_lumina_ornaments_real_v2';
const LIKED_IDS_STORAGE_KEY = 'noel_lumina_liked_ornaments_v2';
const DATA_BROADCAST_CHANNEL = 'noel_lumina_data_real';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const hasSupabaseConfig =
  Boolean(supabaseUrl && supabaseUrl.trim().startsWith('http')) &&
  Boolean(supabaseAnonKey && supabaseAnonKey.trim().length > 20);

const supabase: SupabaseClient | null = hasSupabaseConfig
  ? createClient(supabaseUrl!.trim(), supabaseAnonKey!.trim())
  : null;

export const isRealtimeBackendEnabled = Boolean(supabase);

type DataBroadcastPayload =
  | { type: 'ornament_insert'; ornament: OrnamentRecord }
  | { type: 'ornament_update'; ornament: OrnamentRecord };

let activeDataChannel: BroadcastChannel | null = null;

function postDataBroadcast(payload: DataBroadcastPayload): void {
  try {
    activeDataChannel?.postMessage(payload);
  } catch {
    // Ignore broadcast errors
  }
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadLocalOrnaments(): OrnamentRecord[] {
  try {
    const raw = window.localStorage.getItem(ORNAMENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OrnamentRecord[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse errors
  }
  return [];
}

function saveLocalOrnaments(items: OrnamentRecord[]): void {
  try {
    window.localStorage.setItem(ORNAMENTS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLikedOrnamentIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(LIKED_IDS_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveLikedOrnamentId(id: string): void {
  try {
    const current = getLikedOrnamentIds();
    current.add(id);
    window.localStorage.setItem(LIKED_IDS_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchOrnaments(): Promise<OrnamentRecord[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('ornaments')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(260);

    if (!error && data) {
      return data as OrnamentRecord[];
    }
    console.warn('[Noel Lumina] Supabase fetchOrnaments fallback to localStorage:', error?.message);
  }
  return loadLocalOrnaments();
}

export async function createOrnament(
  input: NewOrnamentInput,
  existingOrnaments: OrnamentRecord[]
): Promise<OrnamentRecord> {
  const remaining = getRemainingCooldownSeconds('ornament');
  if (remaining > 0) {
    throw new Error(`Bạn vừa treo một tấm thiệp rồi. Vui lòng đợi ${remaining} giây nữa nhé.`);
  }

  const sender_name = sanitizeText(input.sender_name, 40);
  const message = sanitizeText(input.message, 280);

  if (!sender_name) {
    throw new Error('Vui lòng nhập tên người gửi.');
  }
  if (!message) {
    throw new Error('Vui lòng viết lời chúc ấm áp trước khi treo lên cây.');
  }

  const existingCoords = existingOrnaments.map(
    (o): [number, number, number] => [o.pos_x, o.pos_y, o.pos_z]
  );

  const [pos_x, pos_y, pos_z] = input.customPosition
    ? projectPointToTreeSurface(input.customPosition)
    : findNextAvailableTreePosition(existingCoords);

  const payload = {
    sender_name,
    message,
    ornament_type: input.ornament_type,
    color_hex: input.color_hex || '#F5C76B',
    pos_x,
    pos_y,
    pos_z,
    likes: 0,
  };

  if (supabase) {
    const { data, error } = await supabase
      .from('ornaments')
      .insert(payload)
      .select('*')
      .single();

    if (!error && data) {
      recordSubmissionTimestamp('ornament');
      return data as OrnamentRecord;
    }
    console.warn('[Noel Lumina] Supabase insert ornament fallback:', error?.message);
  }

  const created: OrnamentRecord = {
    id: generateLocalId('orn'),
    ...payload,
    created_at: new Date().toISOString(),
  };

  const current = loadLocalOrnaments();
  const next = [created, ...current];
  saveLocalOrnaments(next);
  postDataBroadcast({ type: 'ornament_insert', ornament: created });
  recordSubmissionTimestamp('ornament');
  return created;
}

export async function likeOrnament(ornament: OrnamentRecord): Promise<OrnamentRecord> {
  const liked = getLikedOrnamentIds();
  if (liked.has(ornament.id)) {
    return ornament;
  }

  const nextLikes = (ornament.likes ?? 0) + 1;

  if (supabase) {
    const { data, error } = await supabase
      .from('ornaments')
      .update({ likes: nextLikes })
      .eq('id', ornament.id)
      .select('*')
      .single();

    if (!error && data) {
      saveLikedOrnamentId(ornament.id);
      return data as OrnamentRecord;
    }
    console.warn('[Noel Lumina] Supabase likeOrnament fallback:', error?.message);
  }

  const current = loadLocalOrnaments();
  const updatedRecord: OrnamentRecord = { ...ornament, likes: nextLikes };
  const next = current.map((item) => (item.id === ornament.id ? updatedRecord : item));
  saveLocalOrnaments(next);
  saveLikedOrnamentId(ornament.id);
  postDataBroadcast({ type: 'ornament_update', ornament: updatedRecord });
  return updatedRecord;
}

export interface RealtimeHandlers {
  onOrnamentInsert: (ornament: OrnamentRecord) => void;
  onOrnamentUpdate: (ornament: OrnamentRecord) => void;
}

export function subscribeRealtime(handlers: RealtimeHandlers): () => void {
  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(DATA_BROADCAST_CHANNEL);
    activeDataChannel = bc;
    bc.onmessage = (event: MessageEvent<DataBroadcastPayload>) => {
      const payload = event.data;
      if (!payload) return;
      if (payload.type === 'ornament_insert') {
        handlers.onOrnamentInsert(payload.ornament);
      } else if (payload.type === 'ornament_update') {
        handlers.onOrnamentUpdate(payload.ornament);
      }
    };
  }

  let channel: RealtimeChannel | null = null;
  if (supabase) {
    channel = supabase
      .channel('noel-lumina-live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'ornaments' },
        (payload) => {
          if (payload.new) {
            handlers.onOrnamentInsert(payload.new as OrnamentRecord);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'ornaments' },
        (payload) => {
          if (payload.new) {
            handlers.onOrnamentUpdate(payload.new as OrnamentRecord);
          }
        }
      )
      .subscribe();
  }

  return () => {
    if (bc) {
      bc.close();
      if (activeDataChannel === bc) activeDataChannel = null;
    }
    if (supabase && channel) {
      void supabase.removeChannel(channel);
    }
  };
}
