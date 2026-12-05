# Noel Lumina

**Public Interactive 3D Christmas Tree Plaza & Online Midnight Sanctuary**

Noel Lumina is a 60 FPS interactive 3D WebGL Christmas web application built with **React 19, Vite, TypeScript, Three.js (`@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`), Tailwind CSS, Framer Motion, Web Audio API**, and optional **Supabase Realtime** persistence.

---

## Highlights

- **Quảng Trường Cây Thông (Interactive Tree Plaza):**
  - 6-tier stylized evergreen pine tree with organic branch displacement, snow-dusted tips, warm-gold Bethlehem Star topper, wrapped gift boxes, and `InstancedMesh` spiral fairy lights.
  - 6 distinct 3D ornament types (`gold_bauble`, `crimson_bauble`, `crystal_snowflake`, `silver_bell`, `mini_star`, `ribbon_card`) positioned with non-overlapping Fibonacci golden-angle cone math (supports 250+ ornaments) plus double-click branch placement.
  - Hover sender tooltips, wax-seal greeting card viewer with persisted **"Gửi hơi ấm ❤️"** likes, golden stardust burst, and celesta chime SFX.
- **Lễ Đường Online (Midnight Sanctuary):**
  - Symmetrical Gothic ribbed arches, dark reflective nave floor, procedural glowing Stained-Glass Rose Window with volumetric light shafts, elevated altar with glowing Cross, minimalist golden Nativity silhouette (*Hang đá Giáng Sinh*), and festive garlands.
  - 48-slot interactive flickering candle rack (`InstancedMesh` wax bodies & brass cups) flanking the altar—click unlit candles to light a prayer or click lit candles to read community intentions.
  - Toggleable peaceful reflection ticker gently floating community prayers.
- **Zero-Asset Web Audio Synthesizer:**
  - Pure Web Audio API synthesis: music-box/celesta arpeggios in Tree mode, warm low-passed Cathedral Pipe Organ chords in Sanctuary mode, chime/bell SFX, muted by default until user gesture with smooth 1.5s crossfade.
- **Works Immediately Offline or Realtime Multi-User:**
  - Runs out-of-the-box with pre-seeded warm Vietnamese Christmas wishes (12) and prayers (10) in `localStorage` when `.env` is absent.
  - Automatically upgrades to multi-user live sync when Supabase environment variables are configured.

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

---

## Supabase Realtime Setup (Optional)

To enable live multi-user sync across all visitors:

1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard and run the full contents of [`supabase/schema.sql`](./supabase/schema.sql).
   - This creates `public.ornaments` and `public.prayers`, enables Row Level Security (RLS) with public policies, and adds both tables to the `supabase_realtime` publication.
3. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
4. Fill in your project credentials from **Project Settings → API**:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```
5. Restart the dev server or redeploy.

---

## 1-Click Deployment

### Deploy to Cloudflare Pages

1. Push this repository to GitHub.
2. In the [Cloudflare Dashboard](https://dash.cloudflare.com/), go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Select your repository and configure:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. *(Optional)* Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Environment variables**.
5. Click **Save and Deploy**.

### Deploy to Vercel

1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Vercel auto-detects **Vite** (`npm run build` → `dist`).
4. *(Optional)* Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in **Environment Variables**.
5. Click **Deploy**.
