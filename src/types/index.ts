export type OrnamentType =
  | 'gold_bauble'
  | 'crimson_bauble'
  | 'crystal_snowflake'
  | 'silver_bell'
  | 'mini_star'
  | 'ribbon_card'
  | 'candy_cane'
  | 'christmas_stocking';

export interface OrnamentRecord {
  id: string;
  sender_name: string;
  message: string;
  ornament_type: OrnamentType;
  color_hex: string;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  likes: number;
  created_at: string;
}

export interface NewOrnamentInput {
  sender_name: string;
  message: string;
  ornament_type: OrnamentType;
  color_hex: string;
  customPosition?: [number, number, number];
}

export interface ToastMessage {
  id: string;
  text: string;
  variant: 'gold' | 'crimson' | 'info';
}

export interface OrnamentOptionMeta {
  type: OrnamentType;
  label: string;
  subtitle: string;
  defaultColor: string;
}

export const ORNAMENT_OPTIONS: OrnamentOptionMeta[] = [
  {
    type: 'gold_bauble',
    label: 'Châu Vàng Kim',
    subtitle: 'Ánh sáng ấm áp',
    defaultColor: '#F5C76B',
  },
  {
    type: 'crimson_bauble',
    label: 'Châu Nhung Đỏ',
    subtitle: 'Lời chúc nồng ấm',
    defaultColor: '#C92A42',
  },
  {
    type: 'crystal_snowflake',
    label: 'Bông Tuyết Pha Lê',
    subtitle: 'Tinh khôi đêm đông',
    defaultColor: '#DCEEFF',
  },
  {
    type: 'silver_bell',
    label: 'Chuông Bạc',
    subtitle: 'Vang vọng bình an',
    defaultColor: '#D6DEE8',
  },
  {
    type: 'mini_star',
    label: 'Ngôi Sao Nhỏ',
    subtitle: 'Ước nguyện rạng ngời',
    defaultColor: '#FFE08A',
  },
  {
    type: 'ribbon_card',
    label: 'Thiệp Nơ Đỏ',
    subtitle: 'Thư tay trao gửi',
    defaultColor: '#9E1B32',
  },
  {
    type: 'candy_cane',
    label: 'Kẹo Gậy Noel',
    subtitle: 'Ngọt ngào mùa đông',
    defaultColor: '#E0243C',
  },
  {
    type: 'christmas_stocking',
    label: 'Tất Giáng Sinh',
    subtitle: 'Đong đầy quà nhỏ',
    defaultColor: '#B81424',
  },
];

export interface OnlineUser {
  id: string;
  nickname: string;
  avatar: string;
  accentColor: string;
  mood: string;
  isSelf?: boolean;
  lastSeen: string;
  pairedWithId?: string | null;
}

export interface ChatMessage {
  id: string;
  room_id: string;
  sender_id: string;
  sender_name: string;
  sender_avatar: string;
  content: string;
  created_at: string;
  isSystem?: boolean;
}

export interface MatchRequest {
  id: string;
  from_user_id: string;
  from_name: string;
  from_avatar: string;
  to_user_id: string;
  to_name: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

export const MOOD_OPTIONS: string[] = [
  'Tìm bạn trò chuyện',
  'Muốn ghép đôi đêm Noel',
  'Nghe nhạc & ngắm cây thông',
  'Gửi lời chúc bình an',
];

export const AVATAR_OPTIONS: string[] = ['🎄', '❄️', '🦌', '🎅', '⭐', '🕯️', '🎁', '☃️'];
