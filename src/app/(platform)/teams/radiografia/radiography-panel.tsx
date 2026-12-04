"use client";

import Image from "next/image";
import Link from "next/link";
import { displayFootballTerm } from "@/lib/presentation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { RankingModal, type RankingModalItem } from "@/components/ui/ranking-modal";
import { Select } from "@/components/ui/select";
import { SimplePie } from "@/components/ui/charts";
import { cn } from "@/lib/utils";
import { ExternalLink, PlayCircle, Video } from "lucide-react";
import { useLanguage } from "@/components/ui/language-context";

type TeamOption = {
  id: number;
  name: string;
  championshipId?: number | null;
  emblemPath?: string | null;
  coach?: string | null;
  stadium?: string | null;
  pitchDimensions?: string | null;
};

type ChampionshipOption = {
  id: number;
  name: string;
};

type MomentOption = {
  id: number;
  name: string;
};

type BpoCategory = "corners" | "free_kicks" | "direct_free_kicks" | "throw_ins";

const BPO_FILTER_OPTIONS: Array<{ value: BpoCategory; label: string }> = [
  { value: "corners", label: "Corners" },
  { value: "free_kicks", label: "Free Kicks" },
  { value: "direct_free_kicks", label: "Direct Free Kicks" },
  { value: "throw_ins", label: "Throw-ins" }
];

type PlayerRow = {
  id: number;
  name: string;
  photoPath?: string | null;
  goals?: number;
  assists?: number;
  involvement?: number;
  references?: number;
};

type MapPoint = {
  x?: number | null;
  y?: number | null;
  sector?: string | null;
  scorerName?: string | null;
  minute?: number | null;
};

type SubMomentActionBreakdown = {
  subMomentId: number;
  subMoment: string;
  totalGoals: number;
  actions: Array<{ action: string; goals: number; percent: number }>;
};

type RecoverySpaceBreakdown = {
  subMomentId: number;
  subMoment: string;
  totalGoals: number;
  zones: Array<{ zoneId: number; goals: number; percent: number }>;
};

type RadiographyGoal = {
  id: number;
  minute: number;
  scorerName: string;
  assistName?: string | null;
  opponentName?: string | null;
  momentName: string;
  subMomentName?: string | null;
  hasVideo: boolean;
  videoPlaybackUrl?: string | null;
  attackDirection: "left_to_right" | "right_to_left";
};

type RadiographyResponse = {
  distribution: { category: string; goals: number }[];
  assistZones: MapPoint[];
  shotZones: MapPoint[];
  finishZones: MapPoint[];
  topScorers: PlayerRow[];
  topAssists: PlayerRow[];
  topParticipation: PlayerRow[];
  referencePlayers: PlayerRow[];
  goalkeeperOutlets: Array<{ outlet: string; goals: number }>;
  cornerProfiles: Array<{ profile: string; goals: number }>;
  freekickProfiles: Array<{ profile: string; goals: number }>;
  throwInProfiles: Array<{ profile: string; goals: number }>;
  subMomentActionBreakdown: SubMomentActionBreakdown[];
  recoverySpaces: RecoverySpaceBreakdown[];
  momentGoals: number;
  teamGoals: number;
  goals: RadiographyGoal[];
  team: TeamOption | null;
};

const defaultImage = "/images/default.png";
const resolveImageSrc = (value?: string | null) => {
  const src = value?.trim();
  if (!src) return defaultImage;
  if (src.startsWith("/")) return src;
  try {
    const parsed = new URL(src);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return src;
  } catch {
    return defaultImage;
  }
  return defaultImage;
};

const LABEL_OVERRIDES: Record<string, string> = {
  organizacao: "Organised Attack",
  curto_para_longo: "Short to Long",
  bola_longa: "Bola longa",
  area: "Box",
  aberto: "Aberto",
  fechado: "Fechado",
  combinado: "Combinado",
  cruzamento: "Cruzamento",
  "canto aberto": "Inswinging Corner",
  "canto fechado": "Outswinging Corner"
};

const formatTechnicalLabel = (value?: string | null) => {
  const raw = value?.toString().trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lower === "indefinido") return "";
  if (LABEL_OVERRIDES[lower]) return LABEL_OVERRIDES[lower];
  const words = raw.replace(/_/g, " ").split(" ");
  return words.map((word) => (word ? `${word[0].toUpperCase()}${word.slice(1).toLowerCase()}` : "")).join(" ").trim();
};

const cleanDataset = <T extends Record<string, any>>(data: T[], labelKey: keyof T, valueKey: keyof T): T[] => {
  return data
    .map((entry) => {
      const rawLabel = entry[labelKey];
      const formattedLabel = formatTechnicalLabel(rawLabel);
      const value = Number(entry[valueKey]);
      if (!formattedLabel || !Number.isFinite(value) || value <= 0) return null;
      return { ...entry, [labelKey]: formattedLabel };
    })
    .filter((entry): entry is T => entry !== null);
};

const EMPTY_GRAPH_MESSAGE = "No goals were scored this way";
const MAP_CARD_CONTENT_CLASS = "min-h-[300px] w-full px-0 py-0";
const MAP_WRAPPER_CLASS =
  "relative overflow-hidden rounded-2xl border border-border/70 bg-[#0c1322] p-4 shadow-[0_20px_80px_rgba(0,0,0,0.35)]";
const MAP_SVG_CLASS = "w-full aspect-[3/2]";
const ACTION_BAR_COLOR = "hsl(var(--primary) / 0.72)";
const ZERO_ACTION_BAR_BG_CLASS = "bg-muted/20";

type RecoveryGridVariant = "defensive" | "offensive";
type TacticalZone = { id: number; x: number; y: number; width: number; height: number };

const DEFENSIVE_RECOVERY_ZONES: TacticalZone[] = [
  { id: 1, x: 8, y: 10, width: 26, height: 12 },
  { id: 2, x: 34, y: 10, width: 26, height: 12 },
  { id: 3, x: 8, y: 22, width: 26, height: 7 },
  { id: 4, x: 34, y: 22, width: 26, height: 7 },
  { id: 5, x: 8, y: 29, width: 26, height: 22 },
  { id: 6, x: 34, y: 29, width: 26, height: 22 },
  { id: 7, x: 8, y: 51, width: 26, height: 7 },
  { id: 8, x: 34, y: 51, width: 26, height: 7 },
  { id: 9, x: 8, y: 58, width: 26, height: 12 },
  { id: 10, x: 34, y: 58, width: 26, height: 12 }
];

const OFFENSIVE_RECOVERY_ZONES: TacticalZone[] = [
  { id: 1, x: 60, y: 10, width: 26, height: 12 },
  { id: 2, x: 86, y: 10, width: 26, height: 12 },
  { id: 3, x: 60, y: 22, width: 26, height: 7 },
  { id: 4, x: 86, y: 22, width: 26, height: 7 },
  { id: 5, x: 60, y: 29, width: 26, height: 16 },
  { id: 6, x: 86, y: 29, width: 26, height: 16 },
  { id: 7, x: 60, y: 45, width: 26, height: 13 },
  { id: 8, x: 86, y: 45, width: 26, height: 13 },
  { id: 9, x: 60, y: 58, width: 26, height: 12 },
  { id: 10, x: 86, y: 58, width: 26, height: 12 }
];

const normalizeToken = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const normalizeActionLabelToken = (value: string) => normalizeToken(value).replace(/[_-]+/g, " ").replace(/\s+/g, " ");

const HIDDEN_ACTION_CHART_LABELS = new Set([
  "marcador",
  "marcador do canto",
  "marcador do lancamento",
  "marcador do penalti",
  "marcador da falta",
  "falta sobre",
  "momento anterior"
]);

const shouldHideActionFromChart = (actionName: string) =>
  HIDDEN_ACTION_CHART_LABELS.has(normalizeActionLabelToken(actionName));

const isTransitionOffensiveMoment = (momentName?: string) =>
  normalizeToken(momentName ?? "").includes("transicao ofensiva");

const getRecoveryVariant = (subMomentName: string): RecoveryGridVariant | null => {
  const normalized = normalizeToken(subMomentName);
  if (normalized.includes("meio campo defensivo")) return "defensive";
  if (normalized.includes("meio campo ofensivo")) return "offensive";
  return null;
};

const getRecoveryZones = (variant: RecoveryGridVariant) =>
  variant === "defensive" ? DEFENSIVE_RECOVERY_ZONES : OFFENSIVE_RECOVERY_ZONES;

const formatPercent = (value: number) => {
  if (!Number.isFinite(value)) return "0%";
  if (Math.abs(value - Math.round(value)) < 0.05) return `${Math.round(value)}%`;
  return `${value.toFixed(1)}%`;
};

function EmptyGraphState() {
  return (
    <div className="flex min-h-[220px] w-full items-center justify-center text-sm text-muted-foreground">
      {EMPTY_GRAPH_MESSAGE}
    </div>
  );
}

function TopPlayersCard({
  title,
  rows,
  valueKey,
  valueLabel,
  onClick
}: {
  title: string;
  rows: PlayerRow[];
  valueKey: "goals" | "assists" | "involvement";
  valueLabel: string;
  onClick?: () => void;
}) {
  return (
    <Card
      className={cn(
        "h-full bg-[#0c1220]/70",
        onClick && "cursor-pointer transition hover:border-primary/50 hover:bg-[#0c1220]/90"
      )}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <CardHeader title={title} />
      <CardContent className="space-y-3">
        {rows.length === 0 ? (
          <div className="text-sm text-muted-foreground">No data suficientes.</div>
        ) : (
          <div className="space-y-2">
            {rows.slice(0, 3).map((row, idx) => (
              <div
                key={`${row.id}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-lg border border-border/50 bg-white/5 px-3 py-2"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="w-6 shrink-0 text-center text-xs text-muted-foreground">{idx + 1}º</span>
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-slate-800">
                    <Image
                      src={resolveImageSrc(row.photoPath)}
                      alt={row.name}
                      fill
                      sizes="40px"
                      className="object-cover"
                      priority={idx === 0}
                    />
                  </div>
                  <span className="line-clamp-2 min-w-0 text-sm font-medium leading-snug text-white break-words whitespace-normal">
                    {row.name}
                  </span>
                </div>
                <div className="min-w-[56px] shrink-0 pl-2 text-right text-sm font-semibold text-emerald-200">
                  <span>{row[valueKey] ?? 0}</span>
                  <span className="ml-1 text-[11px] font-normal text-muted-foreground">{valueLabel}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TopMetricCard({
  title,
  value,
  subtitle,
  onClick
}: {
  title: string;
  value: string;
  subtitle: string;
  onClick?: () => void;
}) {
  return (
    <Card
      className={cn(
        "bg-[#0c1420]/70 border border-border/60",
        onClick && "cursor-pointer transition hover:border-primary/50 hover:bg-[#0c1420]/90"
      )}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <CardHeader title={title} />
      <CardContent className="space-y-1">
        <div className="text-xl font-semibold text-white">{value}</div>
        <div className="text-xs text-muted-foreground">{subtitle}</div>
      </CardContent>
    </Card>
  );
}

function ReferencePlayersCard({ rows }: { rows: PlayerRow[] }) {
  if (rows.length === 0) return null;

  return (
    <Card className="bg-[#0c1420]/70 border border-border/60">
      <CardHeader title="Reference Players" />
      <CardContent className="space-y-3">
        <div className="space-y-2">
          {rows.slice(0, 3).map((row, idx) => (
            <div
              key={`${row.id}-${idx}`}
              className="flex items-start justify-between gap-3 rounded-lg border border-border/50 bg-white/5 px-3 py-2"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="w-6 shrink-0 text-center text-xs text-muted-foreground">{idx + 1}º</span>
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/70 bg-white">
                  {row.photoPath ? (
                    <Image
                      src={resolveImageSrc(row.photoPath)}
                      alt={row.name}
                      fill
                      sizes="40px"
                      className="object-cover"
                      priority={idx === 0}
                    />
                  ) : (
                    <div className="h-full w-full rounded-full bg-white" />
                  )}
                </div>
                <span className="line-clamp-2 min-w-0 text-sm font-medium leading-snug text-white break-words whitespace-normal">
                  {row.name}
                </span>
              </div>
              <div className="min-w-[56px] shrink-0 pl-2 text-right text-sm font-semibold text-primary">
                {row.references ?? 0} R
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function formatPointTooltip(point: MapPoint) {
  const playerName = point.scorerName?.trim() || "Scorer";
  const minuteValue = typeof point.minute === "number" ? point.minute : null;
  return minuteValue !== null ? `${playerName} - ${minuteValue}'` : `${playerName} - --'`;
}

function GoalEntryMap({ points }: { points: MapPoint[] }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; text: string } | null>(null);
  const pins = points.filter((point) => typeof point.x === "number" && typeof point.y === "number");

  if (!pins.length) return <EmptyGraphState />;

  return (
    <div className={MAP_WRAPPER_CLASS} onMouseLeave={() => setTooltip(null)}>
      <svg ref={svgRef} viewBox="0 0 120 80" className={MAP_SVG_CLASS} preserveAspectRatio="xMidYMid meet">
        <rect x="4" y="6" width="112" height="68" rx="6" fill="#0b1220" stroke="#1f2937" strokeWidth="1.4" />
        <rect x="8" y="10" width="104" height="60" rx="5" fill="url(#goalGrid)" stroke="#0ea5e9" strokeWidth="0.6" strokeDasharray="4 3" />
        <path d="M8 22h104M8 36h104M8 50h104M8 64h104" stroke="rgba(226,232,240,0.18)" strokeWidth="0.6" />
        <path d="M26 10v60M46 10v60M66 10v60M86 10v60" stroke="rgba(226,232,240,0.18)" strokeWidth="0.6" />
        {pins.map((pin, idx) => (
          <g
            key={`${pin.x}-${pin.y}-${idx}`}
            transform={`translate(${(pin.x ?? 0) * 120}, ${(pin.y ?? 0) * 80})`}
            onMouseEnter={(event) => {
              const rect = svgRef.current?.getBoundingClientRect();
              if (!rect) return;
              setTooltip({
                x: event.clientX - rect.left,
                y: event.clientY - rect.top,
                text: formatPointTooltip(pin)
              });
            }}
            onMouseLeave={() => setTooltip(null)}
          >
            <circle r="7.5" fill="transparent" />
            <circle r="4.2" fill="#f5f5f5" stroke="#0f172a" strokeWidth="0.6" />
            <circle r="2.2" fill="#0f172a" />
            <circle r="1.1" fill="#f97316" />
          </g>
        ))}
        <defs>
          <pattern id="goalGrid" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 0h6M0 0v6" stroke="rgba(148,163,184,0.2)" strokeWidth="0.6" />
          </pattern>
        </defs>
      </svg>
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 rounded-md border border-slate-700 bg-slate-950/95 px-2 py-1 text-xs text-white shadow-lg"
          style={{ left: tooltip.x + 8, top: tooltip.y - 10 }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  );
}

function FieldPinMap({
  points,
  pinColor,
  attackDirection = "left_to_right"
}: {
  points: MapPoint[];
  pinColor: "#22c55e" | "#38bdf8";
  attackDirection?: "left_to_right" | "right_to_left" | "mixed";
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; text: string } | null>(null);
  const pins = points.filter((point) => typeof point.x === "number" && typeof point.y === "number");

  if (!pins.length) return <EmptyGraphState />;

  return (
    <div className={MAP_WRAPPER_CLASS} onMouseLeave={() => setTooltip(null)}>
      <svg ref={svgRef} viewBox="0 0 120 80" className={MAP_SVG_CLASS} preserveAspectRatio="xMidYMid meet">
        <rect x="4" y="6" width="112" height="68" rx="6" fill="#0b1220" stroke="rgba(148,163,184,0.4)" strokeWidth="1.2" />
        <line x1="60" y1="6" x2="60" y2="74" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        <circle cx="60" cy="40" r="9" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        <circle cx="60" cy="40" r="0.9" fill="rgba(148,163,184,0.65)" />
        <rect x="4" y="22" width="16" height="36" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        <rect x="4" y="29" width="7" height="22" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        <circle cx="16" cy="40" r="0.8" fill="rgba(148,163,184,0.65)" />
        <rect x="100" y="22" width="16" height="36" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        <rect x="109" y="29" width="7" height="22" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        <circle cx="104" cy="40" r="0.8" fill="rgba(148,163,184,0.65)" />
        <path d="M20 33a9 9 0 0 0 0 14" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        <path d="M100 33a9 9 0 0 1 0 14" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="0.8" />
        {attackDirection === "mixed" ? (
          <>
            <line x1="46" y1="74" x2="74" y2="74" stroke="hsl(var(--primary))" strokeWidth="1" />
            <path d="M46 71.8L40 74L46 76.2ZM74 71.8L80 74L74 76.2Z" fill="hsl(var(--primary))" />
            <text x="60" y="72" textAnchor="middle" fill="hsl(var(--primary))" fontSize="3">MIXED</text>
          </>
        ) : (
          <>
            <line
              x1={attackDirection === "left_to_right" ? 45 : 75}
              y1="74"
              x2={attackDirection === "left_to_right" ? 70 : 50}
              y2="74"
              stroke="hsl(var(--primary))"
              strokeWidth="1"
            />
            <path d={attackDirection === "left_to_right" ? "M70 71.8L76 74L70 76.2Z" : "M50 71.8L44 74L50 76.2Z"} fill="hsl(var(--primary))" />
            <text x="60" y="72" textAnchor="middle" fill="hsl(var(--primary))" fontSize="3">ATTACK</text>
          </>
        )}
        {pins.map((pin, idx) => (
          <g
            key={`${pin.x}-${pin.y}-${idx}`}
            transform={`translate(${(pin.x ?? 0) * 120}, ${(pin.y ?? 0) * 80})`}
            onMouseEnter={(event) => {
              const rect = svgRef.current?.getBoundingClientRect();
              if (!rect) return;
              setTooltip({
                x: event.clientX - rect.left,
                y: event.clientY - rect.top,
                text: formatPointTooltip(pin)
              });
            }}
            onMouseLeave={() => setTooltip(null)}
          >
            <circle r="3.7" fill="transparent" />
            <circle r="2.2" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.5" />
            <circle r="1.1" fill={pinColor} />
          </g>
        ))}
      </svg>
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 rounded-md border border-slate-700 bg-slate-950/95 px-2 py-1 text-xs text-white shadow-lg"
          style={{ left: tooltip.x + 8, top: tooltip.y - 10 }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  );
}

function SubMomentActionCard({ row }: { row: SubMomentActionBreakdown }) {
  const hasActions = row.actions.length > 0;

  return (
    <Card className="bg-[#0c1420]/70 border border-border/60">
      <CardHeader
        title={row.subMoment}
        description={`${row.totalGoals.toLocaleString("en-GB")} goals in this sub-phase`}
      />
      <CardContent>
        {!hasActions ? (
          <div className="rounded-xl border border-border/60 bg-slate-900/40 px-3 py-4 text-xs text-muted-foreground">
            No actions recorded for this sub-phase.
          </div>
        ) : (
          <div className="space-y-3">
            {row.actions.map((entry) => {
              const width = Math.min(100, Math.max(0, entry.percent));
              const isEmptyAction = entry.goals <= 0;
              return (
                <div
                  key={`${row.subMomentId}-${entry.action}`}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center sm:gap-3"
                >
                  <div className="text-xs leading-5 text-slate-100 break-words whitespace-normal">
                    {entry.action}
                  </div>
                  <div
                    className={cn(
                      "relative h-7 overflow-hidden rounded-md border border-slate-700/80",
                      isEmptyAction ? ZERO_ACTION_BAR_BG_CLASS : "bg-slate-900/75"
                    )}
                  >
                    <div
                      className="absolute inset-y-0 left-0 rounded-md"
                      style={{ width: `${width}%`, backgroundColor: ACTION_BAR_COLOR }}
                    />
                    <div className="absolute inset-0 flex items-center justify-between px-2 text-[11px] font-medium text-white">
                      <span>{entry.goals} goals</span>
                      <span>{formatPercent(entry.percent)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TransitionRecoveryCard({ row }: { row: RecoverySpaceBreakdown }) {
  const variant = getRecoveryVariant(row.subMoment);
  if (!variant) return null;
  const tacticalZones = getRecoveryZones(variant);
  const zoneById = new Map(row.zones.map((zone) => [zone.zoneId, zone]));
  const maxZoneGoals = row.zones.reduce((max, zone) => Math.max(max, zone.goals), 0);
  const activeZones = row.zones
    .filter((zone) => zone.goals > 0)
    .sort((a, b) => (b.goals === a.goals ? a.zoneId - b.zoneId : b.goals - a.goals));
  const inertOverlay =
    variant === "defensive" ? (
      <rect x="60" y="10" width="52" height="60" fill="rgba(2,6,23,0.68)" />
    ) : (
      <rect x="8" y="10" width="52" height="60" fill="rgba(2,6,23,0.68)" />
    );

  return (
    <Card className="bg-[#0c1420]/70 border border-border/60">
      <CardHeader
        title={row.subMoment}
        description={`${row.totalGoals.toLocaleString("en-GB")} goals involving a recovery`}
      />
      <CardContent className="space-y-3">
        <div className={MAP_WRAPPER_CLASS}>
          <svg viewBox="0 0 120 80" className={MAP_SVG_CLASS} preserveAspectRatio="xMidYMid meet">
            <rect x="4" y="6" width="112" height="68" rx="6" fill="#0b172a" stroke="#1e293b" strokeWidth="1.2" />
            <rect
              x="8"
              y="10"
              width="104"
              height="60"
              rx="4"
              fill="rgba(6,24,40,0.72)"
              stroke="hsl(var(--primary) / 0.25)"
              strokeWidth="0.8"
            />
            <line
              x1="60"
              y1="10"
              x2="60"
              y2="70"
              stroke="rgba(226,232,240,0.35)"
              strokeWidth="0.8"
              strokeDasharray="3 3"
            />
            <rect x="8" y="22" width="16" height="36" fill="none" stroke="rgba(226,232,240,0.4)" strokeWidth="0.8" />
            <rect x="8" y="29" width="7" height="22" fill="none" stroke="rgba(226,232,240,0.4)" strokeWidth="0.8" />
            <rect x="96" y="22" width="16" height="36" fill="none" stroke="rgba(226,232,240,0.4)" strokeWidth="0.8" />
            <rect x="105" y="29" width="7" height="22" fill="none" stroke="rgba(226,232,240,0.4)" strokeWidth="0.8" />
            {inertOverlay}
            {tacticalZones.map((zone) => {
              const zoneStats = zoneById.get(zone.id);
              const goalsInZone = zoneStats?.goals ?? 0;
              const intensity = maxZoneGoals > 0 ? goalsInZone / maxZoneGoals : 0;
              const fillAlpha = goalsInZone > 0 ? 0.16 + intensity * 0.5 : 0.03;
              const fillColor = `hsl(var(--primary) / ${fillAlpha.toFixed(2)})`;
              const strokeColor =
                goalsInZone > 0 ? "hsl(var(--primary) / 0.95)" : "rgba(226,232,240,0.45)";
              return (
                <g key={`${row.subMomentId}-${zone.id}`}>
                  <rect
                    x={zone.x}
                    y={zone.y}
                    width={zone.width}
                    height={zone.height}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={goalsInZone > 0 ? 1 : 0.7}
                  />
                  <text
                    x={zone.x + zone.width / 2}
                    y={zone.y + zone.height / 2 + 1.5}
                    textAnchor="middle"
                    className="fill-white text-[4px] font-semibold"
                  >
                    {zone.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        {activeZones.length > 0 ? (
          <div className="grid grid-cols-1 gap-1 text-[11px] text-slate-200 sm:grid-cols-2">
            {activeZones.map((zone) => (
              <div
                key={`${row.subMomentId}-legend-${zone.zoneId}`}
                className="rounded-md border border-border/60 bg-slate-900/50 px-2 py-1"
              >
                Area {zone.zoneId}: {zone.goals} goals ({formatPercent(zone.percent)})
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-border/60 bg-slate-900/40 px-3 py-3 text-xs text-muted-foreground">
            No records in recovery areas.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function RadiographyPanel({
  initialChampionshipId,
  initialTeamId
}: {
  initialChampionshipId?: number;
  initialTeamId?: number;
} = {}) {
  const { language, t } = useLanguage();
  const [championshipOptions, setChampionshipOptions] = useState<ChampionshipOption[]>([]);
  const [teamOptions, setTeamOptions] = useState<TeamOption[]>([]);
  const [championshipId, setChampionshipId] = useState<number | undefined>(initialChampionshipId);
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [championshipsLoading, setChampionshipsLoading] = useState(false);
  const [championshipsError, setChampionshipsError] = useState<string | null>(null);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [teamsError, setTeamsError] = useState<string | null>(null);
  const hasAppliedInitialTeam = useRef(false);
  const [momentOptions, setMomentOptions] = useState<MomentOption[]>([]);
  const [momentId, setMomentId] = useState<number | undefined>(undefined);
  const [bpoCategory, setBpoCategory] = useState<BpoCategory | undefined>(undefined);
  const handleFilterChange = (value: string) => {
    const normalized = value.trim();
    if (!normalized) {
      setMomentId(undefined);
      setBpoCategory(undefined);
      return;
    }
    if (normalized.startsWith("moment:")) {
      const parsed = Number(normalized.slice("moment:".length));
      setMomentId(Number.isNaN(parsed) ? undefined : parsed);
      setBpoCategory(undefined);
      return;
    }
    if (normalized.startsWith("bpo:")) {
      const technical = normalized.slice("bpo:".length) as BpoCategory;
      if (BPO_FILTER_OPTIONS.some((item) => item.value === technical)) {
        setBpoCategory(technical);
        setMomentId(undefined);
      } else {
        setMomentId(undefined);
        setBpoCategory(undefined);
      }
      return;
    }
    setMomentId(undefined);
    setBpoCategory(undefined);
  };
  const [radiography, setRadiography] = useState<RadiographyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedVideoGoalId, setSelectedVideoGoalId] = useState<number | null>(null);
  const [rankingModal, setRankingModal] = useState<{
    title: string;
    items: RankingModalItem[];
    singularLabel: string;
    pluralLabel: string;
  } | null>(null);

  useEffect(() => {
    let isCancelled = false;
    setChampionshipsLoading(true);
    setChampionshipsError(null);

    fetch("/api/championships", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          throw new Error(json?.error ?? "Could not load competitions");
        }
        return res.json() as Promise<ChampionshipOption[]>;
      })
      .then((payload) => {
        if (isCancelled) return;
        setChampionshipOptions(payload);
        if (initialChampionshipId && payload.some((championship) => championship.id === initialChampionshipId)) {
          setChampionshipId(initialChampionshipId);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          setChampionshipOptions([]);
          setChampionshipsError(err.message ?? "Could not load competitions");
        }
      })
      .finally(() => {
        if (!isCancelled) setChampionshipsLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [initialChampionshipId]);

  useEffect(() => {
    let isCancelled = false;
    fetch("/api/lookups/moments", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Could not load phases");
        return res.json();
      })
      .then((payload) => {
        if (!isCancelled) {
          setMomentOptions(Array.isArray(payload) ? payload : []);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setMomentOptions([]);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    setTeamId(undefined);
    setRadiography(null);
    setError(null);
    setTeamsError(null);

    if (!championshipId) {
      setTeamOptions([]);
      return;
    }

    let isCancelled = false;
    setTeamsLoading(true);
    setTeamOptions([]);

    fetch(`/api/teams?championshipId=${championshipId}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          throw new Error(json?.error ?? "Could not load teams");
        }
        return res.json() as Promise<TeamOption[]>;
      })
      .then((payload) => {
        if (isCancelled) return;
        setTeamOptions(payload);
        if (
          initialTeamId &&
          !hasAppliedInitialTeam.current &&
          payload.some((team) => team.id === initialTeamId)
        ) {
          setTeamId(initialTeamId);
          hasAppliedInitialTeam.current = true;
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          setTeamOptions([]);
          setTeamsError(err.message ?? "Could not load teams");
        }
      })
      .finally(() => {
        if (!isCancelled) setTeamsLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [championshipId, initialTeamId]);

  const selectedTeam = useMemo(
    () => teamOptions.find((team) => team.id === teamId),
    [teamOptions, teamId]
  );

  useEffect(() => {
    if (!championshipId || !teamId || !selectedTeam) {
      setRadiography(null);
      setLoading(false);
      return;
    }

    let isCancelled = false;
    setLoading(true);
    setError(null);
    setRadiography(null);

    const searchParams = new URLSearchParams();
    if (momentId) searchParams.set("momentId", String(momentId));
    if (bpoCategory) searchParams.set("bpoCategory", bpoCategory);
    const queryString = searchParams.toString();
    const endpoint = `/api/teams/${teamId}/radiography${queryString ? `?${queryString}` : ""}`;

    fetch(endpoint, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          const message = json?.error ?? "Could not load the team analysis";
          throw new Error(message);
        }
        return res.json() as Promise<RadiographyResponse>;
      })
      .then((payload) => {
        if (!isCancelled) {
          setRadiography(payload);
          setSelectedVideoGoalId(payload.goals[0]?.id ?? null);
        }
      })
      .catch((err) => {
        if (!isCancelled) setError(err.message ?? "Could not load data");
      })
      .finally(() => {
        if (!isCancelled) setLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [championshipId, teamId, selectedTeam, momentId, bpoCategory]);

  const distribution = useMemo(
    () => cleanDataset(radiography?.distribution ?? [], "category", "goals"),
    [radiography?.distribution]
  );
  const currentTeam = selectedTeam ?? radiography?.team;
  const isSpecificFilterActive = Boolean(momentId || bpoCategory);
  const isAllMomentsFilter = !momentId && !bpoCategory;
  const selectedMoment = momentId ? momentOptions.find((moment) => moment.id === momentId) : undefined;
  const selectedBpoFilter = bpoCategory ? BPO_FILTER_OPTIONS.find((option) => option.value === bpoCategory) : undefined;
  const isTransitionMomentFilter = Boolean(selectedMoment && isTransitionOffensiveMoment(selectedMoment.name));
  const shouldShowTopPlayerRankings = isAllMomentsFilter;
  const shouldShowReferenceRanking = isTransitionMomentFilter;
  const selectedFilterLabel = displayFootballTerm(selectedMoment?.name, language) || (selectedBpoFilter ? t(selectedBpoFilter.label) : "Filter");
  const momentGoalsValue = radiography?.momentGoals ?? 0;
  const teamGoalsValue = radiography?.teamGoals ?? 0;
  const goalShare = teamGoalsValue > 0 ? (momentGoalsValue / teamGoalsValue) * 100 : 0;
  const formattedGoalShare = `${goalShare.toFixed(1)}%`;
  const bestScorer = radiography?.topScorers[0];
  const bestAssist = radiography?.topAssists[0];
  const bestParticipation = radiography?.topParticipation[0];
  const scorerRankingItems = useMemo<RankingModalItem[]>(
    () => (radiography?.topScorers ?? []).map((row) => ({ id: row.id, name: row.name, value: row.goals ?? 0 })),
    [radiography?.topScorers]
  );
  const assistRankingItems = useMemo<RankingModalItem[]>(
    () => (radiography?.topAssists ?? []).map((row) => ({ id: row.id, name: row.name, value: row.assists ?? 0 })),
    [radiography?.topAssists]
  );
  const participationRankingItems = useMemo<RankingModalItem[]>(
    () =>
      (radiography?.topParticipation ?? []).map((row) => ({ id: row.id, name: row.name, value: row.involvement ?? 0 })),
    [radiography?.topParticipation]
  );
  const openRankingModal = (
    title: string,
    items: RankingModalItem[],
    singularLabel: string,
    pluralLabel: string
  ) => {
    setRankingModal({ title, items, singularLabel, pluralLabel });
  };
  const assistZonePoints = useMemo(
    () => (radiography?.assistZones ?? []).filter((point) => typeof point.x === "number" && typeof point.y === "number"),
    [radiography?.assistZones]
  );
  const shotZonePoints = useMemo(
    () => (radiography?.shotZones ?? []).filter((point) => typeof point.x === "number" && typeof point.y === "number"),
    [radiography?.shotZones]
  );
  const goalEntryPoints = useMemo(
    () => (radiography?.finishZones ?? []).filter((point) => typeof point.x === "number" && typeof point.y === "number"),
    [radiography?.finishZones]
  );
  const subMomentActionBreakdown = useMemo(
    () =>
      (radiography?.subMomentActionBreakdown ?? []).map((entry) => ({
        ...entry,
        actions: entry.actions
          .filter((actionEntry) => !shouldHideActionFromChart(actionEntry.action))
          .map((actionEntry) => ({
            ...actionEntry,
            action: formatTechnicalLabel(actionEntry.action) || actionEntry.action
          }))
      })),
    [radiography?.subMomentActionBreakdown]
  );
  const transitionRecoveryBreakdown = useMemo(
    () =>
      (radiography?.recoverySpaces ?? []).filter((entry) => {
        return getRecoveryVariant(entry.subMoment) !== null;
      }),
    [radiography?.recoverySpaces]
  );
  const filteredGoals = radiography?.goals ?? [];
  const selectedVideoGoal = filteredGoals.find((goal) => goal.id === selectedVideoGoalId) ?? filteredGoals[0] ?? null;
  const attackDirections = new Set(filteredGoals.map((goal) => goal.attackDirection));
  const mapAttackDirection: "left_to_right" | "right_to_left" | "mixed" =
    attackDirections.size > 1 ? "mixed" : filteredGoals[0]?.attackDirection ?? "left_to_right";

  if (!championshipsLoading && championshipOptions.length === 0) {
    return <div className="text-sm text-muted-foreground">No competitions have been added.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border/60 bg-[#0b1220] p-5 shadow-lg">
        {currentTeam?.emblemPath && (
          <div className="relative h-12 w-12 overflow-hidden rounded-full border border-border/60 bg-slate-900">
            <Image
              src={resolveImageSrc(currentTeam.emblemPath)}
              alt={currentTeam.name}
              fill
              sizes="48px"
              className="object-cover"
            />
          </div>
        )}
        <div className="flex-1 min-w-[220px]">
          <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Team Phases</p>
          <h1 className="text-2xl font-semibold text-white">{currentTeam?.name ?? "Team"}</h1>
          <p className="text-xs text-muted-foreground">
            {currentTeam?.coach && `Treinador: ${currentTeam.coach}`}
            {currentTeam?.stadium && ` · Stadium: ${currentTeam.stadium}`}
            {currentTeam?.pitchDimensions && ` · Relvado: ${currentTeam.pitchDimensions}`}
          </p>
        </div>
        <div className="w-full max-w-xs">
          <label className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            {t("Competition")}
          </label>
          <Select
            value={championshipId?.toString() ?? ""}
            onChange={(e) => setChampionshipId(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="" className="text-black">
              {t("Select competition")}
            </option>
            {championshipOptions.map((championship) => (
              <option key={championship.id} value={championship.id} className="text-black">
                {championship.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full max-w-xs">
          <label className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            {t("Team")}
          </label>
          <Select
            value={teamId?.toString() ?? ""}
            onChange={(e) => setTeamId(e.target.value ? Number(e.target.value) : undefined)}
            disabled={!championshipId || teamsLoading}
          >
            <option value="" className="text-black">
              {!championshipId ? t("Select a competition first") : t("Select team")}
            </option>
            {teamOptions.map((team) => (
              <option key={team.id} value={team.id} className="text-black">
                {team.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full max-w-xs">
          <label className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            {t("Phase")}
          </label>
          <Select
            value={momentId ? `moment:${momentId}` : bpoCategory ? `bpo:${bpoCategory}` : ""}
            onChange={(e) => handleFilterChange(e.target.value)}
            disabled={!teamId || !selectedTeam}
          >
            <option value="" className="text-black">
              {t("All phases")}
            </option>
            <optgroup label={t("General phases")}>
              {momentOptions.map((moment) => (
                <option key={moment.id} value={`moment:${moment.id}`} className="text-black">
                  {displayFootballTerm(moment.name, language)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t("Offensive set pieces")}>
              {BPO_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={`bpo:${option.value}`} className="text-black">
                  {t(option.label)}
                </option>
              ))}
            </optgroup>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        {championshipsLoading && <div className="text-sm text-muted-foreground">{t("Loading competitions...")}</div>}
        {championshipsError && <div className="text-sm text-destructive">{championshipsError}</div>}
        {teamsLoading && championshipId && <div className="text-sm text-muted-foreground">Loading teams...</div>}
        {teamsError && <div className="text-sm text-destructive">{teamsError}</div>}
        {loading && <div className="text-sm text-muted-foreground">Loading team analysis...</div>}
        {error && <div className="text-sm text-destructive">{error}</div>}
        {championshipId && !teamsLoading && teamOptions.length === 0 && (
          <div className="text-sm text-muted-foreground">No teams are available for the selected competition.</div>
        )}
        {!teamId && championshipId && !teamsLoading && teamOptions.length > 0 && (
          <div className="text-sm text-muted-foreground">Select a team to view its analysis.</div>
        )}
      </div>

      {radiography && (
        <div className="space-y-5">
          {isSpecificFilterActive ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <TopMetricCard
                title="Percentage of Goals"
                value={formattedGoalShare}
                subtitle={`${momentGoalsValue.toLocaleString("en-GB")} of ${teamGoalsValue.toLocaleString("en-GB")} goals`}
              />
              <TopMetricCard
                title="Top Scorer"
                value={bestScorer?.name ?? "—"}
                subtitle={`${bestScorer?.goals ?? 0} goals`}
                onClick={() => openRankingModal("Top Scorer", scorerRankingItems, "goal", "goals")}
              />
              <TopMetricCard
                title="Mais Assists"
                value={bestAssist?.name ?? "—"}
                subtitle={`${bestAssist?.assists ?? 0} assists`}
                onClick={() => openRankingModal("Mais Assists", assistRankingItems, "assist", "assists")}
              />
              <TopMetricCard
                title="Mais Participactions"
                value={bestParticipation?.name ?? "—"}
                subtitle={`${bestParticipation?.involvement ?? 0} involvements`}
                onClick={() =>
                  openRankingModal("Most Goal Involvements", participationRankingItems, "involvement", "involvements")
                }
              />
              <TopMetricCard
                title="Total Goals"
                value={momentGoalsValue.toLocaleString("en-GB")}
                subtitle={`Filtro: ${selectedFilterLabel}`}
              />
            </div>
          ) : (
            <div className="grid gap-4">
              <Card className="bg-[#0c1420]/70 border border-border/60">
                <CardHeader
                  title="Phases de Jogo"
                  description="Organised attack, transition and set pieces"
                />
                <CardContent className="min-h-[300px]">
                  {distribution.length > 0 ? (
                    <SimplePie data={distribution} labelKey="category" valueKey="goals" />
                  ) : (
                    <EmptyGraphState />
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {isSpecificFilterActive ? (
            <>
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="bg-[#0c1420]/70 border border-border/60">
                  <CardHeader title="Goal Map" />
                  <CardContent className={MAP_CARD_CONTENT_CLASS}>
                    <GoalEntryMap points={goalEntryPoints} />
                  </CardContent>
                </Card>
                <Card className="bg-[#0c1420]/70 border border-border/60">
                  <CardHeader title="Shot Map" />
                  <CardContent className={MAP_CARD_CONTENT_CLASS}>
                    <FieldPinMap points={shotZonePoints} pinColor="#22c55e" attackDirection={mapAttackDirection} />
                  </CardContent>
                </Card>
                <Card className="bg-[#0c1420]/70 border border-border/60">
                  <CardHeader title="Assist Locations" />
                  <CardContent className={MAP_CARD_CONTENT_CLASS}>
                    <FieldPinMap points={assistZonePoints} pinColor="#38bdf8" attackDirection={mapAttackDirection} />
                  </CardContent>
                </Card>
              </div>
              {isTransitionMomentFilter ? (
                <div className="space-y-3">
                  <div className="text-xs uppercase tracking-[0.2em] text-primary/80">
                    Recovery Areas
                  </div>
                  {transitionRecoveryBreakdown.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {transitionRecoveryBreakdown.map((entry) => (
                        <TransitionRecoveryCard key={entry.subMomentId} row={entry} />
                      ))}
                    </div>
                  ) : (
                    <Card className="bg-[#0c1420]/70 border border-border/60">
                      <CardHeader title="Recovery Areas" />
                      <CardContent>
                        <div className="rounded-xl border border-border/60 bg-slate-900/40 px-3 py-4 text-sm text-muted-foreground">
                          No recovery data for this filter.
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs uppercase tracking-[0.2em] text-primary/80">
                    Actions por Sub-phase
                  </div>
                  {subMomentActionBreakdown.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {subMomentActionBreakdown.map((entry) => (
                        <SubMomentActionCard key={entry.subMomentId} row={entry} />
                      ))}
                    </div>
                  ) : (
                    <Card className="bg-[#0c1420]/70 border border-border/60">
                      <CardHeader title="Actions por Sub-phase" />
                      <CardContent>
                        <div className="rounded-xl border border-border/60 bg-slate-900/40 px-3 py-4 text-sm text-muted-foreground">
                          No action data for this filter.
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}
              {shouldShowReferenceRanking && (
                <div className="flex justify-center">
                  <div className="w-full max-w-xl">
                    <ReferencePlayersCard rows={radiography.referencePlayers} />
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="bg-[#0c1420]/70 border border-border/60">
                  <CardHeader title="Goal Map" />
                  <CardContent className={MAP_CARD_CONTENT_CLASS}>
                    <GoalEntryMap points={goalEntryPoints} />
                  </CardContent>
                </Card>
                <Card className="bg-[#0c1420]/70 border border-border/60">
                  <CardHeader title="Shot Map" />
                  <CardContent className={MAP_CARD_CONTENT_CLASS}>
                    <FieldPinMap points={shotZonePoints} pinColor="#22c55e" attackDirection={mapAttackDirection} />
                  </CardContent>
                </Card>
                <Card className="bg-[#0c1420]/70 border border-border/60">
                  <CardHeader title="Assist Locations" />
                  <CardContent className={MAP_CARD_CONTENT_CLASS}>
                    <FieldPinMap points={assistZonePoints} pinColor="#38bdf8" attackDirection={mapAttackDirection} />
                  </CardContent>
                </Card>
              </div>

              {shouldShowTopPlayerRankings && (
                <div className="grid gap-4 lg:grid-cols-3">
                  <TopPlayersCard
                    title="Top Scoreres"
                    rows={radiography.topScorers}
                    valueKey="goals"
                    valueLabel="G"
                    onClick={() => openRankingModal("Top Scoreres", scorerRankingItems, "goal", "goals")}
                  />
                  <TopPlayersCard
                    title="Top Assists"
                    rows={radiography.topAssists}
                    valueKey="assists"
                    valueLabel="A"
                    onClick={() => openRankingModal("Top Assists", assistRankingItems, "assist", "assists")}
                  />
                  <TopPlayersCard
                    title="Top Involvements"
                    rows={radiography.topParticipation}
                    valueKey="involvement"
                    valueLabel="Part."
                    onClick={() =>
                      openRankingModal("Top Involvements", participationRankingItems, "involvement", "involvements")
                    }
                  />
                </div>
              )}
            </>
          )}

          {radiography && (
            <Card className="border-border/60 bg-[#0c1420]/70">
              <CardHeader
                title={`${t(isSpecificFilterActive ? "Goals in this filter" : "All goals")} (${filteredGoals.length})`}
                description={t("Select a goal to watch its video and review its data.")}
              />
              <CardContent>
                {filteredGoals.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/60 p-4 text-sm text-muted-foreground">
                    {t("There are no goals for this selection.")}
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="space-y-3 rounded-xl border border-border/60 bg-black/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-white">
                            {selectedVideoGoal?.scorerName} · {selectedVideoGoal?.minute}&apos;
                          </div>
                          <div className="text-xs text-muted-foreground">
                            vs {selectedVideoGoal?.opponentName ?? "—"}
                            {selectedVideoGoal?.assistName ? ` · Assist: ${selectedVideoGoal.assistName}` : ""}
                          </div>
                        </div>
                        <div className="text-xs text-primary">
                          {selectedVideoGoal?.attackDirection === "right_to_left" ? `← ${t("Right to left")}` : `${t("Left to right")} →`}
                        </div>
                      </div>
                      {selectedVideoGoal?.videoPlaybackUrl ? (
                        <video
                          key={selectedVideoGoal.id}
                          controls
                          className="aspect-video w-full rounded-xl border border-border/60 bg-black object-contain"
                          src={selectedVideoGoal.videoPlaybackUrl}
                        />
                      ) : (
                        <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-border/60 bg-black/40 text-sm text-muted-foreground">
                          {t("This goal has no video.")}
                        </div>
                      )}
                    </div>
                    <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
                      {filteredGoals.map((goal) => (
                        <div
                          key={goal.id}
                          className={cn(
                            "w-full rounded-xl border p-3 text-left transition",
                            goal.id === selectedVideoGoal?.id
                              ? "border-primary/60 bg-primary/10"
                              : "border-border/60 bg-slate-950/30 hover:border-primary/30"
                          )}
                        >
                          <button type="button" className="w-full text-left" onClick={() => setSelectedVideoGoalId(goal.id)}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-semibold text-white">{goal.scorerName}</span>
                              <span className="text-xs text-primary">{goal.minute}&apos;</span>
                            </div>
                            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                              {goal.hasVideo ? <Video className="h-3.5 w-3.5 text-primary" /> : <PlayCircle className="h-3.5 w-3.5 opacity-40" />}
                              <span>vs {goal.opponentName ?? "—"}</span>
                            </div>
                            <div className="mt-1 text-[11px] text-muted-foreground">
                              {displayFootballTerm(goal.momentName, language)}
                              {goal.subMomentName ? ` · ${displayFootballTerm(goal.subMomentName, language)}` : ""}
                            </div>
                          </button>
                          <Link
                            href={`/stats/goal/${goal.id}`}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:text-primary"
                          >
                            <ExternalLink className="h-3 w-3" /> {t("View details")}
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

        </div>
      )}
      <RankingModal
        open={Boolean(rankingModal)}
        title={rankingModal?.title ?? "Ranking"}
        items={rankingModal?.items ?? []}
        singularLabel={rankingModal?.singularLabel ?? "valor"}
        pluralLabel={rankingModal?.pluralLabel ?? "valores"}
        onOpenChange={(open) => {
          if (!open) setRankingModal(null);
        }}
      />
    </div>
  );
}
