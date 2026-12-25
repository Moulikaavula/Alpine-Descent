# Alpine Descent

A stylized 3D downhill skiing game built with Three.js — carve down scenic alpine slopes, launch off jumps, chain spins, flips, and grabs, and chase high scores across multiple handcrafted mountain runs.

## Features

- **Multiple Handcrafted Maps** — Distinct alpine runs with varied terrain profiles, jump lines, slalom gates, trees, rocks, and lighting moods.
- **Responsive Skiing Physics & Carving** — Dynamic edge carving, tucking for extra speed, braking, jump timing, and aerial rotation.
- **Trick & Combo System** — Spin (`Q`/`E` or `J`/`L`), frontflip/backflip (`W`/`S` in mid-air), grab (`Shift` or `K`), and chain tricks for combo multipliers.
- **Dual Camera Modes** — Smooth third-person chase camera with dynamic speed-based FOV and carving tilt, plus a First-Person / Helmet Cam (`C`).
- **Live Scenic Title Screen** — Animated camera orbit over the currently selected mountain run behind the main menu.
- **Graphics Quality Presets** — `Low`, `Medium`, `High`, and `Ultra` presets controlling shadow maps, pixel ratio, fog/draw distance, and snow particles (saved to `localStorage`).
- **Local Best Scores** — High scores are automatically persisted per map in `localStorage`.
- **Synthesized Web Audio** — Procedural wind, carving snow, jump, landing, and trick sounds with no external audio files required.
- **Mobile & Touch Support** — On-screen touch controls for steering, tucking, braking, jumping, and tricks.

## Controls & Tricks Guide

| Action | Keyboard |
| :--- | :--- |
| Steer Left / Right | `A` / `D` or `←` / `→` |
| Tuck (Speed Boost) | `W` or `↑` (on ground) |
| Brake / Slow Down | `S` or `↓` (on ground) |
| Jump | `Space` |
| Spin Left / Right (in air) | `Q` / `E` or `J` / `L` |
| Frontflip / Backflip (in air) | `W` / `S` or `↑` / `↓` (in air) |
| Grab (in air) | `Shift` or `K` |
| Toggle Camera (Chase / Helmet) | `C` |
| Quick Restart | `R` |
| Pause / Resume | `P` or `Esc` |

> **Tip:** Land cleanly aligned with the slope to bank your trick combo multiplier. Spinning, flipping, and grabbing in the same jump stacks points fast!

## Maps

Choose from multiple alpine runs right on the title screen. Each map tracks its own personal best score in your browser's `localStorage`.

- **Select any map** from the main menu to preview it live in the background before dropping in.
- Best scores and your chosen graphics preset are saved automatically across sessions.

## Graphics Settings

Switch presets anytime from the menu or pause screen:

| Preset | Shadows | Pixel Ratio | Draw Distance / Fog | Snow Particles |
| :--- | :--- | :--- | :--- | :--- |
| **Low** | Off | 1.0× | Short | Reduced |
| **Medium** | 1024×1024 | Up to 1.25× | Standard | Standard |
| **High** | 2048×2048 | Up to 1.5× | Far | Full |
| **Ultra** | 4096×4096 | Up to 2.0× | Maximum | Maximum |

## Running Locally

Because the game uses ES modules (`type="module"`), serve the folder over a local HTTP server instead of opening `index.html` directly via `file://`:

```bash
# Using Python 3
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Deploying to GitHub Pages

1. **Create a new repository** on [GitHub](https://github.com/new) (for example, `alpine-descent`). Leave it empty (no README/license needed).
2. **Push your files** from this project folder:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Alpine Descent"
   git branch -M main
   git remote add origin https://github.com/<your-username>/alpine-descent.git
   git push -u origin main
   ```
3. **Enable GitHub Pages**:
   - Open your repository on GitHub and go to **Settings → Pages**.
   - Under **Build and deployment → Source**, choose **Deploy from a branch**.
   - Select the **`main`** branch and **`/ (root)`** folder, then click **Save**.
4. **Play online**:
   - Wait 1–2 minutes for the build to finish.
   - Your game will be live at `https://<your-username>.github.io/alpine-descent/`.
