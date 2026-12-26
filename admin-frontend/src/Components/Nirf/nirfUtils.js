// Shared NIRF helpers. Missing values are null and shown as "—", never as 0.

// Weights from the NIRF 2024 Engineering framework. Check the official method for other years.
export const DEFAULT_WEIGHTS = { tlr: 0.3, rpc: 0.3, go: 0.2, oi: 0.1, pr: 0.1 };

export const PARAMS = [
  { key: "tlr", short: "TLR", label: "Teaching, Learning & Resources" },
  { key: "rpc", short: "RPC", label: "Research & Professional Practice" },
  { key: "go", short: "GO", label: "Graduation Outcomes" },
  { key: "oi", short: "OI", label: "Outreach & Inclusivity" },
  { key: "pr", short: "PR", label: "Perception" },
];

// Categorical slots in fixed order (validated reference palette). Color follows the institution.
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];
export const NEUTRAL = "#9ca3af";

export const fmt = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? "—" : Number(v).toFixed(d).replace(/\.0+$/, ""));
export const fmtInt = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("en-IN"));

export const rankLabel = (r) => (r?.rank ? `#${r.rank}` : r?.band ? r.band : "Not ranked");

// Sort key: exact rank, else the band's midpoint; unranked last.
export const rankValue = (r) => {
  if (r?.rank) return r.rank;
  const m = /^(\d+)\s*-\s*(\d+)$/.exec(r?.band || "");
  return m ? (Number(m[1]) + Number(m[2])) / 2 : 9999;
};

export const share = (num, den) => (num != null && den ? (num / den) * 100 : null);
export const placedShare = (r) => share(r?.outcomes?.placed, r?.outcomes?.graduatedOnTime) ?? r?.outcomes?.placedPct ?? null;
export const higherShare = (r) => share(r?.outcomes?.higherStudies, r?.outcomes?.graduatedOnTime);

export const shortName = (name = "") =>
  name
    .replace(/Indian Institute of Technology/i, "IIT")
    .replace(/National Institute of Technology/i, "NIT")
    .replace(/Indian Institute of Information Technology/i, "IIIT")
    .replace(/Institute of Technology/i, "Inst. of Tech.")
    .replace(/\s*\(.*?\)\s*/g, " ")
    .trim();

export const weightedScore = (vals, weights) => {
  let total = 0;
  for (const p of PARAMS) {
    if (vals[p.key] === null || vals[p.key] === undefined || vals[p.key] === "") return null;
    total += Number(vals[p.key]) * (weights[p.key] ?? 0);
  }
  return total;
};

export const median = (arr) => {
  const a = arr.filter((v) => v !== null && v !== undefined).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export const officialPdf = (r) =>
  r?.instituteId && /^IR-/.test(r.instituteId)
    ? `https://www.nirfindia.org/nirfpdfcdn/${r.year}/pdf/${r.category}/${r.instituteId}.pdf`
    : r?.sourceUrl || null;

// ---- CSV ----
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQ = false;
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

const HEADER_ALIASES = {
  "institute id": "instituteId", id: "instituteId", instituteid: "instituteId",
  "institute name": "name", institute: "name", name: "name",
  city: "city", state: "state", type: "type", rank: "rank", band: "band", "rank band": "band",
  score: "score", tlr: "tlr", "tlr (100)": "tlr", rpc: "rpc", "rpc (100)": "rpc", go: "go", "go (100)": "go",
  oi: "oi", "oi (100)": "oi", pr: "pr", perception: "pr", "perception (100)": "pr",
  year: "year", category: "category", "graduating year": "graduatingYear", graduatingyear: "graduatingYear",
  "graduated on time": "graduatedOnTime", graduatedontime: "graduatedOnTime", graduates: "graduatedOnTime",
  placed: "placed", "students placed": "placed", "placed %": "placedPct", placedpct: "placedPct",
  "median salary (lakh)": "medianSalaryLakh", mediansalarylakh: "medianSalaryLakh", "median salary": "medianSalaryLakh",
  "higher studies": "higherStudies", higherstudies: "higherStudies",
  "total students": "totalStudents", totalstudents: "totalStudents", faculty: "faculty",
  "phd faculty": "phdFaculty", phdfaculty: "phdFaculty", "phd students": "phdStudents", phdstudents: "phdStudents",
  "sponsored projects": "sponsoredProjects", sponsoredprojects: "sponsoredProjects",
  "research funding (cr)": "researchFundingCr", researchfundingcr: "researchFundingCr",
  "patents granted": "patentsGranted", patentsgranted: "patentsGranted",
  source: "source", sourceurl: "sourceUrl", "source url": "sourceUrl", notes: "notes",
};

export function csvToObjects(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) return { fields: [], data: [], unknown: [] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const fields = header.map((h) => HEADER_ALIASES[h] || null);
  const unknown = rows[0].filter((_, i) => !fields[i]);
  const data = rows.slice(1).map((r) => {
    const o = {};
    fields.forEach((f, i) => { if (f) o[f] = (r[i] ?? "").trim(); });
    return o;
  });
  return { fields: fields.filter(Boolean), data, unknown };
}

export const TEMPLATE_HEADER = [
  "Institute ID", "Name", "City", "State", "Type", "Rank", "Band", "Score", "TLR", "RPC", "GO", "OI", "Perception",
  "Graduating Year", "Graduated On Time", "Placed", "Median Salary (Lakh)", "Higher Studies",
  "Total Students", "Faculty", "PhD Faculty", "PhD Students", "Sponsored Projects", "Research Funding (Cr)", "Patents Granted", "Source URL", "Notes",
];

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function downloadCsv(filename, header, rows) {
  const text = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const recordToRow = (r) => [
  r.instituteId, r.name, r.city, r.state, r.type, r.rank, r.band, r.score, r.tlr, r.rpc, r.go, r.oi, r.pr,
  r.outcomes?.graduatingYear, r.outcomes?.graduatedOnTime, r.outcomes?.placed, r.outcomes?.medianSalaryLakh, r.outcomes?.higherStudies,
  r.outcomes?.totalStudents, r.outcomes?.faculty, r.outcomes?.phdFaculty, r.outcomes?.phdStudents, r.outcomes?.sponsoredProjects,
  r.outcomes?.researchFundingCr, r.outcomes?.patentsGranted, r.sourceUrl, r.notes,
];
