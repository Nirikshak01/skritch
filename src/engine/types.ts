export type ComponentType =
  | 'Stack'
  | 'Row'
  | 'Grid'
  | 'Card'
  | 'Button'
  | 'Toggle'
  | 'Slider'
  | 'Checkbox'
  | 'Tabs'
  | 'Input'
  | 'Metric'
  | 'Progress'
  | 'BarChart'
  | 'Sparkline'
  | 'Badge'
  | 'Divider'
  | 'Text'
  | 'Table'
  | 'Select'
  | 'Stepper'
  | 'Diagram'
  | 'StatRing';

export type StateValue = number | string | boolean;

export type PropPrimitive = string | number | boolean;
export type PropValue = PropPrimitive | PropPrimitive[] | PropPrimitive[][];

export interface OpenUINode {
  id: string;
  type: ComponentType;
  props: Record<string, PropValue>;
  children: string[];
  lineNumber: number;
}

export interface ParseWarning {
  line: number;
  message: string;
}

export interface TelemetryStats {
  componentCount: number;
  stateCount: number;
  openuiTokens: number;
  jsonAstTokens: number;
  tokensSavedPct: number;
}

export interface ParseResult {
  initialState: Record<string, StateValue>;
  nodes: Map<string, OpenUINode>;
  nodeOrder: string[];
  rootId: string | null;
  warnings: ParseWarning[];
  telemetry: TelemetryStats;
}

export type FillStyle = 'hachure' | 'cross-hatch' | 'solid';
export type EdgeStyle = 'sharp' | 'round';
export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type CanvasFontFamily = 'hand' | 'normal' | 'code';

export type ToolMode =
  | 'select'
  | 'pan'
  | 'rectangle'
  | 'diamond'
  | 'ellipse'
  | 'arrow'
  | 'line'
  | 'pen'
  | 'text'
  | 'sticky'
  | 'eraser'
  | 'frame'
  | 'draw2shape'
  | 'laser'
  | 'bucket'
  | 'lasso';

export interface StyleConfig {
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number; // 1 = thin, 2 = bold, 4 = extra bold
  strokeStyle: StrokeStyle;
  roughness: number;
  edgeStyle: EdgeStyle;
  opacity: number; // 0 to 100
  fontFamily: CanvasFontFamily;
  seed: number;
  showGrid: boolean;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface TabHitRegion {
  index: number;
  label: string;
  rect: Rect;
}

export interface BarHitRegion {
  index: number;
  label: string;
  value: number;
  rect: Rect;
}

export interface StepperHitRegions {
  decRect: Rect;
  incRect: Rect;
  valueRect: Rect;
}

export interface SelectOptionRegion {
  index: number;
  label: string;
  rect: Rect;
}

export interface LayoutBox {
  nodeId: string;
  node: OpenUINode;
  x: number;
  y: number;
  width: number;
  height: number;
  children: LayoutBox[];
  lines?: string[];
  sliderTrack?: Rect;
  tabRegions?: TabHitRegion[];
  barRegions?: BarHitRegion[];
  stepperRegions?: StepperHitRegions;
  selectTrigger?: Rect;
  selectOptions?: SelectOptionRegion[];
  tableColWidths?: number[];
  tableRowHeights?: number[];
}

export interface InteractionState {
  hoveredFrameId: string | null;
  hoveredId: string | null;
  activeId: string | null;
  focusedInputFrameId: string | null;
  focusedInputId: string | null;
  draggingSliderFrameId: string | null;
  draggingSliderId: string | null;
  openSelectFrameId: string | null;
  openSelectId: string | null;
  hoveredSelectOptionIndex: number | null;
  hoveredTabIndex: number | null;
  hoveredStepperPart: 'dec' | 'inc' | null;
  hoveredBar: {
    frameId: string;
    nodeId: string;
    index: number;
    label: string;
    value: number;
    x: number;
    y: number;
  } | null;
  caretVisible: boolean;
}

export type CanvasElementType =
  | 'rectangle'
  | 'diamond'
  | 'ellipse'
  | 'arrow'
  | 'line'
  | 'pen'
  | 'text'
  | 'sticky'
  | 'image'
  | 'frame'
  | 'openui-frame';

export interface CanvasElement {
  id: string;
  type: CanvasElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // radians
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  edgeStyle: EdgeStyle;
  opacity: number; // 0..100
  fontFamily: CanvasFontFamily;
  fontSize?: number;
  seed: number;
  // Optional geometry / content fields
  points?: Point[]; // relative to (x, y) for pen, line, arrow
  text?: string;
  label?: string; // Frame title or arrow label
  startBindingId?: string;
  endBindingId?: string;
  imageDataUrl?: string;
  // OpenUI Frame fields
  code?: string;
  presetId?: string;
  isStreaming?: boolean;
}

export interface LaserPoint {
  x: number;
  y: number;
  time: number;
}

export type ResizeHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate';
