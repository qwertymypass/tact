import {
  Bot,
  CheckCircle2,
  Circle,
  CircleDot,
  SignalHigh,
  SignalLow,
  SignalMedium,
  User,
  Users,
} from "lucide-react";
import type { AssigneeType, TaskPriority, TaskStatus } from "../types";

export const STATUS_META: Record<
  TaskStatus,
  { label: string; shortLabel: string; colorClass: string; dotClass: string }
> = {
  todo: {
    label: "К выполнению",
    shortLabel: "К выполнению",
    colorClass: "text-[#8A8F98]",
    dotClass: "bg-[#8A8F98]",
  },
  in_progress: {
    label: "В работе",
    shortLabel: "В работе",
    colorClass: "text-[#F2C94C]",
    dotClass: "bg-[#F2C94C]",
  },
  done: {
    label: "Готово",
    shortLabel: "Готово",
    colorClass: "text-[#5E6AD2]",
    dotClass: "bg-[#5E6AD2]",
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; colorClass: string; badgeClass: string }
> = {
  high: {
    label: "Высокий",
    colorClass: "text-[#EB5757]",
    badgeClass: "bg-[#EB5757]/12 text-[#F27474] border-[#EB5757]/25",
  },
  medium: {
    label: "Средний",
    colorClass: "text-[#F2994A]",
    badgeClass: "bg-[#F2994A]/12 text-[#F5AD6B] border-[#F2994A]/25",
  },
  low: {
    label: "Низкий",
    colorClass: "text-[#6E7480]",
    badgeClass: "bg-white/[0.04] text-[#8A8F98] border-white/[0.08]",
  },
};

export const ASSIGNEE_META: Record<
  AssigneeType,
  { label: string; shortLabel: string; badgeClass: string; iconClass: string }
> = {
  agent: {
    label: "Для агентов",
    shortLabel: "Агенты",
    badgeClass: "bg-violet-500/12 text-violet-300 border-violet-500/25",
    iconClass: "text-violet-400",
  },
  human: {
    label: "Для людей",
    shortLabel: "Люди",
    badgeClass: "bg-sky-500/12 text-sky-300 border-sky-500/25",
    iconClass: "text-sky-400",
  },
  any: {
    label: "Для людей или агентов",
    shortLabel: "Люди / Агенты",
    badgeClass: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
    iconClass: "text-emerald-400",
  },
};

export function AssigneeIcon({
  assigneeType,
  className = "w-3 h-3",
}: {
  assigneeType: AssigneeType;
  className?: string;
}) {
  if (assigneeType === "agent") {
    return <Bot className={`${className} text-violet-400`} />;
  }
  if (assigneeType === "human") {
    return <User className={`${className} text-sky-400`} />;
  }
  return <Users className={`${className} text-emerald-400`} />;
}

export function AssigneeBadge({
  assigneeType,
  compact = true,
}: {
  assigneeType: AssigneeType;
  compact?: boolean;
}) {
  const meta = ASSIGNEE_META[assigneeType] ?? ASSIGNEE_META.any;
  return (
    <span
      title={meta.label}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10.5px] font-medium shrink-0 ${meta.badgeClass}`}
    >
      <AssigneeIcon assigneeType={assigneeType} className="w-3 h-3" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function StatusIcon({ status, className = "w-3.5 h-3.5" }: { status: TaskStatus; className?: string }) {
  if (status === "done") {
    return <CheckCircle2 className={`${className} text-[#5E6AD2]`} />;
  }
  if (status === "in_progress") {
    return <CircleDot className={`${className} text-[#F2C94C]`} />;
  }
  return <Circle className={`${className} text-[#6E7480]`} />;
}

export function PriorityIcon({ priority, className = "w-3.5 h-3.5" }: { priority: TaskPriority; className?: string }) {
  if (priority === "high") {
    return <SignalHigh className={`${className} text-[#EB5757]`} />;
  }
  if (priority === "medium") {
    return <SignalMedium className={`${className} text-[#F2994A]`} />;
  }
  return <SignalLow className={`${className} text-[#6E7480]`} />;
}

const KNOWN_AUTHOR_STYLES: Record<string, { badge: string; dot: string }> = {
  user: {
    badge: "bg-zinc-500/15 text-zinc-200 border-zinc-500/30",
    dot: "bg-zinc-300",
  },
  "claude-code": {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
  },
  claude: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
  },
  opencode: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-400",
  },
  antigravity: {
    badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    dot: "bg-indigo-400",
  },
  cursor: {
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    dot: "bg-sky-400",
  },
  codex: {
    badge: "bg-teal-500/15 text-teal-300 border-teal-500/30",
    dot: "bg-teal-400",
  },
};

const FALLBACK_AUTHOR_STYLES = [
  { badge: "bg-violet-500/15 text-violet-300 border-violet-500/30", dot: "bg-violet-400" },
  { badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30", dot: "bg-cyan-400" },
  { badge: "bg-pink-500/15 text-pink-300 border-pink-500/30", dot: "bg-pink-400" },
  { badge: "bg-lime-500/15 text-lime-300 border-lime-500/30", dot: "bg-lime-400" },
];

export const AUTHOR_PRESETS = [
  "user",
  "claude-code",
  "opencode",
  "antigravity",
  "cursor",
  "codex",
] as const;

export function getAuthorStyle(author: string): { badge: string; dot: string } {
  const key = author.trim().toLowerCase();
  const known = KNOWN_AUTHOR_STYLES[key];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return FALLBACK_AUTHOR_STYLES[Math.abs(hash) % FALLBACK_AUTHOR_STYLES.length];
}

export function AuthorBadge({ author }: { author: string }) {
  const style = getAuthorStyle(author);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${style.badge}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {author}
    </span>
  );
}

export function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "только что";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} мин назад`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ч назад`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays} дн назад`;
  return new Date(ts).toLocaleDateString("ru-RU", { month: "short", day: "numeric" });
}
