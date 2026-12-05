# PROJECT EXECUTION PLAN: NOEL LUMINA
> **Public Interactive 3D Christmas Tree Plaza & Online Midnight Sanctuary**

## 1. AGENT ROLE & CORE DIRECTIVES
You are a **Senior Creative Frontend Engineer & 3D WebGL Architect**. Your objective is to build, verify, and prepare for public deployment a high-craft, 60 FPS interactive 3D Christmas web application named **Noel Lumina**.

- **User-Facing Language:** 100% natural, warm **Vietnamese** (all UI buttons, modals, tooltips, labels, notifications, and seed content).
- **Codebase & Technical Language:** **English** (file names, variables, TypeScript interfaces, code comments).
- **Core User Experience:**
  1. **Quảng Trường Cây Thông (Interactive Tree Plaza):** Public visitors explore a 3D Christmas tree, hang custom ornaments with greeting cards, and read/like cards hung by others in real time.
  2. **Lễ Đường Online (Midnight Sanctuary):** Visitors seamlessly transition into a sacred 3D Gothic cathedral, light interactive prayer candles, submit intentions, and experience peaceful synthesized Christmas organ/chime acoustics.

---

## 2. TECH STACK & PROJECT STRUCTURE

### 2.1 Dependencies
Scaffold with **Vite + React 19 + TypeScript**:
- **UI & Styling:** `tailwindcss`, `framer-motion`, `lucide-react`
- **3D & Post-Processing:** `three`, `@types/three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `postprocessing`
- **Realtime Backend:** `@supabase/supabase-js` (with automatic `localStorage` + seed data fallback if env vars are absent)
- **Sharing:** `qrcode.react`

### 2.2 Target Directory Structure
```text
noel-lumina/
├── index.html
├── .env.example
├── README.md
├── supabase/
│   └── schema.sql
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css
    ├── types/
    │   └── index.ts
    ├── utils/
    │   ├── fibonacciTree.ts      # Non-overlapping 3D cone placement math
    │   ├── sanitize.ts           # XSS strip & rate-limit helpers
    │   └── audioEngine.ts        # Zero-asset Web Audio API synthesizer
    ├── services/
    │   ├── seedData.ts           # Rich Vietnamese Christmas greetings & prayers
    │   └── dataService.ts        # Unified Supabase Realtime + localStorage fallback
    ├── components/
    │   ├── scene/
    │   │   ├── SceneCanvas.tsx       # Root R3F Canvas, Postprocessing Bloom, ToneMapping
    │   │   ├── SnowParticles.tsx     # GPU-pooled snowfall
    │   │   ├── TreeScene.tsx         # 3D Christmas Tree, fairy lights, gifts, ornaments
    │   │   └── SanctuaryScene.tsx    # 3D Cathedral arches, stained glass, 48-slot candle rack
    │   ├── hud/
    │   │   ├── TopBar.tsx            # Brand, live stats, Space Switcher, audio/share controls
    │   │   └── BottomDock.tsx        # Primary Gold CTA + community wall trigger
    │   └── modals/
    │       ├── HangOrnamentModal.tsx # Form to pick ornament type & write greeting
    │       ├── CardViewerModal.tsx   # Wax-seal greeting card viewer + Like button
    │       ├── LightCandleModal.tsx  # Form to light a prayer candle
    │       ├── CommunityWallDrawer.tsx # Scrollable list of greetings / prayers
    │       └── ShareQRModal.tsx      # Public link copy + QR code
```

---

## 3. DESIGN SYSTEM & SCIENTIFIC LAYOUT SPECIFICATION

### 3.1 Color Palette (60-30-10 Christmas Night Harmony)
- **60% Background (Midnight Velvet):** `#050914` → `#0B1528`
- **30% Surfaces & Structures:**
  - Tree Foliage: `#0E241C` to `#1B4736`
  - Glassmorphic HUD: `rgba(11, 21, 40, 0.65)` + `backdrop-filter: blur(16px)` + `1px solid rgba(245, 199, 107, 0.22)`
- **10% Luminous Accents:**
  - Candlelight Gold: `#F5C76B` / `#E5A93B` (Primary CTA, starlight, flames, active states)
  - Velvet Crimson: `#9E1B32` / `#C92A42` (Ornaments, ribbons, stained-glass highlights)
- **Typography:**
  - Primary Text: `#F4F7FC` (Frost White)
  - Secondary Text: `#A8B6CC` (Silver Mist)
  - Fonts (Google Fonts in `index.html`): `'Cormorant Garamond'` (headings) & `'Be Vietnam Pro'` (UI & Vietnamese body text).

### 3.2 Spatial & Layout Rules (STRICT)
1. **Full-Bleed 3D Viewport:** Canvas is `fixed inset-0 w-screen h-screen z-0`.
2. **Unobstructed Focal Zone:** Keep the central 60% of the screen completely free of static UI boxes so the 3D Tree and Cathedral Altar remain the hero.
3. **Edge-Anchored HUD (`z-10`):**
   - `Top-Left`: Brand ("Noel Lumina") + live counter pill (`{n} Thiệp · {m} Ngọn Nến`).
   - `Top-Center`: Segmented Space Switcher (`Cây Thông Noel` | `Lễ Đường Online`).
   - `Top-Right`: Audio Mute/Unmute, Reset Camera, Share QR.
   - `Bottom-Center`: Primary Gold CTA (`+ Treo Thiệp Lên Cây` or `Thắp Nến Cầu Nguyện`) + Secondary Glass button (`Tường Lời Chúc` / `Sổ Cầu Nguyện`).
4. **Mobile Responsiveness (`< 768px`):** Compact icon-only secondary buttons, bottom-sheet modals, and reduced snow particle count (600 vs 1,600 on desktop).

---

## 4. DETAILED 3D & FUNCTIONAL SPECIFICATIONS

### 4.1 Space A: Interactive Christmas Tree Plaza (`TreeScene.tsx`)
- **Procedural Tree:** 6 layered stylized pine tiers with subtle vertex displacement, snow-dusted tips, warm-gold Bethlehem Star topper with point light, and wrapped gift boxes around the base.
- **Spiral Fairy Lights:** `InstancedMesh` of warm gold & soft white bulbs spiraling around the tree with smooth sine-wave breathing glow.
- **6 Ornament Types:** `gold_bauble`, `crimson_bauble`, `crystal_snowflake`, `silver_bell`, `mini_star`, `ribbon_card`.
- **Placement:** Compute non-overlapping conical coordinates using `fibonacciTree.ts` (supports 250+ ornaments). Also support optional raycast click-to-place on the tree.
- **Interaction:** Hover scales ornament up + shows sender tooltip; click opens `CardViewerModal` with wax-seal styling and persisted "Gửi hơi ấm ❤️" like counter.
- **Celebration Effect:** Hanging a new ornament triggers a golden stardust particle burst + celesta chime.

### 4.2 Space B: Online Midnight Sanctuary (`SanctuaryScene.tsx`)
- **Architecture:** Symmetrical Gothic ribbed arches receding in depth, dark reflective nave floor, exponential midnight fog.
- **Stained-Glass Rose Window:** High above the altar; procedural radial stained-glass geometry/shader in sapphire, ruby, and gold, emitting soft translucent volumetric light shafts downward.
- **Altar Centerpiece:** Elevated altar with a warm-glowing Cross, minimalist golden Nativity silhouette (Hang đá Giáng Sinh), and festive garlands.
- **48-Slot Interactive Candle Rack:** Two tiered wrought-iron racks flanking the altar (`InstancedMesh` for wax bodies).
  - **Lit Candles:** Animated multi-layer flickering flame + warm point light pool; clicking shows the attached prayer intention.
  - **Unlit Candles:** Subtle hover shimmer; clicking opens `LightCandleModal` pre-selected to that slot.
- **Peaceful Reflection Overlay:** Optional toggleable translucent ticker gently floating recent community prayers.

### 4.3 Post-Processing & Audio
- **Renderer:** `ACESFilmicToneMapping` (`toneMappingExposure: 1.1`) + `@react-three/postprocessing` `Bloom` (`luminanceThreshold={0.82}`, `intensity={0.75}`, `mipmapBlur`).
- **Web Audio Engine (`audioEngine.ts`):** Zero external MP3 dependencies. Synthesize:
  - *Tree Mode:* Gentle music-box / celesta arpeggio loop + winter chime SFX on ornament hang.
  - *Sanctuary Mode:* Warm low-passed Cathedral Pipe Organ sustained liturgical chords + soft church bell SFX on candle lighting.
  - Default muted until user clicks the audio toggle; smooth 1.5s crossfade when switching spaces.

---

## 5. DATABASE SCHEMA & DATA SERVICE

### 5.1 Supabase SQL (`supabase/schema.sql`)
```sql
create table if not exists public.ornaments (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null check (char_length(sender_name) between 1 and 40),
  message text not null check (char_length(message) between 1 and 280),
  ornament_type text not null check (ornament_type in ('gold_bauble','crimson_bauble','crystal_snowflake','silver_bell','mini_star','ribbon_card')),
  color_hex text not null default '#F5C76B',
  pos_x real not null,
  pos_y real not null,
  pos_z real not null,
  likes integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.prayers (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null default 'Ẩn danh' check (char_length(sender_name) between 1 and 40),
  intention text not null check (char_length(intention) between 1 and 280),
  candle_slot integer not null check (candle_slot between 0 and 47),
  created_at timestamptz not null default now()
);

alter table public.ornaments enable row level security;
alter table public.prayers enable row level security;

create policy "Public read ornaments" on public.ornaments for select using (true);
create policy "Public insert ornaments" on public.ornaments for insert with check (true);
create policy "Public like ornaments" on public.ornaments for update using (true) with check (true);

create policy "Public read prayers" on public.prayers for select using (true);
create policy "Public insert prayers" on public.prayers for insert with check (true);
```

### 5.2 Data Service Behavior (`src/services/dataService.ts`)
- If `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` are present: connect to Supabase and subscribe to `postgres_changes` for live multi-user sync.
- If missing: seamlessly use `localStorage` pre-seeded with 12 warm Vietnamese Christmas greetings and 10 sample prayers.
- Sanitize all text inputs (strip HTML tags, trim) and enforce a 15-second client-side cooldown between submissions.

---

## 6. STEP-BY-STEP EXECUTION CHECKLIST

Execute sequentially. Do not skip verification gates.

- [ ] **Phase 1 — Project Foundation & Data Layer**
  - Initialize Vite + React + TS + Tailwind.
  - Configure Google Fonts & CSS variables in `index.html` and `src/index.css`.
  - Create `supabase/schema.sql`, `.env.example`, `src/types/index.ts`, `src/utils/fibonacciTree.ts`, `src/utils/sanitize.ts`, `src/services/seedData.ts`, and `src/services/dataService.ts`.
  - *Gate:* `npm run build` succeeds with 0 errors.

- [ ] **Phase 2 — 3D Christmas Tree Plaza**
  - Build `SceneCanvas.tsx`, `SnowParticles.tsx`, and `TreeScene.tsx`.
  - Implement procedural tree, instanced fairy lights, 6 ornament meshes, Fibonacci placement, hover/click raycasting, and Bloom post-processing.
  - *Gate:* Tree renders smoothly at 60 FPS with seeded ornaments clickable.

- [ ] **Phase 3 — 3D Online Midnight Sanctuary**
  - Build `SanctuaryScene.tsx` with Gothic arches, stained-glass rose window + volumetric rays, altar centerpiece, and 48-slot interactive flickering candle rack.
  - Implement smooth camera & fade transition between Tree and Sanctuary spaces.
  - *Gate:* Switching spaces works cleanly with zero WebGL context loss.

- [ ] **Phase 4 — HUD, Modals & Web Audio Engine**
  - Build `TopBar.tsx`, `BottomDock.tsx`, `HangOrnamentModal.tsx`, `CardViewerModal.tsx`, `LightCandleModal.tsx`, `CommunityWallDrawer.tsx`, and `ShareQRModal.tsx`.
  - Build `src/utils/audioEngine.ts` with synthesized Tree celesta and Sanctuary pipe organ + SFX.
  - Wire all forms to `dataService.ts` with toast feedback in Vietnamese.
  - *Gate:* End-to-end flows (hang ornament, like card, light candle, share QR, toggle audio) work completely.

- [ ] **Phase 5 — Final QA, Polish & Deployment Docs**
  - Run `npm run build` and verify zero TypeScript/bundler errors.
  - Check responsive layout at `1440x900` (desktop) and `390x844` (mobile) ensuring zero HUD overlap.
  - Write `README.md` with clear instructions for Supabase setup and 1-click deployment to Cloudflare Pages / Vercel.