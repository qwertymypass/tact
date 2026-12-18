#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { copyFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const SKILL_SOURCE = path.join(PLUGIN_ROOT, "skills", "tact", "SKILL.md");
const RULES_SOURCE = path.join(PLUGIN_ROOT, "rules", "AGENTS.md");
const DEFAULT_MCP_URL = "http://127.0.0.1:4321/mcp";
const SERVER_NAME = "tact";
const LAUNCH_AGENT_LABEL = "com.tact.mcp";
const RULES_START_MARKER = "<!-- tact:start -->";
const RULES_END_MARKER = "<!-- tact:end -->";

const ALL_HARNESS_IDS = [
  "antigravity",
  "claude-code",
  "opencode",
  "codex",
  "cursor",
  "windsurf",
  "gemini-cli",
  "agents-skills",
];

function hasCommand(cmd) {
  try {
    const checker = process.platform === "win32" ? "where" : "which";
    execFileSync(checker, [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function detectClaudeProfileDirs(homeDir, explicitDirs = []) {
  if (explicitDirs.length > 0) {
    return Array.from(
      new Set(
        explicitDirs.map((d) =>
          d.startsWith("~/") ? path.join(homeDir, d.slice(2)) : path.resolve(d)
        )
      )
    );
  }

  const found = [];
  if (existsSync(homeDir)) {
    for (const name of readdirSync(homeDir)) {
      if (name !== ".claude" && !name.startsWith(".claude-")) continue;
      const fullPath = path.join(homeDir, name);
      try {
        if (!statSync(fullPath).isDirectory()) continue;
        // Confirm it looks like a Claude Code profile dir (exclude plugin data dirs like ~/.claude-mem)
        if (
          name === ".claude" ||
          existsSync(path.join(fullPath, ".claude.json")) ||
          (existsSync(path.join(fullPath, "settings.json")) &&
            (existsSync(path.join(fullPath, "projects")) ||
              existsSync(path.join(fullPath, "history.jsonl"))))
        ) {
          found.push(fullPath);
        }
      } catch {
        // ignore unreadable entries
      }
    }
  }

  found.sort((a, b) => {
    if (path.basename(a) === ".claude") return -1;
    if (path.basename(b) === ".claude") return 1;
    return a.localeCompare(b);
  });
  return found;
}

function detectHarnesses(homeDir, checkPath = true, explicitClaudeDirs = []) {
  const has = (rel) => existsSync(path.join(homeDir, rel));
  const cmd = (c) => (checkPath ? hasCommand(c) : false);
  const claudeDirs = detectClaudeProfileDirs(homeDir, explicitClaudeDirs);

  return [
    {
      id: "antigravity",
      name: "Antigravity",
      detected: has(".gemini/config") || has(".gemini") || cmd("agy"),
      reason: has(".gemini/config")
        ? "~/.gemini/config"
        : has(".gemini")
          ? "~/.gemini"
          : "agy CLI",
    },
    {
      id: "claude-code",
      name: "Claude Code",
      detected: claudeDirs.length > 0 || has(".claude.json") || cmd("claude"),
      reason:
        claudeDirs.length > 0
          ? claudeDirs.map((d) => `~/${path.relative(homeDir, d)}`).join(", ")
          : has(".claude.json")
            ? "~/.claude.json"
            : "claude CLI",
    },
    {
      id: "opencode",
      name: "OpenCode",
      detected: has(".config/opencode") || cmd("opencode"),
      reason: has(".config/opencode") ? "~/.config/opencode" : "opencode CLI",
    },
    {
      id: "codex",
      name: "OpenAI Codex CLI",
      detected: has(".codex") || cmd("codex"),
      reason: has(".codex") ? "~/.codex" : "codex CLI",
    },
    {
      id: "cursor",
      name: "Cursor",
      detected: has(".cursor") || cmd("cursor"),
      reason: has(".cursor") ? "~/.cursor" : "cursor CLI",
    },
    {
      id: "windsurf",
      name: "Windsurf",
      detected: has(".codeium/windsurf"),
      reason: "~/.codeium/windsurf",
    },
    {
      id: "gemini-cli",
      name: "Gemini CLI",
      detected: has(".gemini/settings.json") || cmd("gemini"),
      reason: has(".gemini/settings.json") ? "~/.gemini/settings.json" : "gemini CLI",
    },
    {
      id: "agents-skills",
      name: "Shared Agent Skills (~/.agents)",
      detected: true,
      reason: "cross-agent standard",
    },
  ];
}

async function backupOnce(filePath) {
  if (!existsSync(filePath)) return;
  const bakPath = `${filePath}.bak`;
  if (!existsSync(bakPath)) {
    await copyFile(filePath, bakPath);
  }
}

async function writeTextAtomic(filePath, content) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, content, "utf8");
  await rename(tmpPath, filePath);
}

async function readJsonSafe(filePath) {
  if (!existsSync(filePath)) return {};
  const raw = await readFile(filePath, "utf8");
  if (!raw.trim()) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Expected JSON object in ${filePath}`);
  }
  return parsed;
}

async function installSkill(targetPath, dryRun) {
  if (dryRun) return;
  const content = await readFile(SKILL_SOURCE, "utf8");
  await writeTextAtomic(targetPath, content);
}

async function removeSkillDir(skillDir, dryRun) {
  if (!existsSync(skillDir)) return false;
  if (!dryRun) {
    await rm(skillDir, { recursive: true, force: true });
  }
  return true;
}

async function upsertManagedRulesBlock(targetPath, dryRun) {
  if (dryRun) return;
  const rulesText = (await readFile(RULES_SOURCE, "utf8")).trim();
  const block = `${RULES_START_MARKER}\n${rulesText}\n${RULES_END_MARKER}`;
  const existing = existsSync(targetPath) ? await readFile(targetPath, "utf8") : "";

  if (existing) await backupOnce(targetPath);

  const blockRe = new RegExp(
    `${escapeRegExp(RULES_START_MARKER)}[\\s\\S]*?${escapeRegExp(RULES_END_MARKER)}`,
    "m"
  );
  let next;
  if (blockRe.test(existing)) {
    next = existing.replace(blockRe, block);
  } else if (existing.trim()) {
    next = `${existing.trimEnd()}\n\n${block}\n`;
  } else {
    next = `${block}\n`;
  }
  await writeTextAtomic(targetPath, next);
}

async function removeManagedRulesBlock(targetPath, dryRun) {
  if (!existsSync(targetPath)) return false;
  const existing = await readFile(targetPath, "utf8");
  const blockRe = new RegExp(
    `\\n*${escapeRegExp(RULES_START_MARKER)}[\\s\\S]*?${escapeRegExp(RULES_END_MARKER)}\\n*`,
    "m"
  );
  if (!blockRe.test(existing)) return false;

  if (!dryRun) {
    await backupOnce(targetPath);
    const cleaned = existing.replace(blockRe, "\n\n").trim();
    if (!cleaned) {
      await rm(targetPath, { force: true });
    } else {
      await writeTextAtomic(targetPath, `${cleaned}\n`);
    }
  }
  return true;
}

async function upsertNestedJson(filePath, rootKey, entry, dryRun) {
  if (dryRun) return;
  await backupOnce(filePath);
  const json = await readJsonSafe(filePath);
  const existing =
    json[rootKey] && typeof json[rootKey] === "object" && !Array.isArray(json[rootKey])
      ? { ...json[rootKey] }
      : {};
  existing[SERVER_NAME] = entry;
  json[rootKey] = existing;
  await writeTextAtomic(filePath, `${JSON.stringify(json, null, 2)}\n`);
}

async function removeNestedJson(filePath, rootKey, dryRun) {
  if (!existsSync(filePath)) return false;
  const json = await readJsonSafe(filePath);
  if (!json[rootKey] || typeof json[rootKey] !== "object" || Array.isArray(json[rootKey])) {
    return false;
  }
  const map = { ...json[rootKey] };
  if (!(SERVER_NAME in map)) return false;
  delete map[SERVER_NAME];
  json[rootKey] = map;
  if (!dryRun) {
    await backupOnce(filePath);
    await writeTextAtomic(filePath, `${JSON.stringify(json, null, 2)}\n`);
  }
  return true;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function upsertCodexToml(content, mcpUrl) {
  const escaped = escapeRegExp(SERVER_NAME);
  const headerRe = new RegExp(`^\\[mcp_servers\\.(?:"${escaped}"|${escaped})\\]\\s*$`, "m");
  const newBlock = [`[mcp_servers.${SERVER_NAME}]`, `url = ${JSON.stringify(mcpUrl)}`].join("\n");

  const match = headerRe.exec(content);
  if (match && match.index !== undefined) {
    const start = match.index;
    const afterHeader = start + match[0].length;
    const rest = content.slice(afterHeader);
    const nextSection = /^\s*\[/m.exec(rest);
    const end = nextSection ? afterHeader + nextSection.index : content.length;
    const before = content.slice(0, start);
    const after = content.slice(end);
    const sep = after.length > 0 ? "\n\n" : "\n";
    return `${before}${newBlock}${sep}${after.replace(/^\n+/, "")}`;
  }

  const trimmed = content.trimEnd();
  return trimmed ? `${trimmed}\n\n${newBlock}\n` : `${newBlock}\n`;
}

function removeCodexToml(content) {
  const escaped = escapeRegExp(SERVER_NAME);
  const headerRe = new RegExp(`^\\[mcp_servers\\.(?:"${escaped}"|${escaped})\\]\\s*$`, "m");
  const match = headerRe.exec(content);
  if (!match || match.index === undefined) return { changed: false, content };

  const start = match.index;
  const afterHeader = start + match[0].length;
  const rest = content.slice(afterHeader);
  const nextSection = /^\s*\[/m.exec(rest);
  const end = nextSection ? afterHeader + nextSection.index : content.length;

  const before = content.slice(0, start).replace(/\n+$/, "");
  const after = content.slice(end).replace(/^\n+/, "");
  if (!before && !after) return { changed: true, content: "" };
  if (!before) return { changed: true, content: `${after}\n` };
  if (!after) return { changed: true, content: `${before}\n` };
  return {
    changed: true,
    content: `${before}\n\n${after.endsWith("\n") ? after : `${after}\n`}`,
  };
}

async function setupAntigravity(homeDir, dryRun) {
  const pluginsJsonPath = path.join(homeDir, ".gemini", "config", "plugins.json");
  const parentDir = path.dirname(PLUGIN_ROOT);
  const pluginDirName = path.basename(PLUGIN_ROOT);

  if (!dryRun) {
    await backupOnce(pluginsJsonPath);
    const json = await readJsonSafe(pluginsJsonPath);
    const rawEntries = Array.isArray(json.entries) ? json.entries : [];

    let updated = false;
    const nextEntries = rawEntries.map((entry) => {
      if (
        entry &&
        typeof entry === "object" &&
        typeof entry.path === "string" &&
        path.resolve(entry.path) === path.resolve(parentDir)
      ) {
        if (Array.isArray(entry.include_only)) {
          const set = new Set(entry.include_only.filter((x) => typeof x === "string"));
          set.add(pluginDirName);
          updated = true;
          return { ...entry, include_only: Array.from(set) };
        }
        updated = true;
        return entry;
      }
      return entry;
    });

    if (!updated) {
      nextEntries.push({ path: parentDir, include_only: [pluginDirName] });
    }

    json.entries = nextEntries;
    await writeTextAtomic(pluginsJsonPath, `${JSON.stringify(json, null, 2)}\n`);
  }

  return [`plugin registered in ${pluginsJsonPath} (MCP + rules + skill)`];
}

async function uninstallAntigravity(homeDir, dryRun) {
  const pluginsJsonPath = path.join(homeDir, ".gemini", "config", "plugins.json");
  if (!existsSync(pluginsJsonPath)) return [];

  const json = await readJsonSafe(pluginsJsonPath);
  if (!Array.isArray(json.entries)) return [];

  const parentDir = path.dirname(PLUGIN_ROOT);
  const pluginDirName = path.basename(PLUGIN_ROOT);
  let changed = false;
  const nextEntries = [];

  for (const raw of json.entries) {
    if (
      raw &&
      typeof raw === "object" &&
      typeof raw.path === "string" &&
      path.resolve(raw.path) === path.resolve(parentDir) &&
      Array.isArray(raw.include_only)
    ) {
      const filtered = raw.include_only.filter((x) => x !== pluginDirName);
      if (filtered.length !== raw.include_only.length) changed = true;
      if (filtered.length > 0) nextEntries.push({ ...raw, include_only: filtered });
      continue;
    }
    nextEntries.push(raw);
  }

  if (changed) {
    if (!dryRun) {
      await backupOnce(pluginsJsonPath);
      json.entries = nextEntries;
      await writeTextAtomic(pluginsJsonPath, `${JSON.stringify(json, null, 2)}\n`);
    }
    return [`removed plugin entry from ${pluginsJsonPath}`];
  }
  return [];
}

async function runInstall({ homeDir, mcpUrl, only, all, dryRun, checkPath, claudeDirs }) {
  const detected = detectHarnesses(homeDir, checkPath, claudeDirs);
  const resolvedClaudeDirs = detectClaudeProfileDirs(homeDir, claudeDirs);
  const targets = new Set(
    only.length > 0
      ? only
      : all
        ? ALL_HARNESS_IDS
        : detected.filter((h) => h.detected).map((h) => h.id)
  );

  console.log(
    `\nTact Plugin Setup ${dryRun ? "(dry-run)" : ""}\nPlugin root: ${PLUGIN_ROOT}\nMCP endpoint: ${mcpUrl}\n`
  );

  for (const h of detected) {
    if (!targets.has(h.id)) {
      console.log(`  - ${h.name}: skipped (not detected)`);
      continue;
    }

    const details = [];
    try {
      switch (h.id) {
        case "antigravity":
          details.push(...(await setupAntigravity(homeDir, dryRun)));
          break;

        case "claude-code": {
          const profileDirs =
            resolvedClaudeDirs.length > 0
              ? resolvedClaudeDirs
              : [path.join(homeDir, ".claude")];
          const defaultClaudeDir = path.join(homeDir, ".claude");
          const mcpEntry = { type: "http", url: mcpUrl };

          for (const dir of profileDirs) {
            const isDefault = path.resolve(dir) === path.resolve(defaultClaudeDir);
            if (isDefault) {
              const rootMcpFile = path.join(homeDir, ".claude.json");
              await upsertNestedJson(rootMcpFile, "mcpServers", mcpEntry, dryRun);
              details.push(`MCP configured in ${rootMcpFile}`);

              const innerMcpFile = path.join(dir, ".claude.json");
              if (existsSync(innerMcpFile)) {
                await upsertNestedJson(innerMcpFile, "mcpServers", mcpEntry, dryRun);
                details.push(`MCP configured in ${innerMcpFile}`);
              }
            } else {
              const profileMcpFile = path.join(dir, ".claude.json");
              await upsertNestedJson(profileMcpFile, "mcpServers", mcpEntry, dryRun);
              details.push(`MCP configured in ${profileMcpFile}`);
            }

            const skillFile = path.join(dir, "skills", "tact", "SKILL.md");
            await installSkill(skillFile, dryRun);
            details.push(`skill installed at ${skillFile}`);

            const claudeMd = path.join(dir, "CLAUDE.md");
            await upsertManagedRulesBlock(claudeMd, dryRun);
            details.push(`rules installed in ${claudeMd}`);
          }
          break;
        }

        case "opencode": {
          const cfgFile = path.join(homeDir, ".config", "opencode", "opencode.json");
          const skillFile = path.join(homeDir, ".config", "opencode", "skills", "tact", "SKILL.md");
          await upsertNestedJson(
            cfgFile,
            "mcp",
            { type: "remote", url: mcpUrl, enabled: true },
            dryRun
          );
          await installSkill(skillFile, dryRun);
          details.push(`MCP configured in ${cfgFile}`, `skill installed at ${skillFile}`);
          break;
        }

        case "codex": {
          const tomlFile = path.join(homeDir, ".codex", "config.toml");
          const skillFile = path.join(homeDir, ".codex", "skills", "tact", "SKILL.md");
          if (!dryRun) {
            await backupOnce(tomlFile);
            const existing = existsSync(tomlFile) ? await readFile(tomlFile, "utf8") : "";
            await writeTextAtomic(tomlFile, upsertCodexToml(existing, mcpUrl));
          }
          await installSkill(skillFile, dryRun);
          details.push(`MCP configured in ${tomlFile}`, `skill installed at ${skillFile}`);
          break;
        }

        case "cursor": {
          const mcpFile = path.join(homeDir, ".cursor", "mcp.json");
          const skillFile = path.join(homeDir, ".cursor", "skills", "tact", "SKILL.md");
          await upsertNestedJson(mcpFile, "mcpServers", { url: mcpUrl }, dryRun);
          await installSkill(skillFile, dryRun);
          details.push(`MCP configured in ${mcpFile}`, `skill installed at ${skillFile}`);
          break;
        }

        case "windsurf": {
          const mcpFile = path.join(homeDir, ".codeium", "windsurf", "mcp_config.json");
          await upsertNestedJson(mcpFile, "mcpServers", { serverUrl: mcpUrl }, dryRun);
          details.push(`MCP configured in ${mcpFile}`);
          break;
        }

        case "gemini-cli": {
          const cfgFile = path.join(homeDir, ".gemini", "settings.json");
          await upsertNestedJson(cfgFile, "mcpServers", { httpUrl: mcpUrl }, dryRun);
          details.push(`MCP configured in ${cfgFile}`);
          break;
        }

        case "agents-skills": {
          const skillFile = path.join(homeDir, ".agents", "skills", "tact", "SKILL.md");
          await installSkill(skillFile, dryRun);
          details.push(`skill installed at ${skillFile}`);
          break;
        }
      }

      console.log(`  ✓ ${h.name}`);
      for (const d of details) console.log(`      • ${d}`);
    } catch (err) {
      console.error(`  ✗ ${h.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  console.log(
    dryRun
      ? "\nDry-run complete. Re-run without --dry-run to apply changes.\n"
      : "\nDone! Restart active agent sessions so they pick up the Tact plugin & MCP tools.\n"
  );
}

async function runUninstall({ homeDir, dryRun, claudeDirs }) {
  console.log(`\nRemoving Tact Plugin ${dryRun ? "(dry-run)" : ""}...\n`);
  const resolvedClaudeDirs = detectClaudeProfileDirs(homeDir, claudeDirs);

  const ops = [
    ["Antigravity", () => uninstallAntigravity(homeDir, dryRun)],
    [
      "Claude Code",
      async () => {
        const res = [];
        if (await removeNestedJson(path.join(homeDir, ".claude.json"), "mcpServers", dryRun)) {
          res.push("removed MCP from ~/.claude.json");
        }
        const profileDirs =
          resolvedClaudeDirs.length > 0
            ? resolvedClaudeDirs
            : [path.join(homeDir, ".claude")];
        for (const dir of profileDirs) {
          const rel = `~/${path.relative(homeDir, dir)}`;
          if (await removeNestedJson(path.join(dir, ".claude.json"), "mcpServers", dryRun)) {
            res.push(`removed MCP from ${rel}/.claude.json`);
          }
          if (await removeSkillDir(path.join(dir, "skills", "tact"), dryRun)) {
            res.push(`removed ${rel}/skills/tact`);
          }
          if (await removeManagedRulesBlock(path.join(dir, "CLAUDE.md"), dryRun)) {
            res.push(`removed Tact rules from ${rel}/CLAUDE.md`);
          }
        }
        return res;
      },
    ],
    [
      "OpenCode",
      async () => {
        const res = [];
        if (
          await removeNestedJson(
            path.join(homeDir, ".config", "opencode", "opencode.json"),
            "mcp",
            dryRun
          )
        ) {
          res.push("removed MCP from ~/.config/opencode/opencode.json");
        }
        if (
          await removeSkillDir(path.join(homeDir, ".config", "opencode", "skills", "tact"), dryRun)
        ) {
          res.push("removed ~/.config/opencode/skills/tact");
        }
        return res;
      },
    ],
    [
      "OpenAI Codex CLI",
      async () => {
        const res = [];
        const tomlFile = path.join(homeDir, ".codex", "config.toml");
        if (existsSync(tomlFile)) {
          const existing = await readFile(tomlFile, "utf8");
          const { changed, content } = removeCodexToml(existing);
          if (changed) {
            if (!dryRun) {
              await backupOnce(tomlFile);
              await writeTextAtomic(tomlFile, content);
            }
            res.push("removed MCP from ~/.codex/config.toml");
          }
        }
        if (await removeSkillDir(path.join(homeDir, ".codex", "skills", "tact"), dryRun)) {
          res.push("removed ~/.codex/skills/tact");
        }
        return res;
      },
    ],
    [
      "Cursor",
      async () => {
        const res = [];
        if (
          await removeNestedJson(path.join(homeDir, ".cursor", "mcp.json"), "mcpServers", dryRun)
        ) {
          res.push("removed MCP from ~/.cursor/mcp.json");
        }
        if (await removeSkillDir(path.join(homeDir, ".cursor", "skills", "tact"), dryRun)) {
          res.push("removed ~/.cursor/skills/tact");
        }
        return res;
      },
    ],
    [
      "Windsurf",
      async () => {
        const res = [];
        if (
          await removeNestedJson(
            path.join(homeDir, ".codeium", "windsurf", "mcp_config.json"),
            "mcpServers",
            dryRun
          )
        ) {
          res.push("removed MCP from ~/.codeium/windsurf/mcp_config.json");
        }
        return res;
      },
    ],
    [
      "Gemini CLI",
      async () => {
        const res = [];
        if (
          await removeNestedJson(
            path.join(homeDir, ".gemini", "settings.json"),
            "mcpServers",
            dryRun
          )
        ) {
          res.push("removed MCP from ~/.gemini/settings.json");
        }
        return res;
      },
    ],
    [
      "Shared Agent Skills",
      async () => {
        const res = [];
        if (await removeSkillDir(path.join(homeDir, ".agents", "skills", "tact"), dryRun)) {
          res.push("removed ~/.agents/skills/tact");
        }
        return res;
      },
    ],
  ];

  for (const [name, fn] of ops) {
    const details = await fn();
    if (details.length > 0) {
      console.log(`  ✓ ${name}`);
      for (const d of details) console.log(`      • ${d}`);
    }
  }
  console.log("\nUninstall complete.\n");
}

function resolveTactBinary() {
  const candidates = [
    "/Applications/Tact.app/Contents/MacOS/tact",
    path.join(PLUGIN_ROOT, "src-tauri", "target", "release", "tact"),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function getLaunchAgentPlistPath(homeDir) {
  return path.join(homeDir, "Library", "LaunchAgents", `${LAUNCH_AGENT_LABEL}.plist`);
}

function buildLaunchAgentPlist(binaryPath, logPath) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LAUNCH_AGENT_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${binaryPath}</string>
    <string>--mcp-daemon</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${logPath}</string>
  <key>StandardErrorPath</key>
  <string>${logPath}</string>
</dict>
</plist>
`;
}

async function runService({ subcommand, homeDir, dryRun, mcpUrl }) {
  if (process.platform !== "darwin") {
    console.error("Background LaunchAgent service is currently supported on macOS only.");
    process.exit(1);
  }

  const plistPath = getLaunchAgentPlistPath(homeDir);
  const logPath = path.join(homeDir, "Library", "Logs", "tact-mcp.log");
  const uid = process.getuid?.() ?? "";
  const domain = `gui/${uid}`;

  if (subcommand === "install") {
    const binaryPath = resolveTactBinary();
    if (!binaryPath) {
      console.error(
        "Could not find Tact binary at /Applications/Tact.app or src-tauri/target/release/tact.\nRun `npm run tauri:build -- --bundles app` first."
      );
      process.exit(1);
    }

    console.log(`\nInstalling Tact MCP LaunchAgent ${dryRun ? "(dry-run)" : ""}`);
    console.log(`  Binary : ${binaryPath}`);
    console.log(`  Plist  : ${plistPath}`);
    console.log(`  Log    : ${logPath}\n`);

    if (!dryRun) {
      await mkdir(path.dirname(logPath), { recursive: true });
      await writeTextAtomic(plistPath, buildLaunchAgentPlist(binaryPath, logPath));
      try {
        execFileSync("launchctl", ["bootout", domain, plistPath], { stdio: "ignore" });
      } catch {
        // not loaded yet
      }
      execFileSync("launchctl", ["bootstrap", domain, plistPath], { stdio: "inherit" });
      try {
        execFileSync("launchctl", ["kickstart", "-k", `${domain}/${LAUNCH_AGENT_LABEL}`], {
          stdio: "ignore",
        });
      } catch {
        // already running
      }
      console.log("  ✓ Tact MCP daemon installed and started (always-on, survives UI quit & reboot).\n");
    }
    return;
  }

  if (subcommand === "uninstall") {
    console.log(`\nRemoving Tact MCP LaunchAgent ${dryRun ? "(dry-run)" : ""}...\n`);
    if (!dryRun) {
      try {
        execFileSync("launchctl", ["bootout", domain, plistPath], { stdio: "ignore" });
      } catch {
        // not loaded
      }
      if (existsSync(plistPath)) {
        await rm(plistPath, { force: true });
        console.log(`  ✓ Removed ${plistPath}`);
      } else {
        console.log("  - LaunchAgent plist not found");
      }
    }
    console.log();
    return;
  }

  // status
  const installed = existsSync(plistPath);
  const healthUrl = mcpUrl.replace(/\/mcp\/?$/, "/health");
  let health = "offline";
  try {
    const resp = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
    if (resp.ok) health = `online (${mcpUrl})`;
  } catch {
    // offline
  }
  console.log(`\nTact MCP Background Service Status`);
  console.log(`  LaunchAgent : ${installed ? `installed (${plistPath})` : "not installed"}`);
  console.log(`  MCP server  : ${health}`);
  console.log(`  Log file    : ${logPath}\n`);
}

async function runStatus({ homeDir, mcpUrl, claudeDirs }) {
  const healthUrl = mcpUrl.replace(/\/mcp\/?$/, "/health");
  let serverStatus = "offline (launch Tact app to start MCP server)";
  try {
    const resp = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
    if (resp.ok) {
      serverStatus = `online (${mcpUrl})`;
    }
  } catch {
    // offline
  }

  console.log(`\nTact Plugin Status`);
  console.log(`  Plugin root : ${PLUGIN_ROOT}`);
  console.log(`  MCP server  : ${serverStatus}\n`);

  const detected = detectHarnesses(homeDir, true, claudeDirs);
  console.log("  Detected harnesses:");
  for (const h of detected) {
    console.log(`    ${h.detected ? "●" : "○"} ${h.name} (${h.detected ? h.reason : "not detected"})`);
  }
  console.log();
}

function parseArgs(argv) {
  const args = argv.slice(2);
  let command = "install";
  let subcommand = "status";
  let dryRun = false;
  let all = false;
  let only = [];
  let claudeDirs = [];
  let mcpUrl = DEFAULT_MCP_URL;
  let homeDir = os.homedir();
  let checkPath = true;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "install" || arg === "uninstall" || arg === "status") {
      if (command === "service") {
        subcommand = arg;
      } else {
        command = arg;
      }
    } else if (arg === "service") {
      command = "service";
      subcommand = "status";
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--all") {
      all = true;
    } else if (arg === "--only" && args[i + 1]) {
      only = args[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === "--claude-dirs" && args[i + 1]) {
      claudeDirs = args[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === "--url" && args[i + 1]) {
      mcpUrl = args[++i];
    } else if (arg === "--home" && args[i + 1]) {
      homeDir = path.resolve(args[++i]);
      checkPath = false;
    } else if (arg === "-h" || arg === "--help") {
      console.log(`
Tact Plugin Installer

Usage:
  node scripts/setup.mjs [install|uninstall|status] [options]
  node scripts/setup.mjs service [install|uninstall|status] [--dry-run]

Options:
  --dry-run                Preview changes without writing files
  --only <h1,h2,...>       Target specific harnesses (${ALL_HARNESS_IDS.join(",")})
  --claude-dirs <d1,d2>    Explicit Claude Code profile dirs (auto-detects ~/.claude and ~/.claude-*)
  --all                    Configure all supported harnesses even if not detected
  --url <mcp-url>          Custom MCP endpoint (default: ${DEFAULT_MCP_URL})
  --home <dir>             Override HOME directory (for testing)
`);
      process.exit(0);
    }
  }

  return { command, subcommand, dryRun, all, only, claudeDirs, mcpUrl, homeDir, checkPath };
}

const opts = parseArgs(process.argv);
if (opts.command === "service") {
  await runService(opts);
} else if (opts.command === "uninstall") {
  await runUninstall(opts);
} else if (opts.command === "status") {
  await runStatus(opts);
} else {
  await runInstall(opts);
}
