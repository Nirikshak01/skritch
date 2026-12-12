import { CanvasElement } from './types';

/**
 * Summarizes sketched canvas elements into a structured wireframe specification
 * for BYOK AI Wireframe-to-OpenUI generation, and provides a smart deterministic
 * local OpenUI Lang fallback when no API key is configured.
 */
export function describeWireframeForPrompt(elements: CanvasElement[]): string {
  const shapes = elements.filter((el) => el.type !== 'openui-frame');
  if (shapes.length === 0) {
    return 'Empty wireframe — generate a clean interactive dashboard prototype.';
  }

  const sorted = [...shapes].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = sorted.map((el, i) => {
    const label = (el.text || el.label || '').replace(/\n/g, ' ').trim();
    const labelStr = label ? ` text="${label}"` : '';
    return `${i + 1}. ${el.type} at (${Math.round(el.x)}, ${Math.round(el.y)}) size ${Math.round(el.width)}x${Math.round(el.height)}${labelStr}`;
  });

  return `Convert this hand-drawn canvas wireframe into a rich, fully interactive OpenUI Lang application with working reactive state, sliders/toggles/inputs/buttons/charts/tables matching the sketched regions:\n\n${lines.join('\n')}`;
}

/**
 * Smart zero-API local fallback compiler: maps hand-drawn rectangles, text,
 * sticky notes, lines, and circles directly into a working interactive OpenUI Lang app.
 */
export function buildLocalWireframeOpenUI(elements: CanvasElement[]): string {
  const shapes = elements.filter((el) => el.type !== 'openui-frame');
  const sorted = [...shapes].sort((a, b) => a.y - b.y || a.x - b.x);

  const texts = sorted
    .map((el) => (el.text || el.label || '').trim())
    .filter(Boolean);

  const appTitle = texts[0] || 'Wireframe Prototype';
  const notes = sorted.filter((el) => el.type === 'sticky');
  const boxes = sorted.filter(
    (el) => el.type === 'rectangle' || el.type === 'diamond' || el.type === 'frame'
  );
  const linesCount = sorted.filter((el) => el.type === 'line' || el.type === 'arrow').length;
  const circlesCount = sorted.filter((el) => el.type === 'ellipse').length;

  const taskLabels = [
    texts[1] || 'Primary user action flow',
    texts[2] || 'Validate interactive layout state',
    texts[3] || 'Review visual hierarchy & spacing',
  ];

  const colCount = boxes.length >= 3 ? 3 : 2;
  const stickySummary =
    notes.length > 0
      ? notes
          .map((n) => (n.text || 'Sticky idea').replace(/"/g, "'").replace(/\n/g, ' '))
          .slice(0, 2)
          .join(' · ')
      : `Compiled from ${shapes.length} canvas shapes (${boxes.length} boxes, ${circlesCount} circles, ${linesCount} connectors)`;

  return `state mode = "Interactive"
state score = 72
state target = 85
state count = ${Math.max(1, boxes.length)}
state active = true
state t1 = true
state t2 = false
state t3 = false
state note = "${stickySummary.slice(0, 68)}"

root = Stack(width=820, gap=14, children=[hdr, modeTabs, kpiRow, bodyGrid])

hdr = Row(align="between", children=[titleCol, liveBadge])
titleCol = Stack(gap=2, children=[hTitle, hSub])
hTitle = Text(content="${appTitle.replace(/"/g, "'")}", size="xl", weight="bold")
hSub = Text(content="Generated from your canvas wireframe · Mode: @mode", size="sm", tone="muted")
liveBadge = Badge(label="@mode UI", tone="accent")

modeTabs = Tabs(bind=@mode, options=["Interactive", "Compact", "Analytics"])

kpiRow = Grid(cols=${colCount}, gap=12, children=[${colCount === 3 ? 'k1, k2, k3' : 'k1, k2'}])
k1 = Metric(label="Readiness Score", value=@score, suffix="%", sub="Target: @target%", tone="accent")
k2 = Metric(label="Active Items", value=@count, sub="Checklist: @{@t1+@t2+@t3}/3 done", tone="positive")
${colCount === 3 ? 'k3 = Metric(label="Wireframe Nodes", value=' + shapes.length + ', sub="Synced live on canvas")' : ''}

bodyGrid = Grid(cols=2, gap=14, children=[ctrlCard, dataCard])

ctrlCard = Card(title="Interactive Controls", subtitle="Live non-DOM controls derived from your sketch", children=[slScore, stCount, tgActive, inpNote, btnRow])
slScore = Slider(label="Primary Metric", bind=@score, min=0, max=100, step=2, unit="%")
stCount = Stepper(label="Item Quantity", bind=@count, min=1, max=50, step=1)
tgActive = Toggle(label="Enable Live Preview", bind=@active)
inpNote = Input(label="Prototype Note", bind=@note, placeholder="Type directly on canvas...")
btnRow = Row(gap=10, children=[btnBoost, btnReset])
btnBoost = Button(label="Boost (+5%)", variant="primary", onClick=inc(score, 5))
btnReset = Button(label="Reset", variant="secondary", onClick=reset())

dataCard = Card(title="Live Visual & Checklist", subtitle="Check tasks or adjust sliders on the left", children=[ringRow, d1, c1, c2, c3])
ringRow = Row(gap=12, children=[ringStat, progGoal])
ringStat = StatRing(label="Goal Ring", value=@score, max=@target, suffix="%", tone="accent")
progGoal = Progress(label="Completion Progress", value=@score, max=100, tone="positive")
d1 = Divider()
c1 = Checkbox(label="${taskLabels[0].replace(/"/g, "'")}", bind=@t1)
c2 = Checkbox(label="${taskLabels[1].replace(/"/g, "'")}", bind=@t2)
c3 = Checkbox(label="${taskLabels[2].replace(/"/g, "'")}", bind=@t3)`;
}
