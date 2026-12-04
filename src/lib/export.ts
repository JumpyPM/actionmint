import { ActionItem, AppData, Meeting, RAG_LABEL, RAIDD_LABEL, RaiddEntry, Settings, StatusReport } from "./types";
import { formatDate } from "./dates";
import { normalizeData } from "./storage";

function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvCell = (v: string | null | undefined) => `"${(v ?? "").replace(/"/g, '""')}"`;

export function exportActionsCsv(actions: ActionItem[], meetings: Meeting[]) {
  const byId = new Map(meetings.map((m) => [m.id, m]));
  const header = ["Task", "Owner", "Due date", "Priority", "Status", "Meeting", "Meeting date", "Notes"];
  const rows = actions.map((a) => {
    const m = byId.get(a.meetingId);
    return [a.task, a.owner, a.dueDate, a.priority, a.status, m?.title, m?.date, a.notes].map(csvCell).join(",");
  });
  download("actions.csv", [header.join(","), ...rows].join("\n"), "text/csv");
}

export function exportRaiddCsv(entries: RaiddEntry[], meetings: Meeting[]) {
  const byId = new Map(meetings.map((m) => [m.id, m]));
  const header = ["Type", "Description", "Owner", "Due date", "Impact", "Status", "Response / rationale", "Raised in", "Raised on", "History"];
  const rows = entries.map((e) => {
    const m = e.meetingId ? byId.get(e.meetingId) : undefined;
    return [
      RAIDD_LABEL[e.type].one,
      e.title,
      e.owner,
      e.dueDate,
      e.type === "decision" ? "" : e.severity,
      e.status,
      e.response,
      m?.title,
      m?.date ?? e.createdAt.slice(0, 10),
      e.history.map((h) => `${h.date}: ${h.note}`).join(" | "),
    ]
      .map(csvCell)
      .join(",");
  });
  download("raidd-log.csv", [header.join(","), ...rows].join("\n"), "text/csv");
}

export function meetingMarkdown(m: Meeting, actions: ActionItem[]): string {
  const lines: string[] = [`# ${m.title}`, ""];
  if (m.date) lines.push(`**Date:** ${m.date}  `);
  if (m.attendees.length) lines.push(`**Attendees:** ${m.attendees.join(", ")}`);
  lines.push("", "## Summary", "", m.summary, "");
  if (m.decisions.length) {
    lines.push("## Decisions", "");
    m.decisions.forEach((d) => lines.push(`- ${d.text}${d.owner ? ` (${d.owner})` : ""}`));
    lines.push("");
  }
  if (actions.length) {
    lines.push("## Action items", "", "| Task | Owner | Due | Status |", "|---|---|---|---|");
    actions.forEach((a) => lines.push(`| ${a.task} | ${a.owner ?? "—"} | ${a.dueDate ?? "—"} | ${a.status} |`));
    lines.push("");
  }
  if (m.risks.length) {
    lines.push("## Risks, issues & dependencies", "");
    m.risks.forEach((r) =>
      lines.push(`- **${r.type} / ${r.severity}:** ${r.description}${r.mitigation ? ` — _Mitigation:_ ${r.mitigation}` : ""}`),
    );
    lines.push("");
  }
  if (m.openQuestions.length) {
    lines.push("## Open questions", "");
    m.openQuestions.forEach((q) => lines.push(`- ${q.question}${q.owner ? ` (${q.owner})` : ""}`));
    lines.push("");
  }
  if (m.nextMeeting) lines.push(`**Next meeting:** ${m.nextMeeting}`);
  return lines.join("\n");
}

export function exportMeetingMarkdown(m: Meeting, actions: ActionItem[]) {
  const slug = m.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50);
  download(`${m.date ?? "meeting"}-${slug}.md`, meetingMarkdown(m, actions), "text/markdown");
}

export function exportBackup(data: AppData) {
  download(`actionmint-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
}

export async function readBackup(file: File): Promise<AppData> {
  const parsed = JSON.parse(await file.text()) as Partial<AppData>;
  if (!Array.isArray(parsed.meetings) || !Array.isArray(parsed.actions)) throw new Error("Not an ActionMint backup file.");
  return normalizeData(parsed);
}

// ---------- Status reports ----------

const REPORT_SECTIONS: { key: "accomplishments" | "next_period" | "risks_issues" | "decisions" | "asks"; title: string }[] = [
  { key: "accomplishments", title: "Done this period" },
  { key: "next_period", title: "Coming up" },
  { key: "risks_issues", title: "Risks and issues" },
  { key: "decisions", title: "Decisions" },
  { key: "asks", title: "Help needed" },
];
export { REPORT_SECTIONS };

export function reportSubject(r: StatusReport, settings: Settings): string {
  const name = settings.programName || "Program";
  return `${name} status: ${RAG_LABEL[r.body.overall.rag]} (week ending ${formatDate(r.periodEnd)})`;
}

/** Plain-text version for email. Data gaps are left out: they are notes for the program manager. */
export function reportText(r: StatusReport, settings: Settings): string {
  const b = r.body;
  const lines = [
    `Overall: ${RAG_LABEL[b.overall.rag].toUpperCase()}. ${b.overall.rationale}`,
    "",
    b.headline,
    "",
    b.summary,
    "",
  ];
  if (b.dimensions.length) {
    lines.push("Status by area");
    b.dimensions.forEach((d) => lines.push(`- ${d.name}: ${RAG_LABEL[d.rag]}. ${d.rationale}`));
    lines.push("");
  }
  REPORT_SECTIONS.forEach(({ key, title }) => {
    if (!b[key].length) return;
    lines.push(title);
    b[key].forEach((x) => lines.push(`- ${x}`));
    lines.push("");
  });
  const sender = [settings.myName, settings.myRole].filter(Boolean).join(", ");
  if (sender) lines.push(sender);
  return lines.join("\n").trim();
}

export function exportReportMarkdown(r: StatusReport, settings: Settings) {
  const b = r.body;
  const lines = [
    `# ${reportSubject(r, settings)}`,
    "",
    `_${formatDate(r.periodStart)} to ${formatDate(r.periodEnd)} · for ${r.audience}_`,
    "",
    `**Overall: ${RAG_LABEL[b.overall.rag]}.** ${b.overall.rationale}`,
    "",
    `**${b.headline}**`,
    "",
    b.summary,
    "",
  ];
  if (b.dimensions.length) {
    lines.push("| Area | Status | Why |", "|---|---|---|");
    b.dimensions.forEach((d) => lines.push(`| ${d.name} | ${RAG_LABEL[d.rag]} | ${d.rationale} |`));
    lines.push("");
  }
  REPORT_SECTIONS.forEach(({ key, title }) => {
    if (!b[key].length) return;
    lines.push(`## ${title}`, "");
    b[key].forEach((x) => lines.push(`- ${x}`));
    lines.push("");
  });
  download(`status-report-${r.periodEnd}.md`, lines.join("\n"), "text/markdown");
}
