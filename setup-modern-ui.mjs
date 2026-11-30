import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BUNDLE_DIR = path.join(ROOT, 'modern-saas-ui');
const BACKUP_DIR = path.join(BUNDLE_DIR, '_backup_old_ui');

const files = {
  'src/index.css': `@tailwind base;
@tailwind components;
@tailwind utilities;
`,

  'src/styles/design-system.css': `:root {
  color-scheme: light;
  --font-ui: var(--font-sans);
  --color-chart-1: var(--status-critical);
  --color-chart-2: var(--status-high);
  --color-chart-3: var(--status-medium);
  --color-chart-4: var(--status-low);
  --color-chart-bar: var(--accent-indigo);
  --font-sans: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

  /* Modern Minimal SaaS Palette (Zinc + Obsidian + Indigo) */
  --bg-canvas: #fafafa;
  --bg-surface: #ffffff;
  --bg-subtle: #f4f4f5;
  --border-hairline: #e4e4e7;
  --border-strong: #d4d4d8;

  --ink-primary: #09090b;
  --ink-secondary: #52525b;
  --ink-muted: #71717a;

  --accent-obsidian: #18181b;
  --accent-obsidian-hover: #27272a;
  --accent-indigo: #4f46e5;
  --accent-indigo-soft: #eef2ff;

  --status-critical: #dc2626;
  --status-critical-bg: #fef2f2;
  --status-critical-border: #fecaca;
  --status-high: #d97706;
  --status-high-bg: #fffbeb;
  --status-medium: #2563eb;
  --status-medium-bg: #eff6ff;
  --status-low: #52525b;
  --status-low-bg: #f4f4f5;
  --status-success: #16a34a;
  --status-success-bg: #f0fdf4;

  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --shadow-xs: 0 1px 2px rgb(9 9 11 / 4%);
  --shadow-sm: 0 1px 3px rgb(9 9 11 / 6%), 0 1px 2px rgb(9 9 11 / 4%);
  --shadow-dialog: 0 24px 48px -12px rgb(9 9 11 / 18%);
}

*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: var(--font-sans);
  background: var(--bg-canvas);
  color: var(--ink-primary);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

button, input, select, textarea { font: inherit; color: inherit; }
button { border: 0; background: none; cursor: pointer; }
button:disabled { opacity: 0.5; cursor: not-allowed; }
a { color: inherit; text-decoration: none; }
h1, h2, h3, p { margin: 0; }
svg { flex-shrink: 0; }
hr { border: 0; border-top: 1px solid var(--border-hairline); margin: 20px 0; }

:is(button, a, input, select, textarea):focus-visible {
  outline: 2px solid var(--accent-indigo);
  outline-offset: 2px;
}

.skip-link {
  position: fixed; top: -60px; left: 16px; z-index: 100;
  padding: 8px 14px; background: var(--accent-obsidian); color: #fff;
  border-radius: var(--radius-sm); font-size: 13px; font-weight: 500;
}
.skip-link:focus { top: 12px; }

h1 { font-size: 22px; font-weight: 600; letter-spacing: -0.025em; color: var(--ink-primary); }
h2 { font-size: 17px; font-weight: 600; letter-spacing: -0.02em; color: var(--ink-primary); }
h3 { font-size: 14px; font-weight: 600; color: var(--ink-primary); }
p { color: var(--ink-secondary); }
small, .muted { font-size: 12px; color: var(--ink-muted); }

/* Form Controls */
input:not([type="checkbox"]), select, textarea {
  width: 100%; min-width: 0; min-height: 38px; padding: 8px 12px;
  background: var(--bg-surface); border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md); font-size: 13.5px; color: var(--ink-primary);
  box-shadow: var(--shadow-xs);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
input:not([type="checkbox"]):hover, select:hover, textarea:hover { border-color: var(--border-strong); }
input:not([type="checkbox"]):focus, select:focus, textarea:focus {
  border-color: var(--accent-indigo);
  box-shadow: 0 0 0 3px rgb(79 70 229 / 12%);
  outline: none;
}
textarea { resize: vertical; line-height: 1.55; }
label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; color: var(--ink-primary); }
.check-label { flex-direction: row; align-items: center; gap: 8px; font-weight: 500; cursor: pointer; }
.check-label input { width: 16px; height: 16px; accent-color: var(--accent-indigo); }
.field-hint { font-size: 12px; color: var(--ink-muted); font-weight: 400; }
.field-error { font-size: 12.5px; color: var(--status-critical); font-weight: 500; }

/* Buttons */
.button {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 38px; padding: 0 14px; border-radius: var(--radius-md);
  font-size: 13px; font-weight: 500; white-space: nowrap; border: 1px solid transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
}
.button:active:not(:disabled) { transform: scale(0.99); }
.button.primary, .button.dark { background: var(--accent-obsidian); color: #fff; box-shadow: var(--shadow-xs); }
.button.primary:hover:not(:disabled), .button.dark:hover:not(:disabled) { background: var(--accent-obsidian-hover); }
.button.secondary { background: var(--bg-surface); border-color: var(--border-hairline); color: var(--ink-primary); box-shadow: var(--shadow-xs); }
.button.secondary:hover:not(:disabled) { background: var(--bg-subtle); border-color: var(--border-strong); }
.button.danger-button { background: var(--status-critical); color: #fff; }
.button.danger-button:hover:not(:disabled) { background: #b91c1c; }
.button.full { width: 100%; }

.icon-button {
  display: inline-flex; align-items: center; justify-content: center;
  width: 34px; height: 34px; border-radius: var(--radius-sm); color: var(--ink-secondary);
  transition: background-color 0.15s ease, color 0.15s ease;
}
.icon-button:hover { background: var(--bg-subtle); color: var(--ink-primary); }
.text-button { font-size: 12px; font-weight: 500; color: var(--accent-indigo); }
.text-button:hover { text-decoration: underline; }

/* Alerts & States */
.alert, .notice {
  margin: 12px 24px 0; padding: 10px 14px; border-radius: var(--radius-md); font-size: 13px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.alert { background: var(--status-critical-bg); border: 1px solid var(--status-critical-border); color: var(--status-critical); }
.notice { background: var(--status-success-bg); border: 1px solid #bbf7d0; color: var(--status-success); }
.loading { padding: 48px 24px; text-align: center; color: var(--ink-muted); font-size: 13px; }
.empty { padding: 36px 20px; text-align: center; font-size: 13px; color: var(--ink-muted); }

/* ================= LOGIN (Modern Minimal SaaS) ================= */
.login-page {
  min-height: 100vh; display: grid; grid-template-columns: 1.1fr 0.9fr; background: var(--bg-surface);
}
.login-story {
  padding: 40px 8%;
  background: radial-gradient(#e4e4e7 1px, transparent 1px) 0 0 / 24px 24px var(--bg-canvas);
  border-right: 1px solid var(--border-hairline);
  display: flex; flex-direction: column; justify-content: space-between; gap: 32px;
}
.brand { display: inline-flex; align-items: center; gap: 10px; font-size: 13px; font-weight: 600; color: var(--ink-primary); }
.brand-mark {
  width: 28px; height: 28px; border-radius: 7px;
  background: var(--accent-obsidian); color: #fff; display: inline-grid; place-items: center;
}
.login-story h1 { font-size: clamp(28px, 3vw, 40px); line-height: 1.15; letter-spacing: -0.035em; margin-bottom: 14px; }
.login-story p { font-size: 15px; max-width: 480px; color: var(--ink-secondary); }

.saas-preview-card {
  margin-top: 28px; background: var(--bg-surface); border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg); padding: 20px; box-shadow: var(--shadow-sm);
  max-width: 480px; display: flex; flex-direction: column; gap: 14px;
}
.saas-preview-head {
  display: flex; justify-content: space-between; align-items: center;
  padding-bottom: 12px; border-bottom: 1px solid var(--border-hairline); font-size: 12px; color: var(--ink-muted);
}
.saas-live-dot { display: inline-flex; align-items: center; gap: 6px; color: var(--status-success); font-weight: 500; }
.saas-live-dot::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--status-success); }
.saas-preview-ticket {
  display: flex; flex-direction: column; gap: 8px; padding: 14px; border-radius: var(--radius-md);
  background: var(--bg-canvas); border: 1px solid var(--border-hairline); border-left: 3px solid var(--status-critical);
}
.saas-preview-ticket strong { font-size: 13.5px; color: var(--ink-primary); }
.saas-preview-meta { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-size: 11.5px; color: var(--ink-muted); }
.trust { display: flex; gap: 20px; margin-top: 20px; font-size: 12px; color: var(--ink-secondary); flex-wrap: wrap; }
.trust span { display: inline-flex; align-items: center; gap: 6px; }

.login-form { padding: 40px 10%; display: flex; flex-direction: column; justify-content: space-between; gap: 32px; }
.help { text-align: right; font-size: 12px; color: var(--ink-muted); }
.login-content { width: 100%; max-width: 380px; margin: auto; }
.login-content h2 { font-size: 24px; letter-spacing: -0.03em; margin-bottom: 8px; }
.login-content p { font-size: 14px; color: var(--ink-secondary); }
.button.google {
  width: 100%; height: 44px; margin-top: 28px; padding: 0 16px; justify-content: space-between;
  background: var(--bg-surface); border: 1px solid var(--border-strong); color: var(--ink-primary); font-weight: 500; box-shadow: var(--shadow-xs);
}
.button.google:hover { background: var(--bg-subtle); }
.google-letter { font-weight: 700; color: #2563eb; font-size: 16px; }
.login-note { display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 12px !important; color: var(--ink-muted); }
.divider {
  display: flex; align-items: center; gap: 12px; margin: 28px 0 16px;
  font-size: 11px; color: var(--ink-muted); text-transform: uppercase; letter-spacing: 0.04em;
}
.divider::before, .divider::after { content: ''; flex: 1; height: 1px; background: var(--border-hairline); }
.login-form > small { display: flex; justify-content: center; align-items: center; gap: 6px; }

/* ================= WORKSPACE SHELL ================= */
.workspace { display: flex; min-height: 100vh; }
.sidebar {
  width: 236px; flex-shrink: 0; background: var(--bg-surface); border-right: 1px solid var(--border-hairline);
  display: flex; flex-direction: column; position: fixed; inset: 0 auto 0 0; z-index: 25; padding: 16px 12px;
}
.wordmark { display: flex; align-items: center; gap: 10px; padding: 6px 10px 18px; font-size: 14px; font-weight: 600; letter-spacing: -0.02em; }
.wordmark small { display: block; font-size: 10.5px; font-weight: 400; color: var(--ink-muted); letter-spacing: 0; }
.sidebar-section-label {
  padding: 12px 10px 6px; font-size: 11px; font-weight: 600; color: var(--ink-muted);
  text-transform: uppercase; letter-spacing: 0.05em;
}
.sidebar nav { display: flex; flex-direction: column; gap: 2px; }
.sidebar nav a {
  display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-sm);
  font-size: 13.5px; font-weight: 500; color: var(--ink-secondary);
  transition: background-color 0.12s ease, color 0.12s ease;
}
.sidebar nav a:hover { background: var(--bg-subtle); color: var(--ink-primary); }
.sidebar nav a.active { background: var(--bg-subtle); color: var(--ink-primary); font-weight: 600; }
.sidebar nav a.active svg { color: var(--accent-indigo); }

.sidebar-user {
  margin-top: auto; padding: 12px 8px 4px; border-top: 1px solid var(--border-hairline);
  display: flex; align-items: center; gap: 10px;
}
.sidebar-user-meta { min-width: 0; flex: 1; }
.sidebar-user-meta strong { display: block; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sidebar-user-meta small { display: block; font-size: 11px; color: var(--ink-muted); }

.avatar {
  width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0;
  background: var(--bg-subtle); border: 1px solid var(--border-hairline);
  color: var(--ink-secondary); font-size: 11px; font-weight: 600; display: inline-grid; place-items: center;
}
.avatar.tiny { width: 22px; height: 22px; font-size: 10px; }

.main { margin-left: 236px; width: calc(100% - 236px); min-width: 0; display: flex; flex-direction: column; }

.topbar {
  height: 52px; flex-shrink: 0; background: rgba(255, 255, 255, 0.85); backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border-hairline); padding: 0 24px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; position: sticky; top: 0; z-index: 20;
}
.topbar-left { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--ink-muted); }
.topbar-left strong { color: var(--ink-primary); font-weight: 500; }
.mobile-menu-btn { display: none; }
.mobile-scrim { display: none; }

.preview-bar {
  background: var(--accent-indigo-soft); border-bottom: 1px solid #c7d2fe; padding: 8px 24px;
  font-size: 12px; color: #3730a3; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
}
.preview-bar a { font-weight: 600; }

.page-header {
  padding: 22px 24px 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap;
}
.page-header small {
  display: block; font-size: 11px; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.06em; color: var(--ink-muted); margin-bottom: 4px;
}
.page-header p { font-size: 13px; margin-top: 4px; }

/* ================= TOOLBAR & KANBAN ================= */
.toolbar { padding: 0 24px 18px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.toolbar select { width: 195px; }
.search {
  display: flex; align-items: center; gap: 8px; flex: 1; min-width: 220px;
  background: var(--bg-surface); border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md); padding: 0 12px; box-shadow: var(--shadow-xs); color: var(--ink-muted);
}
.search:focus-within { border-color: var(--accent-indigo); box-shadow: 0 0 0 3px rgb(79 70 229 / 12%); }
.search input { border: 0; box-shadow: none; padding: 8px 0; min-height: 36px; background: transparent; }
.search input:focus { box-shadow: none; }

.kanban { padding: 0 24px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.board-state { grid-column: 1 / -1; min-height: 200px; display: grid; place-items: center; }
.kanban-column {
  background: var(--bg-subtle); border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg); padding: 10px; min-height: 62vh; display: flex; flex-direction: column; gap: 8px;
}
.kanban-column > header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 6px 6px 8px; font-size: 12.5px; font-weight: 600; color: var(--ink-primary);
}
.column-title { display: inline-flex; align-items: center; gap: 8px; }
.column-dot { width: 8px; height: 8px; border-radius: 50%; }
.kanban-column:nth-child(1) .column-dot { background: var(--accent-indigo); }
.kanban-column:nth-child(2) .column-dot { background: var(--status-high); }
.kanban-column:nth-child(3) .column-dot { background: var(--status-success); }
.kanban-column > header small { font-weight: 400; color: var(--ink-muted); margin-left: 4px; }
.count {
  font-size: 11.5px; font-weight: 600; color: var(--ink-secondary);
  background: var(--bg-surface); border: 1px solid var(--border-hairline);
  border-radius: 999px; padding: 1px 8px; font-variant-numeric: tabular-nums;
}

.ticket-card {
  width: 100%; text-align: left; background: var(--bg-surface);
  border: 1px solid var(--border-hairline); border-radius: var(--radius-md);
  padding: 14px; box-shadow: var(--shadow-xs);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.ticket-card:hover { border-color: var(--border-strong); box-shadow: var(--shadow-sm); }
.ticket-card.critical { border-left: 3px solid var(--status-critical); }
.card-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
.card-top small { font-family: var(--font-mono); font-size: 11px; color: var(--ink-muted); overflow-wrap: anywhere; }
.ticket-card h3 { font-size: 13.5px; font-weight: 600; line-height: 1.4; margin-bottom: 4px; overflow-wrap: anywhere; }
.ticket-card p { font-size: 12px; color: var(--ink-muted); }
.ticket-card footer {
  margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--bg-subtle);
  display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;
}
.person { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ink-secondary); }

.badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px;
  border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; width: fit-content;
}
.badge.P1 { background: var(--status-critical-bg); color: var(--status-critical); border: 1px solid var(--status-critical-border); }
.badge.P2 { background: var(--status-high-bg); color: var(--status-high); border: 1px solid #fde68a; }
.badge.P3 { background: var(--status-medium-bg); color: var(--status-medium); border: 1px solid #bfdbfe; }
.badge.P4 { background: var(--status-low-bg); color: var(--status-low); border: 1px solid var(--border-hairline); }

.sla { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--ink-secondary); font-variant-numeric: tabular-nums; }
.sla.urgent, .urgent { color: var(--status-critical) !important; font-weight: 600; }
.sla.approaching { color: var(--status-high) !important; font-weight: 600; }
.sla.good, .good { color: var(--status-success) !important; font-weight: 500; }

.board-footer {
  padding: 16px 24px 28px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
  font-size: 12px; color: var(--ink-muted);
}
.red-dot { display: inline-block; width: 8px; height: 8px; border-radius: 2px; background: var(--status-critical); margin-right: 6px; }

/* ================= CREATE TICKET ================= */
.create-page { max-width: 720px; width: 100%; margin: 0 auto; padding: 28px 20px 56px; }
.create-page > header { margin-bottom: 20px; }
.create-page > header p { font-size: 13.5px; margin-top: 6px; }
.ticket-form {
  background: var(--bg-surface); border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg); padding: 24px; box-shadow: var(--shadow-xs);
  display: flex; flex-direction: column; gap: 18px;
}
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.ticket-form textarea { min-height: 160px; }
.file-input { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
.upload-dropzone {
  border: 1px dashed var(--border-strong); border-radius: var(--radius-md);
  padding: 14px 16px; background: var(--bg-canvas);
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.upload-dropzone.is-dragging { border-color: var(--accent-indigo); background: var(--accent-indigo-soft); }
.file-trigger { flex-direction: row; cursor: pointer; }
.file-preview {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 12px; border: 1px solid var(--border-hairline); border-radius: var(--radius-md);
}
.file-preview img { width: 72px; height: 54px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-hairline); }
.file-preview div { flex: 1; min-width: 0; }
.file-preview strong { display: block; font-size: 13px; overflow-wrap: anywhere; }
.ticket-form footer, .rule-form footer {
  display: flex; justify-content: flex-end; gap: 10px; padding-top: 16px; border-top: 1px solid var(--border-hairline);
}

/* ================= DIALOG & TICKET DETAIL ================= */
.dialog {
  border: 1px solid var(--border-hairline); border-radius: var(--radius-lg); padding: 0;
  width: 440px; max-width: calc(100vw - 24px); max-height: min(90vh, 880px);
  overflow-y: auto; overscroll-behavior: contain; background: var(--bg-surface); color: var(--ink-primary);
  box-shadow: var(--shadow-dialog);
}
.dialog.wide { width: 1040px; }
.dialog::backdrop { background: rgb(9 9 11 / 45%); backdrop-filter: blur(4px); }
body:has(.dialog[open]) { overflow: hidden; }
.dialog > header {
  position: sticky; top: 0; z-index: 2; background: var(--bg-surface); border-bottom: 1px solid var(--border-hairline);
  padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; gap: 16px;
}

.ticket-detail { display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(260px, 1fr); }
.ticket-detail > section { padding: 22px 24px; }
.ticket-detail > aside {
  border-left: 1px solid var(--border-hairline); background: var(--bg-canvas);
  padding: 20px; display: flex; flex-direction: column; gap: 16px;
}
.description { white-space: pre-wrap; margin-top: 8px; color: var(--ink-primary); }
.attachments { margin-top: 20px; }
.attachment-link {
  display: flex; align-items: center; gap: 8px; padding: 8px 10px; margin-top: 6px;
  border: 1px solid var(--border-hairline); border-radius: var(--radius-sm);
  font-size: 12.5px; color: var(--accent-indigo); background: var(--bg-canvas);
}
.attachment-link small { margin-left: auto; }
.attachment-form { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
.comments { display: flex; flex-direction: column; gap: 10px; margin: 12px 0 16px; max-height: 260px; overflow: auto; }
.comments article { display: flex; gap: 10px; }
.comments article > div {
  flex: 1; padding: 10px 12px; background: var(--bg-subtle);
  border-radius: var(--radius-md); border: 1px solid var(--border-hairline);
}
.comments strong { font-size: 12px; display: block; margin-bottom: 2px; }
.comments p { font-size: 13px; color: var(--ink-primary); white-space: pre-wrap; }
.form-actions { display: flex; justify-content: flex-end; margin-top: 10px; }
.ticket-detail textarea { min-height: 88px; }
.history { margin-top: 10px; max-height: 200px; overflow: auto; }
.history > p {
  display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;
  padding: 8px 0; border-bottom: 1px solid var(--border-hairline); font-size: 12px;
}
.history small { margin-left: auto; }

.sla-box {
  padding: 14px; border-radius: var(--radius-md); border: 1px solid #bfdbfe; background: #eff6ff;
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
}
.sla-box strong { font-size: 11px; letter-spacing: 0.04em; }
.sla-box .sla { width: 100%; font-size: 15px; font-weight: 600; }
.sla-box.danger { border-color: var(--status-critical-border); background: var(--status-critical-bg); color: var(--status-critical); }
.detail-field { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.detail-field > strong { font-size: 12px; color: var(--ink-muted); font-weight: 500; }
.assignee { display: flex; align-items: center; gap: 8px; }
.evidence { padding: 12px; border-radius: var(--radius-md); background: var(--bg-surface); border: 1px solid var(--border-hairline); }
.evidence small { display: block; margin-top: 4px; font-family: var(--font-mono); }
.evidence p { font-size: 12.5px; margin-top: 6px; }

/* ================= DASHBOARD ================= */
.panel {
  background: var(--bg-surface); border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg); padding: 20px; box-shadow: var(--shadow-xs);
}
.date-filter { display: flex; gap: 10px; }
.date-filter label { font-size: 11.5px; color: var(--ink-muted); }
.kpis { padding: 0 24px 16px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.kpis span { font-size: 12.5px; font-weight: 500; color: var(--ink-secondary); }
.kpis strong { display: block; font-size: 28px; font-weight: 600; letter-spacing: -0.03em; margin: 8px 0 4px; font-variant-numeric: tabular-nums; }
.charts { padding: 0 24px 16px; display: grid; grid-template-columns: 1.55fr 1fr; gap: 14px; }
.chart { height: 270px; margin: 16px 0 8px; font-size: 11px; }
.pie-chart { height: 210px; margin: 8px 0; }
.legend { display: flex; flex-direction: column; gap: 10px; font-size: 12.5px; color: var(--ink-secondary); }
.legend > div { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.legend > div > span:first-child { flex: 1; display: flex; align-items: center; gap: 8px; }
.legend i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; }
.legend strong { min-width: 36px; text-align: right; color: var(--ink-primary); font-variant-numeric: tabular-nums; }
.category-report { margin: 0 24px 32px; }
.category-report h3 { margin-bottom: 14px; }
.cat-bar-row { display: grid; grid-template-columns: 180px 1fr 70px 48px; align-items: center; gap: 12px; font-size: 13px; }
.cat-bar-track { height: 7px; border-radius: 999px; background: var(--bg-subtle); overflow: hidden; }
.cat-bar-fill { height: 100%; border-radius: 999px; background: var(--accent-indigo); }

/* ================= RULES, SLA & USERS TABLES ================= */
.table-panel {
  margin: 0 24px; background: var(--bg-surface); border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg); box-shadow: var(--shadow-xs); overflow: auto;
}
table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; }
th {
  padding: 11px 18px; font-size: 11.5px; font-weight: 600; color: var(--ink-muted);
  background: var(--bg-canvas); border-bottom: 1px solid var(--border-hairline);
}
td { padding: 14px 18px; border-bottom: 1px solid var(--bg-subtle); color: var(--ink-primary); }
tbody tr:last-child td { border-bottom: 0; }
tbody tr:hover { background: var(--bg-canvas); }
.table-panel footer { padding: 12px 18px; border-top: 1px solid var(--border-hairline); font-size: 12px; color: var(--ink-muted); }
.keyword-code {
  font-family: var(--font-mono); font-size: 12.5px; padding: 3px 8px;
  border-radius: 4px; background: var(--bg-subtle); border: 1px solid var(--border-hairline);
}

.toggle {
  display: inline-flex; width: 34px; height: 20px; border-radius: 999px;
  background: #d4d4d8; padding: 2px; margin-right: 8px; vertical-align: middle;
  transition: background-color 0.15s ease;
}
.toggle span { width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: var(--shadow-xs); transition: transform 0.15s ease; }
.toggle.active { background: var(--accent-indigo); }
.toggle.active span { transform: translateX(14px); }
.rule-form { padding: 20px; display: flex; flex-direction: column; gap: 16px; }
.rule-form .alert { margin: 0; }

.sla-policies { margin: 28px 24px 36px; }
.sla-policies > div > p { font-size: 13px; margin: 4px 0 14px; }
.policy-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.policy-grid article { display: flex; flex-direction: column; gap: 8px; }
.policy-grid .button { margin-top: 8px; }

.users-panel { margin: 0 24px 20px; }
.users-add { display: flex; align-items: flex-end; gap: 12px; margin-top: 14px; }
.users-add label:first-child { flex: 2; }
.users-add label:nth-child(2) { flex: 1; }

/* Notifications */
.notification-menu { position: relative; }
.notification-bell { position: relative; }
.notification-count {
  position: absolute; right: 2px; top: 2px; background: var(--status-critical); color: #fff;
  border-radius: 999px; min-width: 16px; height: 16px; padding: 0 4px;
  font-size: 10px; font-weight: 600; display: grid; place-items: center;
}
.notification-panel {
  position: absolute; right: 0; top: 42px; z-index: 35;
  width: min(360px, calc(100vw - 24px)); padding: 14px; box-shadow: var(--shadow-dialog);
}
.notification-panel header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.notification-list { max-height: 340px; overflow: auto; margin-top: 8px; }
.notification-item {
  width: 100%; display: flex; flex-direction: column; gap: 4px; text-align: left;
  padding: 10px; border-radius: var(--radius-sm); border-top: 1px solid var(--bg-subtle);
}
.notification-item:hover { background: var(--bg-canvas); }
.notification-item.unread { background: var(--accent-indigo-soft); }
.notification-item strong { font-size: 12.5px; }
.notification-item span { font-size: 12px; color: var(--ink-secondary); }

/* ================= RESPONSIVE ================= */
@media (max-width: 960px) {
  .sidebar { width: 200px; }
  .main { margin-left: 200px; width: calc(100% - 200px); }
  .kpis { grid-template-columns: repeat(2, 1fr); }
  .charts { grid-template-columns: 1fr; }
  .policy-grid { grid-template-columns: repeat(2, 1fr); }
  .kanban { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 12px; }
  .kanban-column { flex: 0 0 min(320px, 78vw); scroll-snap-align: start; min-height: 460px; }
  .ticket-detail { grid-template-columns: 1fr; }
  .ticket-detail > aside { border-left: 0; border-top: 1px solid var(--border-hairline); }
}

@media (max-width: 650px) {
  .login-page { grid-template-columns: 1fr; }
  .login-story { display: none; }
  .login-form { padding: 32px 20px; min-height: 100vh; }

  .sidebar { transform: translateX(-100%); visibility: hidden; width: 240px; transition: transform 0.2s ease; }
  .sidebar.open { transform: translateX(0); visibility: visible; z-index: 40; box-shadow: var(--shadow-dialog); }
  .mobile-menu-btn { display: inline-flex; }
  .mobile-scrim { display: block; position: fixed; inset: 0; z-index: 35; background: rgb(9 9 11 / 35%); }
  .main { margin-left: 0; width: 100%; }

  .topbar, .page-header, .toolbar, .kanban, .board-footer, .kpis, .charts { padding-left: 16px; padding-right: 16px; }
  .table-panel, .sla-policies, .users-panel, .category-report { margin-left: 16px; margin-right: 16px; }
  .toolbar select { width: 100%; }
  .kanban { display: grid; grid-template-columns: minmax(0, 1fr); overflow: visible; }
  .kanban-column { min-height: 0; }
  .form-grid, .policy-grid { grid-template-columns: 1fr; }
  .users-add { flex-direction: column; align-items: stretch; }
  .cat-bar-row { grid-template-columns: 1fr auto auto; }
  .cat-bar-track { display: none; }

  .rules-table { overflow: visible; }
  .rules-table table, .rules-table tbody, .rules-table tr, .rules-table td { display: block; width: 100%; }
  .rules-table thead { display: none; }
  .rules-table tr { padding: 12px 14px; border-bottom: 1px solid var(--border-hairline); }
  .rules-table td { display: flex; justify-content: space-between; align-items: center; border: 0; padding: 5px 0; }
  .rules-table td::before { content: attr(data-label); color: var(--ink-muted); font-weight: 500; font-size: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`,

  'src/components/SupportVisual.jsx': `import { Clock3, Sparkles } from 'lucide-react';

export default function SupportVisual() {
  return (
    <div className="saas-preview-card scene-static" role="img" aria-label="Minh họa cơ chế tự động phân loại ưu tiên và SLA">
      <div className="saas-preview-head">
        <span><Sparkles size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />Rule-Based Auto-Triage</span>
        <span className="saas-live-dot">Minh họa SLA</span>
      </div>
      <div className="saas-preview-ticket">
        <div className="saas-preview-meta">
          <span style={{ fontFamily: 'var(--font-mono)' }}>#INC-1024</span>
          <span className="badge P1">P1 · Khẩn cấp</span>
          <span className="sla urgent" style={{ marginLeft: 'auto' }}><Clock3 size={12} /> Còn 14 phút</span>
        </div>
        <strong>Server sập, không vào được hệ thống LMS</strong>
        <div className="saas-preview-meta">
          <span>Khớp quy tắc: <code className="keyword-code">server sập</code></span>
          <span>·</span>
          <span>Ảnh hưởng: Toàn tổ chức</span>
        </div>
      </div>
    </div>
  );
}
`,

  'src/App.jsx': `import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Ticket, BarChart3, SlidersHorizontal, Users,
  Headphones, ShieldCheck, GraduationCap, Search, Plus, X,
  Clock3, LogOut, ArrowRight, Menu, CheckCircle2
} from 'lucide-react';
import { apiClient } from './api/client';
import TicketDetail from './features/TicketDetail';
import CreateTicket from './features/CreateTicket';
import NotificationMenu from './features/NotificationMenu';
import SupportVisual from './components/SupportVisual';
import { priorities, statuses, sampleTickets, sampleCategories } from './features/previewData';

const RealDashboard = lazy(() => import('./features/RealDashboard'));
const PreviewDashboard = lazy(() => import('./features/PreviewDashboard'));
const RulesPage = lazy(() => import('./features/RulesPage'));
const UsersPage = lazy(() => import('./features/UsersPage'));

const routeLabels = {
  '/': 'Bảng điều khiển',
  '/kanban': 'Bảng điều khiển',
  '/tickets': 'Bảng điều khiển',
  '/tickets/new': 'Tạo yêu cầu mới',
  '/dashboard': 'Báo cáo hiệu suất',
  '/rules': 'Quy tắc & SLA',
  '/users': 'Quản trị người dùng',
};

function Dialog({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const element = ref.current;
    const opener = document.activeElement;
    element.showModal();
    return () => {
      if (element.open) element.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'dialog wide' : 'dialog'}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={event => { if (event.target === ref.current) onClose(); }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" aria-label="Đóng" onClick={onClose}><X size={18} /></button>
      </header>
      {children}
    </dialog>
  );
}

function Badge({ priority }) {
  return <span className={'badge ' + priority}>{priority} · {priorities[priority]}</span>;
}

function Sla({ ticket }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  if (ticket.status === 'RESOLVED') return <span className="sla good"><CheckCircle2 size={13} />Đã giải quyết</span>;
  if (!ticket.resolution_deadline_at) return <span className="sla"><Clock3 size={13} />Chưa có hạn SLA</span>;
  const minutes = Math.ceil((new Date(ticket.resolution_deadline_at) - now) / 60000);
  const state = minutes < 0 ? 'urgent' : minutes <= 15 ? 'approaching' : '';
  return <span className={'sla ' + state}><Clock3 size={13} />{minutes < 0 ? 'Quá hạn ' + (-minutes) + ' phút' : 'Còn ' + minutes + ' phút'}</span>;
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const preview = import.meta.env.MODE === 'development' && new URLSearchParams(location.search).get('preview') === '1';

  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [ticketsLoadError, setTicketsLoadError] = useState('');
  const [ticketReload, setTicketReload] = useState(0);
  const [categories, setCategories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('sla');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);

  const path = location.pathname;
  const url = value => value + (preview ? '?preview=1' : '');
  const admin = preview || user?.role === 'ADMIN';

  useEffect(() => {
    apiClient('/auth/me').then(data => setUser(data.user)).catch(() => setUser(null)).finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    setSearch('');
    setPriorityFilter('all');
    setError('');
    setMenu(false);
  }, [path]);

  useEffect(() => {
    if (preview) {
      setTickets(sampleTickets);
      setCategories(sampleCategories);
      setLoadingTickets(false);
      setTicketsLoadError('');
      return;
    }
    setTickets([]);
    setCategories([]);
    setTicketsLoadError('');
    if (!user) { setLoadingTickets(false); return; }
    let active = true;
    setLoadingTickets(true);
    Promise.all([
      apiClient('/tickets'),
      apiClient('/categories'),
      user.role === 'END_USER' ? Promise.resolve([]) : apiClient('/agents'),
    ])
      .then(([data, list, staff]) => {
        if (active) { setTickets(data.items); setCategories(list); setAgents(staff); }
      })
      .catch(failure => { if (active) setTicketsLoadError(failure.message); })
      .finally(() => { if (active) setLoadingTickets(false); });
    return () => { active = false; };
  }, [preview, user, ticketReload]);

  async function mutate(endpoint, method, body) {
    const { csrfToken } = await apiClient('/auth/csrf');
    return apiClient(endpoint, { method, headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify(body) });
  }

  async function mutateFile(endpoint, file) {
    const { csrfToken } = await apiClient('/auth/csrf');
    const body = new FormData();
    body.append('file', file);
    return apiClient(endpoint, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body });
  }

  async function action(work) {
    setBusy(true);
    setError('');
    try { await work(); return true; }
    catch (failure) { setError(failure.message); return false; }
    finally { setBusy(false); }
  }

  async function openTicket(ticket) {
    await action(async () => setSelected(preview ? ticket : await apiClient('/tickets/' + ticket.id)));
  }

  async function changeStatus(ticket, status) {
    const next = { OPEN: 'IN_PROGRESS', IN_PROGRESS: 'RESOLVED' };
    if (next[ticket.status] !== status) {
      setError('Chỉ chuyển Mới tạo → Đang xử lý → Đã giải quyết.');
      return;
    }
    await action(async () => {
      const updated = preview
        ? { ...ticket, status, version: ticket.version + 1 }
        : await mutate('/tickets/' + ticket.id + '/status', 'PATCH', { status, version: ticket.version });
      setTickets(current => current.map(item => (item.id === ticket.id ? updated : item)));
      setSelected(current => (current?.id === ticket.id ? { ...current, ...updated } : current));
    });
  }

  if (checking) return <div className="loading" role="status">Đang tải Smart IT Helpdesk…</div>;

  if ((!user && !preview) || path === '/login') {
    return (
      <main className="login-page">
        <section className="login-story">
          <div className="brand">
            <span className="brand-mark"><GraduationCap size={16} /></span>
            BTEC FPT · Smart IT Helpdesk
          </div>
          <div>
            <h1>Quản lý sự cố tập trung.<br />Phản hồi đúng cam kết SLA.</h1>
            <p>Phân loại mức độ ưu tiên tự động theo quy tắc, giám sát thời gian phản hồi và điều phối xử lý sự cố trên một không gian tối giản.</p>
            <SupportVisual />
            <div className="trust">
              <span><ShieldCheck size={15} />Xác thực Google OIDC</span>
              <span><Headphones size={15} />Giám sát SLA liên tục</span>
            </div>
          </div>
          <small>© 2026 Smart IT Helpdesk · Reliability Engineering MVP</small>
        </section>

        <section className="login-form">
          <span className="help">Cổng hỗ trợ sinh viên và cán bộ</span>
          <div className="login-content">
            <div className="brand" style={{ marginBottom: 24 }}>
              <span className="brand-mark"><Headphones size={16} /></span>
              <span style={{ fontSize: 16 }}>Smart IT Helpdesk</span>
            </div>
            <h2>Đăng nhập hệ thống</h2>
            <p>Sử dụng tài khoản Google đã được quản trị viên phê duyệt để truy cập không gian làm việc.</p>
            <a className="button google" href="/api/v1/auth/google">
              <span className="google-letter">G</span>
              <span>Tiếp tục với Google</span>
              <ArrowRight size={16} />
            </a>
            <p className="login-note"><ShieldCheck size={15} />Phiên làm việc được bảo vệ và lưu trữ an toàn.</p>
            {import.meta.env.MODE === 'development' && (
              <>
                <div className="divider">Chế độ thiết kế</div>
                <Link className="button secondary full" to="/kanban?preview=1">
                  Xem giao diện mẫu <ArrowRight size={15} />
                </Link>
              </>
            )}
          </div>
          <small><ShieldCheck size={14} />Đăng nhập an toàn qua Google OAuth 2.0 PKCE</small>
        </section>
      </main>
    );
  }

  const visibleTickets = tickets
    .filter(ticket => (priorityFilter === 'all' || ticket.priority === priorityFilter)
      && (ticket.title + ' ' + ticket.ticket_code).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'sla') return (Date.parse(a.resolution_deadline_at) || Infinity) - (Date.parse(b.resolution_deadline_at) || Infinity);
      return sort === 'priority' ? a.priority.localeCompare(b.priority) : b.id - a.id;
    });

  return (
    <div className="workspace">
      <a className="skip-link" href="#main-content">Bỏ qua điều hướng</a>
      <aside id="workspace-navigation" className={'sidebar ' + (menu ? 'open' : '')}>
        <Link className="wordmark" to={url('/kanban')}>
          <span className="brand-mark"><Headphones size={15} /></span>
          <span>IT Desk<small>Reliability Workspace</small></span>
        </Link>

        <div className="sidebar-section-label">Vận hành</div>
        <nav>
          <NavLink to={url('/kanban')}><LayoutDashboard size={17} /><span>Bảng điều khiển</span></NavLink>
          <NavLink to={url('/tickets/new')}><Ticket size={17} /><span>Tạo yêu cầu</span></NavLink>
        </nav>

        {admin && (
          <>
            <div className="sidebar-section-label">Quản trị</div>
            <nav>
              <NavLink to={url('/dashboard')}><BarChart3 size={17} /><span>Báo cáo</span></NavLink>
              <NavLink to={url('/rules')}><SlidersHorizontal size={17} /><span>Quy tắc & SLA</span></NavLink>
              <NavLink to={url('/users')}><Users size={17} /><span>Người dùng</span></NavLink>
            </nav>
          </>
        )}

        <div className="sidebar-user">
          <div className="avatar">{preview ? 'M' : user?.full_name?.slice(0, 1)}</div>
          <div className="sidebar-user-meta">
            <strong>{preview ? 'Bản xem mẫu' : user?.full_name}</strong>
            <small>{preview ? 'Dữ liệu minh họa' : user?.role}</small>
          </div>
          <button
            className="icon-button"
            aria-label="Đăng xuất"
            onClick={() => action(async () => {
              if (!preview) await mutate('/auth/logout', 'POST', {});
              setUser(null);
              navigate('/login');
            })}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {menu && <button className="mobile-scrim" aria-label="Đóng điều hướng" onClick={() => setMenu(false)} />}

      <main id="main-content" className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu-btn"
              aria-label="Mở điều hướng"
              aria-expanded={menu}
              aria-controls="workspace-navigation"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={18} />
            </button>
            <span>IT Desk</span>
            <span>/</span>
            <strong>{routeLabels[path] || 'Không gian làm việc'}</strong>
          </div>
          {!preview && (
            <NotificationMenu
              mutate={mutate}
              onTicket={id => action(async () => setSelected(await apiClient('/tickets/' + id)))}
            />
          )}
        </header>

        {preview && (
          <div className="preview-bar">
            <span>Chế độ xem giao diện mẫu · Thay đổi chỉ lưu tạm trong phiên trình duyệt này.</span>
            <Link to="/login">Đăng nhập thật →</Link>
          </div>
        )}
        {error && <div className="alert" role="alert">{error}<button onClick={() => setError('')} aria-label="Ẩn lỗi"><X size={16} /></button></div>}
        {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Ẩn thông báo"><X size={16} /></button></div>}
        {path === '/tickets/new' && ticketsLoadError && (
          <div className="alert" role="alert">
            Không tải được danh mục: {ticketsLoadError}
            <button className="button secondary" onClick={() => setTicketReload(v => v + 1)}>Thử lại</button>
          </div>
        )}

        {['/', '/kanban', '/tickets'].includes(path) && (
          <>
            <header className="page-header">
              <div>
                <small>QUẢN LÝ SỰ CỐ</small>
                <h1>Bảng Kanban Tương tác</h1>
              </div>
              <Link className="button primary" to={url('/tickets/new')}><Plus size={16} />Tạo yêu cầu</Link>
            </header>

            <div className="toolbar">
              <div className="search">
                <Search size={16} />
                <input
                  aria-label="Tìm ticket"
                  placeholder="Tìm theo mã ticket hoặc tiêu đề…"
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                />
              </div>
              <select aria-label="Lọc mức độ ưu tiên" value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)}>
                <option value="all">Tất cả ưu tiên</option>
                {Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{key} · {label}</option>)}
              </select>
              <select aria-label="Sắp xếp ticket" value={sort} onChange={event => setSort(event.target.value)}>
                <option value="sla">SLA gần nhất</option>
                <option value="priority">Mức độ ưu tiên</option>
                <option value="newest">Mới nhất trước</option>
              </select>
              <span className="muted">
                {loadingTickets ? 'Đang tải…' : ticketsLoadError ? 'Lỗi tải dữ liệu' : visibleTickets.length + ' ticket'}
              </span>
            </div>

            <div className="kanban">
              {loadingTickets ? (
                <div className="board-state loading" role="status">Đang tải ticket…</div>
              ) : ticketsLoadError ? (
                <div className="board-state alert" role="alert">
                  Không tải được ticket: {ticketsLoadError}
                  <button className="button secondary" onClick={() => setTicketReload(v => v + 1)}>Thử lại</button>
                </div>
              ) : (
                Object.entries(statuses).map(([status, label]) => (
                  <section
                    key={status}
                    className="kanban-column"
                    onDragOver={event => event.preventDefault()}
                    onDrop={event => {
                      event.preventDefault();
                      const ticket = tickets.find(item => item.id === Number(event.dataTransfer.getData('text/plain')));
                      if (ticket) changeStatus(ticket, status);
                    }}
                  >
                    <header>
                      <span className="column-title">
                        <span className="column-dot" />
                        {label}
                        <small>({status})</small>
                      </span>
                      <span className="count">{visibleTickets.filter(t => t.status === status).length}</span>
                    </header>

                    {visibleTickets.filter(t => t.status === status).map(ticket => (
                      <button
                        className={'ticket-card ' + (ticket.priority === 'P1' ? 'critical' : '')}
                        key={ticket.id}
                        draggable={preview || user?.role !== 'END_USER'}
                        onDragStart={event => event.dataTransfer.setData('text/plain', ticket.id)}
                        onClick={() => openTicket(ticket)}
                      >
                        <div className="card-top">
                          <small>#{ticket.ticket_code}</small>
                          <Badge priority={ticket.priority} />
                        </div>
                        <h3>{ticket.title}</h3>
                        <p>{categories.find(c => c.id === ticket.category_id)?.name || 'Chưa phân loại'}</p>
                        <footer>
                          <span className="person">
                            <span className="avatar tiny">{(ticket.reporter_name || ticket.reporter || 'U').slice(0, 1)}</span>
                            {ticket.reporter_name || ticket.reporter || ('Người gửi #' + ticket.reporter_id)}
                          </span>
                          <Sla ticket={ticket} />
                        </footer>
                      </button>
                    ))}
                    {!visibleTickets.some(t => t.status === status) && <div className="empty">Chưa có ticket</div>}
                  </section>
                ))
              )}
            </div>

            <div className="board-footer">
              <span><span className="red-dot" />Dải đỏ: P1 · Khẩn cấp</span>
              <span>Kéo thẻ hoặc nhấn để xem chi tiết & cập nhật trạng thái</span>
            </div>
          </>
        )}

        {path === '/tickets/new' && (
          <CreateTicket
            categories={categories}
            busy={busy}
            preview={preview}
            onCancel={() => navigate(url('/kanban'))}
            onSubmit={(data, file) => action(async () => {
              const ticket = preview
                ? { ...data, id: Date.now(), ticket_code: 'DEMO-' + (tickets.length + 1), priority: data.impact === 'organization' ? 'P1' : 'P3', status: 'OPEN', reporter: 'Bạn', comments: [], version: 1 }
                : await mutate('/tickets', 'POST', data);
              setTickets(current => [ticket, ...current]);
              let message = preview ? 'Đã thêm ticket vào phiên xem mẫu.' : 'Đã gửi yêu cầu hỗ trợ.';
              if (file && !preview) {
                try {
                  await mutateFile('/tickets/' + ticket.id + '/attachments', file);
                  message += ' Ảnh đã được lưu riêng tư.';
                } catch {
                  message += ' Ticket đã lưu, nhưng ảnh chưa tải lên; mở ticket để thử lại.';
                }
              }
              setNotice(message);
              navigate(url('/kanban'));
            })}
          />
        )}

        {path === '/rules' && admin && <Suspense fallback={<div className="loading" role="status">Đang tải trang quy tắc…</div>}><RulesPage preview={preview} mutate={mutate} /></Suspense>}
        {path === '/users' && admin && <Suspense fallback={<div className="loading" role="status">Đang tải trang người dùng…</div>}><UsersPage preview={preview} mutate={mutate} selfId={user?.id} /></Suspense>}
        {path === '/dashboard' && admin && <Suspense fallback={<div className="loading">Đang tải báo cáo…</div>}>{preview ? <PreviewDashboard preview /> : <RealDashboard />}</Suspense>}
        {['/rules', '/dashboard', '/users'].includes(path) && !admin && <div className="empty" role="alert">Trang này dành cho quản trị viên.</div>}
        {!['/', '/kanban', '/tickets', '/tickets/new', '/rules', '/dashboard', '/users'].includes(path) && (
          <div className="empty"><h1>Không tìm thấy trang</h1><Link to={url('/kanban')}>Về bảng ticket</Link></div>
        )}
      </main>

      {selected && (
        <Dialog title={'#' + selected.ticket_code + ' — ' + selected.title} wide onClose={() => setSelected(null)}>
          <TicketDetail
            Sla={Sla}
            Badge={Badge}
            ticket={selected}
            preview={preview}
            user={user}
            categories={categories}
            agents={agents}
            busy={busy}
            action={action}
            onStatus={status => changeStatus(selected, status)}
            onAcknowledge={() => action(async () => {
              const updated = await mutate('/tickets/' + selected.id + '/acknowledge', 'POST', { version: selected.version });
              setSelected(current => ({
                ...current,
                ...updated,
                history: [...(current.history || []), { id: 'ack-' + updated.version, event_type: 'ACKNOWLEDGED', new_value: updated.acknowledged_at, created_at: updated.acknowledged_at }],
              }));
              setTickets(current => current.map(t => (t.id === updated.id ? updated : t)));
            })}
            onReply={message => action(async () => {
              const comment = preview ? { id: Date.now(), message, author_name: 'Bạn' } : await mutate('/tickets/' + selected.id + '/comments', 'POST', { message });
              const updated = { ...selected, comments: [...(selected.comments || []), comment] };
              setSelected(updated);
              setTickets(current => current.map(t => (t.id === updated.id ? updated : t)));
            })}
            onAssign={assigneeId => action(async () => {
              const updated = await mutate('/tickets/' + selected.id + '/assign', 'PATCH', { assignee_id: assigneeId, version: selected.version });
              const detail = { ...selected, ...updated };
              setSelected(detail);
              setTickets(current => current.map(t => (t.id === updated.id ? detail : t)));
            })}
            onUpload={file => action(async () => {
              await mutateFile('/tickets/' + selected.id + '/attachments', file);
              setSelected(await apiClient('/tickets/' + selected.id));
              setNotice('Ảnh đã được lưu riêng tư.');
            })}
          />
        </Dialog>
      )}
    </div>
  );
}
`,


};

const snapshotPaths = ['src', 'public', 'index.html'];
if (!fs.existsSync(BACKUP_DIR)) {
  // Stage the complete snapshot before exposing it as the original backup.
  fs.mkdirSync(BUNDLE_DIR, { recursive: true });
  const staging = fs.mkdtempSync(path.join(BUNDLE_DIR, '.backup-'));
  for (const relativePath of snapshotPaths) {
    fs.cpSync(path.join(ROOT, relativePath), path.join(staging, relativePath), { recursive: true });
  }
  fs.renameSync(staging, BACKUP_DIR);
}

for (const [relativePath, content] of Object.entries(files)) {
  const target = path.join(ROOT, relativePath);
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : undefined;
  const originalPath = path.join(BACKUP_DIR, relativePath);
  const original = fs.existsSync(originalPath) ? fs.readFileSync(originalPath, 'utf8') : undefined;
  const bundlePath = path.join(BUNDLE_DIR, relativePath);
  const installed = fs.existsSync(bundlePath) ? fs.readFileSync(bundlePath, 'utf8') : undefined;
  if (current !== original && current !== content && current !== installed) {
    throw new Error('File changed since backup: ' + relativePath);
  }
}

for (const [relativePath, content] of Object.entries(files)) {
  fs.writeFileSync(path.join(ROOT, relativePath), content, 'utf8');
}
for (const relativePath of snapshotPaths) {
  fs.cpSync(path.join(ROOT, relativePath), path.join(BUNDLE_DIR, relativePath), { recursive: true });
}

console.log('Modern Minimal SaaS applied to src/. Original UI backup: ' + BACKUP_DIR);