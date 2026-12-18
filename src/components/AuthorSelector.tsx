import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { AUTHOR_PRESETS, getAuthorStyle } from "./Badges";

interface AuthorSelectorProps {
  value: string;
  onChange: (author: string) => void;
  label?: string;
  compact?: boolean;
}

export function AuthorSelector({
  value,
  onChange,
  label = "От имени",
  compact = false,
}: AuthorSelectorProps) {
  const isPreset = AUTHOR_PRESETS.some(
    (preset) => preset.toLowerCase() === value.trim().toLowerCase()
  );
  const [customMode, setCustomMode] = useState(!isPreset && value.trim().length > 0);
  const style = getAuthorStyle(value || "user");

  if (customMode) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11.5px] text-[#7A808B]">
        {label && <span className="shrink-0">{label}</span>}
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.12] focus-within:border-[#5E6AD2]">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Имя автора"
            className="w-28 bg-transparent text-[11.5px] text-[#ECEEF2] placeholder:text-[#5C616B] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setCustomMode(false);
            if (!value.trim()) onChange("user");
          }}
          className="text-[10.5px] text-[#7A808B] hover:text-[#ECEEF2] px-1 cursor-pointer shrink-0"
        >
          список
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-[11.5px] text-[#7A808B]">
      {label && <span className="shrink-0">{label}</span>}
      <div
        className={`relative inline-flex items-center gap-1.5 rounded-md bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.15] focus-within:border-[#5E6AD2] transition-colors pl-2 pr-1.5 ${
          compact ? "h-6" : "h-7"
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
        <select
          value={isPreset ? value.toLowerCase() : "__custom__"}
          onChange={(e) => {
            if (e.target.value === "__custom__") {
              setCustomMode(true);
            } else {
              onChange(e.target.value);
            }
          }}
          className={`appearance-none bg-transparent border-0 pr-4 ${
            compact ? "text-[11px]" : "text-[11.5px]"
          } text-[#D2D6DE] focus:outline-none cursor-pointer`}
        >
          {AUTHOR_PRESETS.map((preset) => (
            <option key={preset} value={preset} className="bg-[#14161B] text-[#ECEEF2]">
              {preset === "user" ? "user (пользователь)" : preset}
            </option>
          ))}
          <option value="__custom__" className="bg-[#14161B] text-[#ECEEF2]">
            Другой автор...
          </option>
        </select>
        <ChevronDown className="w-3 h-3 text-[#7A808B] pointer-events-none absolute right-1.5" />
      </div>
    </div>
  );
}
