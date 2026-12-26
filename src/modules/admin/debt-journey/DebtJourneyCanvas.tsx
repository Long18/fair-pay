import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getStraightPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { CircleCheck, Clock, DoorOpen, Eye, Moon, Receipt, UserRound } from "lucide-react";
import { UserAvatar } from "@/components/user-display";
import { cn } from "@/lib/utils";
import { journeyGradient, journeyMutedGradient, journeyPalette } from "../components/journey-canvas/journey-theme";
import { STAGES, stageRank, type StageId, type Track } from "./flow";
import type { JourneyText } from "./use-journey-text";

const ICONS: Record<StageId, typeof Eye> = {
  away: Moon,
  open: DoorOpen,
  balance: Eye,
  person: UserRound,
  expense: Receipt,
  paid: CircleCheck,
};
const ROW_HEIGHT = 40;
const HEAD_HEIGHT = 46;
const FOOT_HEIGHT = 29;
const PADDING = 16;
/** More people than this scroll inside their step. */
const VISIBLE_ROWS = 4;
/** The icon gives way to the title on narrow steps. */
const ICON_MIN_WIDTH = 170;

interface CanvasProps {
  tracks: Track[];
  picked: Track | null;
  active: StageId | null;
  /** False while the screen on show was never opened by the picked person. */
  isSeen: boolean;
  reachable: Set<StageId>;
  isVertical: boolean;
  text: JourneyText;
  onPerson: (id: string) => void;
  onStage: (stage: StageId) => void;
}

type StageNodeData = Omit<CanvasProps, "active"> & {
  stage: StageId;
  isActive: boolean;
  visibleRows: number;
  width: number;
};

const StageNode = memo(function StageNode({ data }: NodeProps<Node<StageNodeData>>) {
  const { stage, tracks, picked, isActive, isSeen, reachable, visibleRows, width, isVertical, text, onPerson, onStage } = data;
  const Icon = ICONS[stage];
  const stat = picked?.stats[stage];
  const handleStyle = isVertical ? undefined : { top: HEAD_HEIGHT / 2 };

  return (
    <>
      {stage !== "away" ? (
        <Handle type="target" position={isVertical ? Position.Top : Position.Left} className="!opacity-0" style={handleStyle} />
      ) : null}
      <div
        data-stage={stage}
        data-active={isActive || undefined}
        className={cn(
          "select-none overflow-hidden rounded-xl border bg-card text-left transition-[border-color,box-shadow] duration-200",
          isActive ? "border-primary/60 ring-2 ring-primary/30" : "border-border/65",
          isActive && !isSeen && "border-dashed",
        )}
        style={{ width, boxShadow: isActive ? journeyPalette.highlightShadow : journeyPalette.softShadow }}
      >
        <div className="h-[2px] w-full" style={{ background: isActive ? journeyGradient : journeyMutedGradient }} />
        <button
          type="button"
          disabled={!reachable.has(stage)}
          aria-pressed={isActive}
          onClick={() => onStage(stage)}
          className="nopan flex h-11 w-full items-center gap-2 px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring enabled:cursor-pointer enabled:hover:bg-accent/30"
        >
          {width >= ICON_MIN_WIDTH ? (
            <Icon
              size={15}
              className={cn(
                "shrink-0 text-muted-foreground",
                stage === "paid" && "text-semantic-positive",
                stage === "away" && "text-status-warning",
              )}
            />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground" title={text.stage(stage)}>
            {text.stage(stage)}
          </span>
          <span className="text-lg font-semibold leading-none tabular-nums text-foreground">{tracks.length}</span>
        </button>
        <ul className="nowheel overflow-y-auto border-t border-border/50" style={{ height: visibleRows * ROW_HEIGHT }}>
          {tracks.map((track) => {
            const isPicked = track.person.id === picked?.person.id;
            return (
              <li key={track.person.id}>
                <button
                  type="button"
                  data-person={track.person.id}
                  aria-pressed={isPicked}
                  onClick={() => onPerson(track.person.id)}
                  className={cn(
                    "nopan flex h-10 w-full cursor-pointer items-center gap-2 px-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    isPicked ? "bg-primary/10" : "hover:bg-accent/40",
                  )}
                >
                  <UserAvatar
                    user={{ full_name: track.person.name, avatar_url: track.person.avatar_url }}
                    size="sm"
                    className={cn(isPicked && "ring-2 ring-primary")}
                  />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[13px] leading-tight text-foreground", isPicked ? "font-semibold" : "font-medium")}>
                      {track.person.name}
                    </span>
                    <span className={cn("block truncate text-xs leading-tight", track.failed ? "text-semantic-negative" : "text-muted-foreground")}>
                      {track.failed ? `${text.t("loadError")}, ` : ""}
                      {text.personNote(track)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {isVertical ? null : (
          <p className={cn("flex h-7 items-center gap-1.5 border-t border-border/50 px-3 text-xs", stat ? "text-foreground" : "text-muted-foreground/70")}>
            {stat ? <Clock size={11} className="shrink-0 text-muted-foreground" /> : null}
            {stage === "away" || !picked ? null : (
              <span className="truncate">
                {stat ? [text.t("hits", { count: stat.hits }), stat.seconds >= 1 && text.duration(stat.seconds)].filter(Boolean).join(", ") : text.t("notReached")}
              </span>
            )}
          </p>
        )}
      </div>
      {stage !== "paid" ? (
        <Handle type="source" position={isVertical ? Position.Bottom : Position.Right} className="!opacity-0" style={handleStyle} />
      ) : null}
    </>
  );
});

type StageEdgeData = { passed: number; isOnPath: boolean };

const StageEdge = memo(function StageEdge(props: EdgeProps<Edge<StageEdgeData>>) {
  const { passed = 0, isOnPath = false } = props.data ?? {};
  const [path, x, y] = getStraightPath(props);
  return (
    <>
      <BaseEdge
        path={path}
        style={{
          stroke: isOnPath ? "var(--primary)" : "var(--muted-foreground)",
          strokeOpacity: isOnPath ? 0.9 : passed ? 0.35 : 0.2,
          strokeWidth: 2.5,
          transition: "stroke .2s, stroke-opacity .2s",
        }}
      />
      <EdgeLabelRenderer>
        <span
          className="absolute rounded-full border border-border/70 bg-card px-1.5 text-[11px] tabular-nums text-muted-foreground"
          style={{ transform: `translate(-50%,-50%) translate(${x}px,${y}px)` }}
        >
          {passed}
        </span>
      </EdgeLabelRenderer>
    </>
  );
});

const nodeTypes = { stage: StageNode };
const edgeTypes = { stage: StageEdge };

/** Every person on the six steps of looking at a debt. Always fits the width: nothing to pan or zoom. */
export function DebtJourneyCanvas(props: CanvasProps) {
  const { tracks, picked, active, isVertical, text } = props;
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setBoxWidth(box.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const gap = boxWidth > 1300 ? 40 : 28;
  const width = isVertical
    ? Math.min(560, boxWidth - 2 * PADDING)
    : Math.floor((boxWidth - 2 * PADDING - (STAGES.length - 1) * gap) / STAGES.length);
  const byStage = useMemo(
    () => new Map(STAGES.map((stage) => [stage, tracks.filter((track) => track.stage === stage)])),
    [tracks],
  );
  const mostRows = Math.min(VISIBLE_ROWS, Math.max(1, ...[...byStage.values()].map((list) => list.length)));

  const nodes: Node[] = [];
  let y = PADDING;
  STAGES.forEach((stage, index) => {
    const here = byStage.get(stage) ?? [];
    const visibleRows = isVertical ? Math.min(VISIBLE_ROWS, here.length) : mostRows;
    nodes.push({
      id: stage,
      type: "stage",
      draggable: false,
      position: isVertical ? { x: Math.max(PADDING, (boxWidth - width) / 2), y } : { x: PADDING + index * (width + gap), y: PADDING },
      style: { pointerEvents: "all" },
      data: { ...props, tracks: here, stage, isActive: active === stage, visibleRows, width },
    });
    y += HEAD_HEIGHT + visibleRows * ROW_HEIGHT + 34;
  });

  const edges: Edge[] = STAGES.slice(1).map((stage, index) => ({
    id: `${STAGES[index]}-${stage}`,
    source: STAGES[index],
    target: stage,
    type: "stage",
    data: {
      passed: tracks.filter((track) => stageRank(track.stage) >= stageRank(stage)).length,
      isOnPath: !!picked && stageRank(picked.stage) >= stageRank(stage),
    },
  }));

  const height = isVertical ? y - 12 : HEAD_HEIGHT + mostRows * ROW_HEIGHT + FOOT_HEIGHT + 2 * PADDING + 6;

  return (
    <div
      ref={boxRef}
      data-slot="debt-journey-canvas"
      role="group"
      aria-label={text.t("canvasLabel")}
      className="relative overflow-hidden bg-surface-overlay"
      style={{ height }}
    >
      {boxWidth ? (
        <ReactFlowProvider>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={{ x: 0, y: 0, zoom: 1 }}
            minZoom={1}
            maxZoom={1}
            panOnDrag={false}
            zoomOnScroll={false}
            zoomOnPinch={false}
            zoomOnDoubleClick={false}
            preventScrolling={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color={journeyPalette.dotGrid} />
          </ReactFlow>
        </ReactFlowProvider>
      ) : null}
    </div>
  );
}
