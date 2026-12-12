<p align="center">
  <img src="./public/skritch-banner.svg" alt="Skritch — Hand-Drawn Canvas Renderer for OpenUI Lang" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Burn_The_Chat-Renderer_Track-1B1B1F?style=for-the-badge&labelColor=FFE599&color=1B1B1F" alt="Burn The Chat — Renderer Track" />
  <img src="https://img.shields.io/badge/DOM_Nodes-0-FFE599?style=for-the-badge&labelColor=1B1B1F" alt="0 DOM Nodes" />
  <img src="https://img.shields.io/badge/React_19_+_TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="React 19 + TypeScript" />
  <img src="https://img.shields.io/badge/HTML5_Canvas_+_RoughJS-E5A92E?style=for-the-badge&logo=html5&logoColor=1B1B1F" alt="HTML5 Canvas + RoughJS" />
  <img src="https://img.shields.io/badge/100%25_Client--Side-2F9E44?style=for-the-badge" alt="100% Client-Side" />
</p>

---

## What is Skritch?

**Skritch** is a **true non-DOM renderer** that compiles streaming **OpenUI Lang** directly into an interactive, hand-drawn **HTML5 `<canvas>` + `roughjs`** interface—complete with an infinite Excalidraw-grade sketching canvas, a built-in client-side Mermaid-to-Sketch converter, Wireframe-to-OpenUI synthesis, and universal BYOK AI streaming. Instead of generating HTML tags or React component trees for AI interfaces, Skritch computes layout boxes, caches procedural rough ink geometry, and dispatches live pointer, slider, toggle, tab, and text-input interactions straight onto a single 2D canvas surface.

---

## Demo Screenshots

| Interactive Showcase Canvas | AI-Generated Cloud Cost Calculator |
| :---: | :---: |
| <img src="./public/demo1.png" alt="Skritch Interactive Showcase Canvas" width="100%" /><br/><sub>Pre-loaded <strong>Pomodoro</strong> &amp; <strong>Budget</strong> OpenUI frames with live sliders, toggles, and checklists</sub> | <img src="./public/demo2.png" alt="AI GPU Cloud Cost Calculator" width="100%" /><br/><sub>Streamed via BYOK AI with interactive steppers, selects, sliders, and RoughJS <code>BarChart</code></sub> |
| **Warm Sketchbook Launch Tracker** | **Edge AI Pipeline + Live Code Drawer** |
| <img src="./public/demo3.png" alt="Product Launch Tracker on Warm Sketchbook Theme" width="100%" /><br/><sub><code>StatRing</code>, progress bars, and checklists styled with the <strong>Warm Sketchbook</strong> theme</sub> | <img src="./public/demo4.png" alt="Edge AI Vision Pipeline with Mermaid Diagram and Code Drawer" width="100%" /><br/><sub>Embedded RoughJS <code>Diagram</code>, multi-select controls, and live-synced OpenUI Lang code drawer</sub> |

---

## Why Non-DOM Canvas + OpenUI Lang?

- **Zero DOM Overhead:** Every `Button`, `Slider`, `Toggle`, `Checkbox`, `Tabs`, `Input`, `Select`, `Stepper`, `BarChart`, `Sparkline`, `Table`, and `StatRing` is rendered directly onto `<canvas>` through a custom 2D layout engine and inverse-camera-matrix hit-testing.
- **~67% Fewer Tokens vs JSON:** Compact line-oriented OpenUI Lang streams incrementally from any LLM—each newly parsed component animates onto paper stroke-by-stroke with zero malformed-JSON breakage.
- **60 FPS on 4GB RAM Hardware:** Procedural `roughjs` `Drawable` geometry is memoized by deterministic ink seed and layout signature, paired with a dirty-flag `requestAnimationFrame` loop and viewport frustum culling.

---

## Key Features

- **True Non-DOM Canvas Renderer & Reactive State Engine:** Parses `state` declarations, `@key` bindings, and `@{expr}` reactive formulas (`round`, `floor`, `ceil`, `abs`, `min`, `max`, `clamp`) so dragging a canvas slider or toggling a checkbox recomputes KPIs, tables, progress bars, and charts live at 60 FPS.
- **Infinite Creative Canvas:** Opens with 4 removable interactive OpenUI Frames (`Pomodoro`, `Budget`, `Habits`, `SaaS KPIs`) alongside a full hand-drawn toolset—**Rectangle, Diamond, Ellipse, Bound Arrow, Line, Freedraw Pen, Inline Text, Sticky Note, Eraser, Frame Tool, Image Paste, Laser Pointer, Bucket Fill, Lasso Selection, and Draw-to-Shape**.
- **Built-In Client-Side Mermaid-to-Sketch & Wireframe-to-OpenUI:** Compile Mermaid Flowcharts (`TD`/`LR`) and Sequence Diagrams into editable RoughJS canvas shapes or live OpenUI `Diagram` frames—and convert rough hand-sketched wireframes into working interactive OpenUI apps (with instant zero-API local fallback).
- **4 Drafting Themes & Per-Selection Properties Inspector:** Switch seamlessly between **Skritch Paper** (`#FFE599` / `#1B1B1F`), **Matte Chalkboard**, **Architect Blueprint**, and **Warm Sketchbook**, with full stroke/background color popovers, hachure/cross-hatch/solid fills, sloppiness, edges, opacity, font family (`Excalifont`, `Inter`, `JetBrains Mono`), layer ordering, and ink seed randomization scoped strictly to selected elements.
- **Universal BYOK SSE Streaming + 1-Click Fetch Models:** Stream live OpenUI Lang from **OpenUI Gateway**, **Google AI Studio**, **OpenRouter**, **OpenAI**, or **Local Ollama** with automatic `/models` discovery, searchable model picker, and live millisecond connection latency testing.
- **Instant Multi-Format Exports:** Export your entire canvas and interactive OpenUI frames as **2x Hi-DPI PNG (`.png`)**, **True Vector RoughJS SVG (`.svg`)**, or raw **OpenUI Lang Source (`.openui`)**.

---

## Architecture Pipeline

```text
┌──────────────────────┐    ┌──────────────────────────┐    ┌────────────────────────┐
│  OpenUI Lang Stream  │───▶│  Fault-Tolerant Parser   │───▶│  Reactive State Store  │
│  (BYOK SSE / Editor) │    │  (src/engine/parser.ts)  │    │  (src/engine/state.ts) │
└──────────────────────┘    └──────────────────────────┘    └───────────┬────────────┘
                                                                        │
                                                                        ▼
┌──────────────────────┐    ┌──────────────────────────┐    ┌────────────────────────┐
│  <canvas> Renderer   │◀───│ RoughJS Drawable Cache   │◀───│    2D Layout Engine    │
│  + Hit-Testing Engine│    │ (src/engine/renderer.ts) │    │ (src/engine/layout.ts) │
│  (interaction.ts)    │    │  (Seed-Memoized Ink)     │    │  (Stack / Row / Grid)  │
└──────────┬───────────┘    └──────────────────────────┘    └────────────────────────┘
           │
           └─── Pointer / Drag / Keyboard Events ──▶ Dispatch Actions ──▶ Re-Render Dirty Frame
```

---

## OpenUI Lang Grammar Reference

| Category | Primitives / Syntax | Example |
| :--- | :--- | :--- |
| **State** | `state <key> = <number \| "str" \| bool>` | `state mins = 25` |
| **Bindings & Math** | `@key`, `@{expr}` (`round`, `floor`, `ceil`, `abs`, `min`, `max`, `clamp`) | `sub="@{round(@done/@total*100)}% complete"` |
| **Actions** | `toggle(k)`, `set(k, v)`, `inc(k, n)`, `dec(k, n)`, `clear(k)`, `reset()` | `onClick=inc(sessions, 1); set(active, true)` |
| **Layout** | `Stack`, `Row`, `Grid`, `Card` | `Grid(cols=3, gap=14, children=[m1, m2, m3])` |
| **Interactive Controls** | `Button`, `Toggle`, `Slider`, `Checkbox`, `Tabs`, `Input`, `Select`, `Stepper` | `Slider(label="Focus", bind=@mins, min=5, max=60, unit=" min")` |
| **Data & Visuals** | `Metric`, `Progress`, `BarChart`, `Sparkline`, `StatRing`, `Table`, `Diagram`, `Badge`, `Divider`, `Text` | `BarChart(data=[@a, @b, @c], labels=["Q1", "Q2", "Q3"], prefix="$")` |

### Runnable 10-Line Example

```openui
state focus = 25
state sessions = 3
root = Stack(width=760, gap=14, children=[hdr, stats, ctrl])
hdr = Row(align="between", children=[title, badge])
title = Text(content="Pomodoro Sketch", size="2xl", weight="bold")
badge = Badge(label="@{focus}m Focus", tone="accent")
stats = Grid(cols=2, gap=12, children=[m1, ring])
m1 = Metric(label="Logged Minutes", value=@sessions*@focus, suffix=" min", tone="positive")
ring = StatRing(label="Daily Goal", value=@sessions*25, max=150, suffix="m", tone="accent")
ctrl = Card(title="Controls", children=[Slider(label="Interval", bind=@focus, min=10, max=60, step=5, unit="m"), Button(label="Log Session (+1)", variant="primary", onClick=inc(sessions, 1))])
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `V` | Select shapes & interact directly with OpenUI controls |
| `H` / `Space + Drag` | Hand tool — pan infinite canvas |
| `R` / `D` / `O` | Rectangle, Diamond, Ellipse |
| `A` / `L` / `P` | Bound Arrow, Line, Freedraw Pen |
| `T` / `N` / `E` | Inline Canvas Text, Sticky Note, Eraser |
| `F` | Frame Tool |
| `K` | Laser Pointer (fading presentation trail) |
| `B` | Bucket Fill |
| `Shift + X` | Draw to Shape (auto-snaps freehand strokes to crisp geometry) |
| `Del` / `Backspace` | Delete selected shapes or OpenUI Frames |
| `Ctrl + D` | Duplicate selected shapes or OpenUI Frames |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo canvas changes |
| `Shift + 1` | Zoom to fit all frames & shapes |

---

## Quick Start (Local Setup)

```bash
git clone https://github.com/Nirikshak01/skritch.git
cd skritch
npm install
npm run dev
```

Build a production bundle:

```bash
npm run build
```

---

## Universal BYOK API & Fetch Models Guide

Click the **API** button in the bottom-right bar (or **BYOK API Settings** inside the `≡` menu) to stream live OpenUI Lang from any OpenAI-compatible provider directly from your browser (`localStorage` only—no keys ever leave your client except to your chosen endpoint):

| Provider Preset | Base URL | Default Model | Notes |
| :--- | :--- | :--- | :--- |
| **OpenUI Gateway** | `https://api.thesys.dev/v1` | `google/gemini-3.6-flash-free` | Thesys OpenUI Gateway (`sk-th-...` key; `{author}/{model-slug}`) |
| **Google AI Studio (OpenAI Compat)** | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` | Use your Gemini API key from `aistudio.google.com` |
| **OpenRouter** | `https://openrouter.ai/api/v1` | `google/gemini-2.5-flash` | Multi-model routing via `openrouter.ai` |
| **OpenAI** | `https://api.openai.com/v1` | `gpt-4o-mini` | Direct OpenAI Chat Completions endpoint |
| **Local Ollama** | `http://localhost:11434/v1` | `llama3.2` | Local private inference (set `OLLAMA_ORIGINS=*`) |

- **1-Click Fetch Models:** Click **Fetch Models** to query `GET <Base URL>/models` (with automatic fallback to `http://localhost:11434/api/tags` for Local Ollama) and filter models inside the searchable combobox.
- **Test Connection:** Click **Test Connection** to verify endpoint reachability and credentials with live response latency in milliseconds (`ms`).

---

## Project Structure

```text
skritch/
├── public/
│   ├── skritch-banner.svg        # GitHub README hero banner
│   ├── skritch-icon.svg          # Official Skritch folded-paper icon
│   └── skritch-logo.svg          # Horizontal Skritch wordmark lockup
├── src/
│   ├── ai/
│   │   ├── streamClient.ts       # Universal BYOK SSE client, Fetch Models & Test Connection
│   │   └── systemPrompt.ts       # OpenUI Lang & Mermaid system prompts
│   ├── components/               # FloatingToolbar, StyleInspector, CanvasViewport, CodeDrawer, Modals
│   ├── engine/
│   │   ├── parser.ts             # Fault-tolerant streaming OpenUI Lang parser
│   │   ├── state.ts              # Reactive @key bindings, formula evaluator & action dispatcher
│   │   ├── layout.ts             # Custom 2D Stack / Row / Grid layout engine
│   │   ├── renderer.ts           # Non-DOM HTML5 <canvas> + RoughJS cached renderer
│   │   ├── interaction.ts        # Inverse-matrix hit-testing for controls & shapes
│   │   ├── animator.ts           # Stroke-by-stroke rough ink reveal animator
│   │   ├── mermaid.ts            # Zero-dependency Flowchart & Sequence Diagram compiler
│   │   ├── shapeRecognition.ts   # Draw-to-Shape geometry recognizer
│   │   ├── wireframeMapper.ts    # Wireframe-to-OpenUI spatial mapper
│   │   ├── exporter.ts           # 2x Hi-DPI PNG, Rough Vector SVG & .openui exporters
│   │   └── types.ts              # Shared AST, element & camera types
│   ├── presets/presets.ts        # 4 pre-loaded interactive OpenUI Lang showcase apps
│   └── themes/themes.ts          # Skritch Paper, Chalkboard, Blueprint & Sketchbook themes
├── index.html
└── package.json
```

---

<p align="center">
  Built for <strong>Burn The Chat (OpenUI Buildathon) — Renderer Track</strong> · Zero DOM nodes, 100% HTML5 <code>&lt;canvas&gt;</code> + RoughJS.
</p>
