package handlers

import (
	"encoding/json"
	"fmt"
	"html/template"
	"net/http"

	"github.com/mtfuller/fullerhome/internal/domain"
)

func projectStatusLabel(s domain.ProjectStatus) string {
	switch s {
	case domain.ProjectPlanning:
		return "Planning"
	case domain.ProjectActive:
		return "Active"
	case domain.ProjectOnHold:
		return "On Hold"
	case domain.ProjectDone:
		return "Done"
	}
	return string(s)
}

func formatCents(cents int) string {
	if cents == 0 {
		return "—"
	}
	return fmt.Sprintf("$%d.%02d", cents/100, cents%100)
}

var dashboardTmpl = template.Must(template.New("dashboard").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>FullerHome</title>
  <style>
    :root { --bg:#fcfbfa; --sage:#3c6255; --terracotta:#a66c56; --text:#2c2c2c; --border:#ddd8d2; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { background:var(--bg); color:var(--text); font-family:'Georgia',serif; }
    header { background:var(--sage); color:#fff; padding:1rem 2rem; display:flex; align-items:center; gap:1rem; }
    header h1 { font-size:1.5rem; font-weight:600; letter-spacing:0.02em; }
    nav { background:#fff; border-bottom:1px solid var(--border); padding:0.5rem 2rem; }
    nav a { color:var(--sage); text-decoration:none; margin-right:1.5rem; font-family:sans-serif; font-size:0.9rem; }
    nav a:hover { color:var(--terracotta); }
    main { padding:2rem; max-width:1200px; margin:0 auto; }
    h2 { color:var(--sage); margin-bottom:1rem; }
    .level-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:1rem; }
    .level-card { background:#fff; border:1px solid var(--border); border-radius:8px; padding:1.25rem; cursor:pointer; transition:box-shadow 0.15s; }
    .level-card:hover { box-shadow:0 2px 12px rgba(60,98,85,0.12); }
    .level-card h3 { color:var(--sage); margin-bottom:0.25rem; }
    .level-card .type { font-family:sans-serif; font-size:0.8rem; color:#888; }
    .badge { display:inline-block; padding:0.2rem 0.6rem; border-radius:4px; font-family:sans-serif; font-size:0.75rem; font-weight:600; background:var(--terracotta); color:#fff; margin-top:0.5rem; }
    .empty { font-family:sans-serif; color:#888; }
    .cta { display:inline-block; margin-top:1.5rem; padding:0.6rem 1.25rem; background:var(--sage); color:#fff; border-radius:6px; text-decoration:none; font-family:sans-serif; font-size:0.9rem; }
    .cta:hover { background:#2f4f43; }
  </style>
</head>
<body>
  <header><h1>FullerHome</h1></header>
  <nav>
    <a href="/">Dashboard</a>
    <a href="/home-map">Home Map</a>
    <a href="/electrical">Electrical</a>
    <a href="/projects">Projects</a>
  </nav>
  <main>
    <h2>Home Levels</h2>
    {{if .Levels}}
    <div class="level-grid">
      {{range .Levels}}
      <a href="/home-map" style="text-decoration:none">
        <div class="level-card">
          <h3>{{.Name}}</h3>
          <span class="type">{{.Type}}</span><br>
          <span class="badge">Level {{.OrderIndex}}</span>
        </div>
      </a>
      {{end}}
    </div>
    {{else}}
    <p class="empty">No levels configured yet. Open the Home Map to get started.</p>
    {{end}}
    <a href="/home-map" class="cta">Open Home Map</a>
  </main>
</body>
</html>`))

var homeMapTmpl = template.Must(template.New("homemap").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Home Map — FullerHome</title>
  <style>
    :root { --bg:#fcfbfa; --sage:#3c6255; --terracotta:#a66c56; --text:#2c2c2c; --border:#ddd8d2; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { background:var(--bg); color:var(--text); font-family:'Georgia',serif; overflow:hidden; }
    header { background:var(--sage); color:#fff; padding:0.75rem 1.5rem; display:flex; align-items:center; gap:1rem; height:52px; }
    header h1 { font-size:1.2rem; font-weight:600; letter-spacing:0.02em; }
    nav { background:#fff; border-bottom:1px solid var(--border); padding:0.4rem 1.5rem; height:36px; }
    nav a { color:var(--sage); text-decoration:none; margin-right:1.5rem; font-family:sans-serif; font-size:0.85rem; }
    nav a:hover { color:var(--terracotta); }
    #home-map-root { height:calc(100vh - 88px); }
  </style>
</head>
<body>
  <header><h1>FullerHome</h1></header>
  <nav>
    <a href="/">Dashboard</a>
    <a href="/home-map">Home Map</a>
    <a href="/electrical">Electrical</a>
    <a href="/projects">Projects</a>
  </nav>
  <div id="home-map-root" data-state="{{.StateJSON}}"></div>
  <script type="module" src="/static/main.js"></script>
</body>
</html>`))

func renderDashboard(w http.ResponseWriter, levels []domain.HomeLevel) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	dashboardTmpl.Execute(w, map[string]any{"Levels": levels})
}

func renderHomeMap(w http.ResponseWriter, levels []domain.HomeLevel, markers []domain.AssetMarker, rooms []domain.Room, zones []domain.Zone) {
	stateJSON, _ := json.Marshal(map[string]any{
		"levels":  levels,
		"markers": markers,
		"rooms":   rooms,
		"zones":   zones,
	})
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	homeMapTmpl.Execute(w, map[string]any{
		"StateJSON": template.JS(stateJSON),
	})
}

// ─── Projects templates ───────────────────────────────────────────────────────

var projectsListFuncs = template.FuncMap{
	"statusLabel": projectStatusLabel,
	"formatCents": formatCents,
}

var projectsListTmpl = template.Must(template.New("projects-list").Funcs(projectsListFuncs).Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Projects — FullerHome</title>
  <style>
    :root { --bg:#fcfbfa; --sage:#3c6255; --terracotta:#a66c56; --text:#2c2c2c; --border:#ddd8d2; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { background:var(--bg); color:var(--text); font-family:'Georgia',serif; }
    header { background:var(--sage); color:#fff; padding:1rem 2rem; display:flex; align-items:center; gap:1rem; }
    header h1 { font-size:1.5rem; font-weight:600; letter-spacing:0.02em; }
    nav { background:#fff; border-bottom:1px solid var(--border); padding:0.5rem 2rem; }
    nav a { color:var(--sage); text-decoration:none; margin-right:1.5rem; font-family:sans-serif; font-size:0.9rem; }
    nav a:hover, nav a.active { color:var(--terracotta); }
    main { padding:2rem; max-width:1200px; margin:0 auto; }
    .page-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; }
    h2 { color:var(--sage); }
    .project-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:1rem; }
    .project-card { background:#fff; border:1px solid var(--border); border-radius:8px; padding:1.25rem; transition:box-shadow 0.15s; }
    .project-card:hover { box-shadow:0 2px 12px rgba(60,98,85,0.12); }
    .project-card h3 { color:var(--sage); margin-bottom:0.4rem; font-size:1.05rem; }
    .status-badge { display:inline-block; padding:0.15rem 0.5rem; border-radius:4px; font-family:sans-serif; font-size:0.7rem; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; margin-bottom:0.5rem; }
    .status-PLANNING { background:#e8f0ed; color:#3c6255; }
    .status-ACTIVE { background:#d1fae5; color:#065f46; }
    .status-ON_HOLD { background:#fef3c7; color:#92400e; }
    .status-DONE { background:#f3f4f6; color:#4b5563; }
    .project-meta { font-family:sans-serif; font-size:0.8rem; color:#888; margin-top:0.25rem; }
    .card-actions { margin-top:1rem; display:flex; gap:0.5rem; flex-wrap:wrap; }
    .btn { padding:0.35rem 0.8rem; border-radius:4px; font-family:sans-serif; font-size:0.8rem; cursor:pointer; border:none; text-decoration:none; display:inline-block; }
    .btn-primary { background:var(--sage); color:#fff; }
    .btn-primary:hover { background:#2f4f43; }
    .btn-ghost { background:transparent; color:var(--text); border:1px solid var(--border); }
    .btn-danger { background:#fee2e2; color:#dc2626; border:none; }
    .empty { font-family:sans-serif; color:#888; }
    .modal-backdrop { display:none; position:fixed; inset:0; background:rgba(0,0,0,0.3); align-items:center; justify-content:center; z-index:100; }
    .modal-backdrop.open { display:flex; }
    .modal { background:#fff; border-radius:8px; padding:1.5rem; min-width:360px; max-width:500px; width:90%; box-shadow:0 8px 32px rgba(0,0,0,0.15); }
    .modal h3 { color:var(--sage); margin-bottom:1rem; font-family:'Georgia',serif; }
    .form-group { margin-bottom:0.75rem; }
    .form-group label { display:block; font-family:sans-serif; font-size:0.78rem; color:#666; margin-bottom:4px; }
    .form-group input, .form-group select, .form-group textarea { width:100%; padding:0.4rem 0.6rem; border:1px solid var(--border); border-radius:4px; font-family:sans-serif; font-size:0.9rem; outline:none; background:var(--bg); }
    .form-group textarea { resize:vertical; min-height:80px; }
    .modal-actions { display:flex; gap:0.5rem; justify-content:flex-end; margin-top:1rem; }
  </style>
</head>
<body>
  <header><h1>FullerHome</h1></header>
  <nav>
    <a href="/">Dashboard</a>
    <a href="/home-map">Home Map</a>
    <a href="/electrical">Electrical</a>
    <a href="/projects" class="active">Projects</a>
  </nav>
  <main>
    <div class="page-header">
      <h2>Projects</h2>
      <button class="btn btn-primary" onclick="openModal()">+ New Project</button>
    </div>
    <div id="projects-grid" class="project-grid">
      {{if .Projects}}
        {{range .Projects}}
        <div class="project-card" data-id="{{.ID}}">
          <h3>{{.Name}}</h3>
          <span class="status-badge status-{{.Status}}">{{statusLabel .Status}}</span>
          {{if .EstimatedCostCents}}<div class="project-meta">Est. {{formatCents .EstimatedCostCents}}</div>{{end}}
          {{if .TargetDate}}<div class="project-meta">Target: {{.TargetDate}}</div>{{end}}
          <div class="card-actions">
            <a href="/projects/{{.ID}}" class="btn btn-primary">Open</a>
            <button class="btn btn-danger" onclick="deleteProject('{{.ID}}','{{.Name}}')">Delete</button>
          </div>
        </div>
        {{end}}
      {{else}}
        <p class="empty">No projects yet. Create your first project to start planning home improvements.</p>
      {{end}}
    </div>
  </main>

  <div class="modal-backdrop" id="new-project-modal">
    <div class="modal">
      <h3>New Project</h3>
      <div class="form-group">
        <label>Project Name</label>
        <input type="text" id="np-name" placeholder="e.g. Kitchen Renovation" />
      </div>
      <div class="form-group">
        <label>Status</label>
        <select id="np-status">
          <option value="PLANNING">Planning</option>
          <option value="ACTIVE">Active</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="DONE">Done</option>
        </select>
      </div>
      <div class="form-group">
        <label>Home Map Level</label>
        <select id="np-level"><option value="">— no level —</option></select>
      </div>
      <div class="form-group">
        <label>Description (optional)</label>
        <textarea id="np-desc" placeholder="Brief description of the project…"></textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="createProject()">Create</button>
      </div>
    </div>
  </div>

  <script>
    async function loadLevels() {
      const r = await fetch('/api/v1/levels');
      const levels = await r.json();
      const sel = document.getElementById('np-level');
      sel.innerHTML = '<option value="">— no level —</option>' +
        levels.map(l => '<option value="' + l.id + '">' + l.name + '</option>').join('');
    }
    loadLevels();

    function openModal() {
      document.getElementById('new-project-modal').classList.add('open');
      document.getElementById('np-name').value = '';
      document.getElementById('np-desc').value = '';
      document.getElementById('np-name').focus();
    }
    function closeModal() { document.getElementById('new-project-modal').classList.remove('open'); }
    async function createProject() {
      const name = document.getElementById('np-name').value.trim();
      if (!name) { alert('Project name is required'); return; }
      const status = document.getElementById('np-status').value;
      const level_id = document.getElementById('np-level').value;
      const description = document.getElementById('np-desc').value.trim();
      const r = await fetch('/api/v1/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, status, description, level_id }),
      });
      const project = await r.json();
      window.location.href = '/projects/' + project.id;
    }
    async function deleteProject(id, name) {
      if (!confirm('Delete "' + name + '"? All materials, links, and planning markers will be removed.')) return;
      await fetch('/api/v1/projects/' + id, { method: 'DELETE' });
      document.querySelector('[data-id="' + id + '"]')?.remove();
    }
    document.getElementById('new-project-modal').addEventListener('click', e => {
      if (e.target === e.currentTarget) closeModal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeModal();
      if (e.key === 'Enter' && document.getElementById('new-project-modal').classList.contains('open')) createProject();
    });
  </script>
</body>
</html>`))

var projectDetailTmpl = template.Must(template.New("project-detail").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Project — FullerHome</title>
  <style>
    :root { --bg:#fcfbfa; --sage:#3c6255; --terracotta:#a66c56; --text:#2c2c2c; --border:#ddd8d2; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { background:var(--bg); color:var(--text); font-family:'Georgia',serif; }
    header { background:var(--sage); color:#fff; padding:1rem 2rem; display:flex; align-items:center; gap:1rem; }
    header h1 { font-size:1.5rem; font-weight:600; letter-spacing:0.02em; }
    nav { background:#fff; border-bottom:1px solid var(--border); padding:0.5rem 2rem; }
    nav a { color:var(--sage); text-decoration:none; margin-right:1.5rem; font-family:sans-serif; font-size:0.9rem; }
    nav a:hover { color:var(--terracotta); }
    nav a.active { color:var(--terracotta); }
    .page-wrap { max-width:1100px; margin:0 auto; padding:2rem; }
    .project-header { display:flex; align-items:flex-start; justify-content:space-between; margin-bottom:1.5rem; gap:1rem; flex-wrap:wrap; }
    .project-header h2 { color:var(--sage); font-size:1.6rem; }
    .project-header-actions { display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center; }
    .status-badge { display:inline-block; padding:0.2rem 0.6rem; border-radius:4px; font-family:sans-serif; font-size:0.72rem; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; }
    .status-PLANNING { background:#e8f0ed; color:#3c6255; }
    .status-ACTIVE { background:#d1fae5; color:#065f46; }
    .status-ON_HOLD { background:#fef3c7; color:#92400e; }
    .status-DONE { background:#f3f4f6; color:#4b5563; }
    .btn { padding:0.35rem 0.8rem; border-radius:4px; font-family:sans-serif; font-size:0.8rem; cursor:pointer; border:none; text-decoration:none; display:inline-block; transition:background 0.1s; }
    .btn-primary { background:var(--sage); color:#fff; }
    .btn-primary:hover { background:#2f4f43; }
    .btn-ghost { background:transparent; color:var(--text); border:1px solid var(--border); }
    .btn-danger { background:#fee2e2; color:#dc2626; }
    .btn-sm { padding:0.2rem 0.55rem; font-size:0.75rem; }
    .tab-bar { display:flex; gap:0; border-bottom:2px solid var(--border); margin-bottom:1.5rem; font-family:sans-serif; }
    .tab { padding:0.5rem 1.25rem; cursor:pointer; font-size:0.9rem; color:#888; border-bottom:2px solid transparent; margin-bottom:-2px; transition:color 0.1s; }
    .tab.active { color:var(--sage); border-bottom-color:var(--sage); font-weight:600; }
    .tab:hover:not(.active) { color:var(--text); }
    .tab-panel { display:none; }
    .tab-panel.active { display:block; }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:1rem; }
    .form-group { display:flex; flex-direction:column; gap:4px; }
    .form-group.full { grid-column:1/-1; }
    .form-group label { font-family:sans-serif; font-size:0.78rem; color:#666; }
    .form-group input, .form-group select, .form-group textarea { padding:0.4rem 0.6rem; border:1px solid var(--border); border-radius:4px; font-family:sans-serif; font-size:0.9rem; outline:none; background:var(--bg); }
    .form-group textarea { resize:vertical; min-height:80px; }
    .form-actions { margin-top:1.25rem; display:flex; gap:0.5rem; }
    .cost-summary { background:#fff; border:1px solid var(--border); border-radius:8px; padding:1rem; margin-bottom:1.5rem; display:flex; gap:2rem; flex-wrap:wrap; font-family:sans-serif; }
    .cost-item { display:flex; flex-direction:column; gap:2px; }
    .cost-item .label { font-size:0.72rem; color:#888; text-transform:uppercase; letter-spacing:0.05em; }
    .cost-item .value { font-size:1.1rem; color:var(--sage); font-weight:600; }
    table { width:100%; border-collapse:collapse; font-family:sans-serif; font-size:0.88rem; }
    th { text-align:left; padding:0.5rem 0.75rem; border-bottom:2px solid var(--border); color:#888; font-size:0.75rem; text-transform:uppercase; letter-spacing:0.05em; font-weight:600; }
    td { padding:0.5rem 0.75rem; border-bottom:1px solid var(--border); vertical-align:middle; }
    tr:last-child td { border-bottom:none; }
    .add-row { margin-top:1rem; background:#fff; border:1px solid var(--border); border-radius:8px; padding:1rem; }
    .add-row h4 { font-family:sans-serif; font-size:0.85rem; color:var(--sage); margin-bottom:0.75rem; }
    .add-row-grid { display:grid; grid-template-columns:2fr 1fr 1fr 1fr; gap:0.5rem; align-items:end; }
    .add-row-grid input, .add-row-grid select { padding:0.35rem 0.5rem; border:1px solid var(--border); border-radius:4px; font-family:sans-serif; font-size:0.85rem; width:100%; outline:none; background:var(--bg); }
    .link-list { display:flex; flex-direction:column; gap:0.5rem; }
    .link-item { background:#fff; border:1px solid var(--border); border-radius:6px; padding:0.75rem 1rem; display:flex; align-items:center; gap:0.75rem; }
    .link-type-badge { padding:0.1rem 0.4rem; border-radius:3px; font-family:sans-serif; font-size:0.68rem; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; background:#f3f4f6; color:#6b7280; flex-shrink:0; }
    .link-item a { color:var(--sage); text-decoration:none; font-family:sans-serif; font-size:0.88rem; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .link-item a:hover { text-decoration:underline; }
    .link-label { font-family:sans-serif; font-size:0.88rem; color:var(--text); flex:1; min-width:0; }
    .link-label span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .link-label small { display:block; color:#aaa; font-size:0.75rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .add-link-form { margin-top:1rem; background:#fff; border:1px solid var(--border); border-radius:8px; padding:1rem; }
    .add-link-form h4 { font-family:sans-serif; font-size:0.85rem; color:var(--sage); margin-bottom:0.75rem; }
    .add-link-row { display:grid; grid-template-columns:2fr 3fr 1fr auto; gap:0.5rem; align-items:end; }
    .add-link-row input, .add-link-row select { padding:0.35rem 0.5rem; border:1px solid var(--border); border-radius:4px; font-family:sans-serif; font-size:0.85rem; width:100%; outline:none; background:var(--bg); }
    .empty-state { font-family:sans-serif; color:#aaa; font-size:0.9rem; padding:1.5rem 0; text-align:center; }
    .modal-backdrop { display:none; position:fixed; inset:0; background:rgba(0,0,0,0.3); align-items:center; justify-content:center; z-index:100; }
    .modal-backdrop.open { display:flex; }
    .modal { background:#fff; border-radius:8px; padding:1.5rem; min-width:320px; max-width:480px; width:90%; box-shadow:0 8px 32px rgba(0,0,0,0.15); }
    .modal h3 { color:var(--sage); margin-bottom:1rem; font-family:'Georgia',serif; }
    .modal-form-group { margin-bottom:0.75rem; }
    .modal-form-group label { display:block; font-family:sans-serif; font-size:0.78rem; color:#666; margin-bottom:4px; }
    .modal-form-group input, .modal-form-group select, .modal-form-group textarea { width:100%; padding:0.4rem 0.6rem; border:1px solid var(--border); border-radius:4px; font-family:sans-serif; font-size:0.9rem; outline:none; background:var(--bg); }
    .modal-actions { display:flex; gap:0.5rem; justify-content:flex-end; margin-top:1rem; }
  </style>
</head>
<body>
  <header><h1>FullerHome</h1></header>
  <nav>
    <a href="/">Dashboard</a>
    <a href="/home-map">Home Map</a>
    <a href="/electrical">Electrical</a>
    <a href="/projects" class="active">Projects</a>
  </nav>

  <div class="page-wrap" id="app" data-project-id="{{.ProjectID}}">
    <div class="project-header">
      <div>
        <h2 id="project-name">Loading…</h2>
        <span class="status-badge" id="project-status-badge"></span>
      </div>
      <div class="project-header-actions">
        <a id="open-in-map-btn" href="#" class="btn btn-ghost">🗺 Open in Home Map</a>
        <button class="btn btn-danger btn-sm" onclick="deleteProject()">Delete Project</button>
      </div>
    </div>

    <div class="tab-bar">
      <div class="tab active" onclick="switchTab('overview')">Overview</div>
      <div class="tab" onclick="switchTab('materials')">Materials</div>
      <div class="tab" onclick="switchTab('links')">Links</div>
    </div>

    <!-- Overview Tab -->
    <div class="tab-panel active" id="tab-overview">
      <div class="cost-summary" id="cost-summary">
        <div class="cost-item"><span class="label">Estimated Cost</span><span class="value" id="cs-est-cost">—</span></div>
        <div class="cost-item"><span class="label">Actual Cost</span><span class="value" id="cs-act-cost">—</span></div>
        <div class="cost-item"><span class="label">Materials Cost</span><span class="value" id="cs-mat-cost">—</span></div>
        <div class="cost-item"><span class="label">Est. Hours</span><span class="value" id="cs-est-hrs">—</span></div>
        <div class="cost-item"><span class="label">Actual Hours</span><span class="value" id="cs-act-hrs">—</span></div>
      </div>
      <form id="overview-form">
        <div class="form-grid">
          <div class="form-group"><label>Project Name</label><input type="text" id="f-name" /></div>
          <div class="form-group"><label>Status</label>
            <select id="f-status">
              <option value="PLANNING">Planning</option>
              <option value="ACTIVE">Active</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="DONE">Done</option>
            </select>
          </div>
          <div class="form-group full"><label>Home Map Level</label>
            <select id="f-level"><option value="">— no level —</option></select>
          </div>
          <div class="form-group"><label>Start Date</label><input type="date" id="f-start" /></div>
          <div class="form-group"><label>Target Date</label><input type="date" id="f-target" /></div>
          <div class="form-group"><label>Estimated Cost (cents)</label><input type="number" id="f-est-cost" min="0" /></div>
          <div class="form-group"><label>Actual Cost (cents)</label><input type="number" id="f-act-cost" min="0" /></div>
          <div class="form-group"><label>Estimated Hours</label><input type="number" id="f-est-hrs" min="0" step="0.5" /></div>
          <div class="form-group"><label>Actual Hours</label><input type="number" id="f-act-hrs" min="0" step="0.5" /></div>
          <div class="form-group full"><label>Description</label><textarea id="f-desc"></textarea></div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-primary" onclick="saveOverview()">Save Changes</button>
        </div>
      </form>
    </div>

    <!-- Materials Tab -->
    <div class="tab-panel" id="tab-materials">
      <div class="cost-summary" id="mat-summary">
        <div class="cost-item"><span class="label">Total Items</span><span class="value" id="mat-count">0</span></div>
        <div class="cost-item"><span class="label">Total Material Cost</span><span class="value" id="mat-total-cost">—</span></div>
      </div>
      <table id="materials-table">
        <thead>
          <tr>
            <th>Item</th><th>Qty</th><th>Unit</th><th>Unit Cost</th><th>Total</th><th>Notes</th><th></th>
          </tr>
        </thead>
        <tbody id="materials-body"></tbody>
      </table>
      <p class="empty-state" id="materials-empty" style="display:none">No materials added yet.</p>

      <div class="add-row">
        <h4>Add Material</h4>
        <div class="add-row-grid">
          <div><label style="font-family:sans-serif;font-size:0.75rem;color:#888;display:block;margin-bottom:3px">Name</label>
            <input type="text" id="m-name" placeholder="e.g. 2×4 lumber" /></div>
          <div><label style="font-family:sans-serif;font-size:0.75rem;color:#888;display:block;margin-bottom:3px">Qty</label>
            <input type="number" id="m-qty" value="1" min="0" step="any" /></div>
          <div><label style="font-family:sans-serif;font-size:0.75rem;color:#888;display:block;margin-bottom:3px">Unit</label>
            <select id="m-unit">
              <option>each</option><option>lbs</option><option>sq ft</option>
              <option>linear ft</option><option>gal</option><option>bag</option><option>box</option>
            </select></div>
          <div><label style="font-family:sans-serif;font-size:0.75rem;color:#888;display:block;margin-bottom:3px">Unit Cost ($)</label>
            <input type="number" id="m-cost" value="0" min="0" step="0.01" /></div>
        </div>
        <div style="display:flex;gap:0.5rem;margin-top:0.75rem;align-items:center">
          <input type="text" id="m-url" placeholder="Purchase URL (optional)" style="flex:1;padding:0.35rem 0.5rem;border:1px solid var(--border);border-radius:4px;font-family:sans-serif;font-size:0.85rem;outline:none;background:var(--bg)" />
          <input type="text" id="m-notes" placeholder="Notes (optional)" style="flex:1;padding:0.35rem 0.5rem;border:1px solid var(--border);border-radius:4px;font-family:sans-serif;font-size:0.85rem;outline:none;background:var(--bg)" />
          <button class="btn btn-primary" onclick="addMaterial()">+ Add</button>
        </div>
      </div>
    </div>

    <!-- Links Tab -->
    <div class="tab-panel" id="tab-links">
      <div id="links-list" class="link-list"></div>
      <p class="empty-state" id="links-empty" style="display:none">No links added yet.</p>

      <div class="add-link-form">
        <h4>Add Link</h4>
        <div class="add-link-row">
          <div><label style="font-family:sans-serif;font-size:0.75rem;color:#888;display:block;margin-bottom:3px">Label</label>
            <input type="text" id="l-label" placeholder="e.g. Paint from Home Depot" /></div>
          <div><label style="font-family:sans-serif;font-size:0.75rem;color:#888;display:block;margin-bottom:3px">URL</label>
            <input type="url" id="l-url" placeholder="https://…" /></div>
          <div><label style="font-family:sans-serif;font-size:0.75rem;color:#888;display:block;margin-bottom:3px">Type</label>
            <select id="l-type">
              <option value="PRODUCT">Product</option>
              <option value="DOCUMENT">Document</option>
              <option value="IMAGE">Image</option>
              <option value="REFERENCE">Reference</option>
            </select></div>
          <div style="padding-bottom:1px"><button class="btn btn-primary" onclick="addLink()">+ Add</button></div>
        </div>
      </div>
    </div>
  </div>

  <!-- Edit material modal -->
  <div class="modal-backdrop" id="edit-material-modal">
    <div class="modal">
      <h3>Edit Material</h3>
      <input type="hidden" id="em-id" />
      <div class="modal-form-group"><label>Name</label><input type="text" id="em-name" /></div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0.5rem">
        <div class="modal-form-group"><label>Qty</label><input type="number" id="em-qty" min="0" step="any" /></div>
        <div class="modal-form-group"><label>Unit</label>
          <select id="em-unit"><option>each</option><option>lbs</option><option>sq ft</option><option>linear ft</option><option>gal</option><option>bag</option><option>box</option></select></div>
        <div class="modal-form-group"><label>Unit Cost ($)</label><input type="number" id="em-cost" min="0" step="0.01" /></div>
      </div>
      <div class="modal-form-group"><label>Purchase URL</label><input type="url" id="em-url" /></div>
      <div class="modal-form-group"><label>Notes</label><textarea id="em-notes" style="min-height:60px"></textarea></div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="closeEditMaterial()">Cancel</button>
        <button class="btn btn-primary" onclick="saveEditMaterial()">Save</button>
      </div>
    </div>
  </div>

  <script>
    const PROJECT_ID = document.getElementById('app').dataset.projectId;
    let project = null;
    let materials = [];
    let links = [];

    // ── tab switching ─────────────────────────────────────────────────────────
    function switchTab(name) {
      document.querySelectorAll('.tab').forEach((t,i) => t.classList.toggle('active', ['overview','materials','links'][i] === name));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      document.getElementById('tab-' + name).classList.add('active');
    }

    // ── helpers ───────────────────────────────────────────────────────────────
    function fmtCents(c) { if (!c) return '—'; return '$' + (c/100).toFixed(2); }
    function fmtHrs(h) { return h ? h + ' hr' + (h!==1?'s':'') : '—'; }
    function statusLabel(s) { return {PLANNING:'Planning',ACTIVE:'Active',ON_HOLD:'On Hold',DONE:'Done'}[s] || s; }
    function statusClass(s) { return 'status-badge status-' + s; }
    function linkTypeLabel(t) { return {PRODUCT:'Product',DOCUMENT:'Document',IMAGE:'Image',REFERENCE:'Reference'}[t]||t; }

    let levels = [];

    // ── load project ─────────────────────────────────────────────────────────
    async function loadProject() {
      const r = await fetch('/api/v1/projects/' + PROJECT_ID);
      project = await r.json();
      renderProjectHeader();
      populateOverviewForm();
      renderCostSummary();
    }

    async function loadLevels() {
      const r = await fetch('/api/v1/levels');
      levels = await r.json();
      const sel = document.getElementById('f-level');
      sel.innerHTML = '<option value="">— no level —</option>' +
        levels.map(l => '<option value="' + l.id + '">' + l.name + '</option>').join('');
      if (project) sel.value = project.level_id || '';
    }

    function renderProjectHeader() {
      document.getElementById('project-name').textContent = project.name;
      const badge = document.getElementById('project-status-badge');
      badge.textContent = statusLabel(project.status);
      badge.className = statusClass(project.status);
      const levelParam = project.level_id ? '&level=' + project.level_id : '';
      document.getElementById('open-in-map-btn').href = '/home-map?project=' + PROJECT_ID + levelParam;
      document.title = project.name + ' — FullerHome';
    }

    function populateOverviewForm() {
      document.getElementById('f-name').value = project.name;
      document.getElementById('f-status').value = project.status;
      document.getElementById('f-level').value = project.level_id || '';
      document.getElementById('f-start').value = project.start_date || '';
      document.getElementById('f-target').value = project.target_date || '';
      document.getElementById('f-est-cost').value = project.estimated_cost_cents || 0;
      document.getElementById('f-act-cost').value = project.actual_cost_cents || 0;
      document.getElementById('f-est-hrs').value = project.estimated_hours || 0;
      document.getElementById('f-act-hrs').value = project.actual_hours || 0;
      document.getElementById('f-desc').value = project.description || '';
    }

    function renderCostSummary() {
      const matTotal = materials.reduce((s,m) => s + m.quantity * m.unit_cost_cents, 0);
      document.getElementById('cs-est-cost').textContent = fmtCents(project.estimated_cost_cents);
      document.getElementById('cs-act-cost').textContent = fmtCents(project.actual_cost_cents);
      document.getElementById('cs-mat-cost').textContent = fmtCents(matTotal);
      document.getElementById('cs-est-hrs').textContent = fmtHrs(project.estimated_hours);
      document.getElementById('cs-act-hrs').textContent = fmtHrs(project.actual_hours);
      // Materials tab summary
      document.getElementById('mat-count').textContent = materials.length;
      document.getElementById('mat-total-cost').textContent = fmtCents(matTotal);
    }

    async function saveOverview() {
      const body = {
        level_id: document.getElementById('f-level').value,
        name: document.getElementById('f-name').value,
        status: document.getElementById('f-status').value,
        description: document.getElementById('f-desc').value,
        start_date: document.getElementById('f-start').value,
        target_date: document.getElementById('f-target').value,
        estimated_cost_cents: parseInt(document.getElementById('f-est-cost').value) || 0,
        actual_cost_cents: parseInt(document.getElementById('f-act-cost').value) || 0,
        estimated_hours: parseFloat(document.getElementById('f-est-hrs').value) || 0,
        actual_hours: parseFloat(document.getElementById('f-act-hrs').value) || 0,
      };
      const r = await fetch('/api/v1/projects/' + PROJECT_ID, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      project = await r.json();
      renderProjectHeader();
      renderCostSummary();
    }

    async function deleteProject() {
      if (!confirm('Delete this project? All materials, links, and planning markers will be removed.')) return;
      await fetch('/api/v1/projects/' + PROJECT_ID, { method: 'DELETE' });
      window.location.href = '/projects';
    }

    // ── materials ─────────────────────────────────────────────────────────────
    async function loadMaterials() {
      const r = await fetch('/api/v1/projects/' + PROJECT_ID + '/materials');
      materials = await r.json();
      renderMaterials();
      renderCostSummary();
    }

    function renderMaterials() {
      const tbody = document.getElementById('materials-body');
      const empty = document.getElementById('materials-empty');
      tbody.innerHTML = '';
      empty.style.display = materials.length === 0 ? 'block' : 'none';
      materials.forEach(m => {
        const totalCents = Math.round(m.quantity * m.unit_cost_cents);
        const tr = document.createElement('tr');
        tr.dataset.id = m.id;
        tr.innerHTML =
          '<td style="font-weight:500">' + esc(m.name) + (m.purchase_url ? ' <a href="' + esc(m.purchase_url) + '" target="_blank" style="font-size:0.75rem;color:var(--sage)">↗</a>' : '') + '</td>' +
          '<td>' + m.quantity + '</td>' +
          '<td>' + esc(m.unit) + '</td>' +
          '<td>' + fmtCents(m.unit_cost_cents) + '</td>' +
          '<td style="font-weight:500">' + fmtCents(totalCents) + '</td>' +
          '<td style="color:#888;font-size:0.8rem">' + esc(m.notes) + '</td>' +
          '<td style="white-space:nowrap">' +
            '<button class="btn btn-ghost btn-sm" onclick="openEditMaterial(\'' + m.id + '\')">Edit</button> ' +
            '<button class="btn btn-danger btn-sm" onclick="deleteMaterial(\'' + m.id + '\')">×</button>' +
          '</td>';
        tbody.appendChild(tr);
      });
    }

    async function addMaterial() {
      const name = document.getElementById('m-name').value.trim();
      if (!name) { alert('Material name is required'); return; }
      const qty = parseFloat(document.getElementById('m-qty').value) || 1;
      const unit = document.getElementById('m-unit').value;
      const costDollars = parseFloat(document.getElementById('m-cost').value) || 0;
      const unitCostCents = Math.round(costDollars * 100);
      const url = document.getElementById('m-url').value.trim();
      const notes = document.getElementById('m-notes').value.trim();
      await fetch('/api/v1/projects/' + PROJECT_ID + '/materials', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, quantity: qty, unit, unit_cost_cents: unitCostCents, purchase_url: url, notes }),
      });
      document.getElementById('m-name').value = '';
      document.getElementById('m-qty').value = '1';
      document.getElementById('m-cost').value = '0';
      document.getElementById('m-url').value = '';
      document.getElementById('m-notes').value = '';
      await loadMaterials();
    }

    async function deleteMaterial(id) {
      await fetch('/api/v1/project-materials/' + id, { method: 'DELETE' });
      materials = materials.filter(m => m.id !== id);
      renderMaterials();
      renderCostSummary();
    }

    function openEditMaterial(id) {
      const m = materials.find(x => x.id === id);
      if (!m) return;
      document.getElementById('em-id').value = m.id;
      document.getElementById('em-name').value = m.name;
      document.getElementById('em-qty').value = m.quantity;
      document.getElementById('em-unit').value = m.unit;
      document.getElementById('em-cost').value = (m.unit_cost_cents / 100).toFixed(2);
      document.getElementById('em-url').value = m.purchase_url || '';
      document.getElementById('em-notes').value = m.notes || '';
      document.getElementById('edit-material-modal').classList.add('open');
    }
    function closeEditMaterial() { document.getElementById('edit-material-modal').classList.remove('open'); }
    async function saveEditMaterial() {
      const id = document.getElementById('em-id').value;
      const body = {
        name: document.getElementById('em-name').value,
        quantity: parseFloat(document.getElementById('em-qty').value) || 1,
        unit: document.getElementById('em-unit').value,
        unit_cost_cents: Math.round(parseFloat(document.getElementById('em-cost').value) * 100) || 0,
        purchase_url: document.getElementById('em-url').value,
        notes: document.getElementById('em-notes').value,
      };
      const r = await fetch('/api/v1/project-materials/' + id, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const updated = await r.json();
      materials = materials.map(m => m.id === id ? updated : m);
      closeEditMaterial();
      renderMaterials();
      renderCostSummary();
    }

    // ── links ─────────────────────────────────────────────────────────────────
    async function loadLinks() {
      const r = await fetch('/api/v1/projects/' + PROJECT_ID + '/links');
      links = await r.json();
      renderLinks();
    }

    function renderLinks() {
      const list = document.getElementById('links-list');
      const empty = document.getElementById('links-empty');
      list.innerHTML = '';
      empty.style.display = links.length === 0 ? 'block' : 'none';
      links.forEach(l => {
        const div = document.createElement('div');
        div.className = 'link-item';
        div.dataset.id = l.id;
        div.innerHTML =
          '<span class="link-type-badge">' + linkTypeLabel(l.link_type) + '</span>' +
          '<div class="link-label"><span>' + esc(l.label) + '</span><small><a href="' + esc(l.url) + '" target="_blank" style="color:var(--sage)">' + esc(l.url) + '</a></small></div>' +
          '<button class="btn btn-danger btn-sm" onclick="deleteLink(\'' + l.id + '\')">×</button>';
        list.appendChild(div);
      });
    }

    async function addLink() {
      const label = document.getElementById('l-label').value.trim();
      const url = document.getElementById('l-url').value.trim();
      if (!label || !url) { alert('Label and URL are required'); return; }
      const link_type = document.getElementById('l-type').value;
      await fetch('/api/v1/projects/' + PROJECT_ID + '/links', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, url, link_type }),
      });
      document.getElementById('l-label').value = '';
      document.getElementById('l-url').value = '';
      await loadLinks();
    }

    async function deleteLink(id) {
      await fetch('/api/v1/project-links/' + id, { method: 'DELETE' });
      links = links.filter(l => l.id !== id);
      renderLinks();
    }

    // ── utilities ─────────────────────────────────────────────────────────────
    function esc(s) {
      return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    // ── modals ────────────────────────────────────────────────────────────────
    document.getElementById('edit-material-modal').addEventListener('click', e => {
      if (e.target === e.currentTarget) closeEditMaterial();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeEditMaterial(); }
    });

    // ── init ──────────────────────────────────────────────────────────────────
    (async function() {
      await Promise.all([loadProject(), loadMaterials(), loadLinks()]);
      await loadLevels();
    })();
  </script>
</body>
</html>`))

func renderProjectsList(w http.ResponseWriter, projects []domain.Project) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	projectsListTmpl.Execute(w, map[string]any{"Projects": projects})
}

func renderProjectDetail(w http.ResponseWriter, project domain.Project) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	projectDetailTmpl.Execute(w, map[string]any{"ProjectID": project.ID.String()})
}
