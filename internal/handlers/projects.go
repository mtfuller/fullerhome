package handlers

import (
	"database/sql"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/mtfuller/fullerhome/internal/database"
	"github.com/mtfuller/fullerhome/internal/domain"
)

type ProjectHandler struct {
	db     *database.DB
	logger *slog.Logger
}

func NewProjectHandler(db *database.DB, logger *slog.Logger) *ProjectHandler {
	return &ProjectHandler{db: db, logger: logger}
}

// ProjectsPage handles GET /projects.
func (h *ProjectHandler) ProjectsPage(w http.ResponseWriter, r *http.Request) {
	projects, err := h.listProjects(r)
	if err != nil {
		h.internalError(w, "list projects", err)
		return
	}
	renderProjectsList(w, projects)
}

// ProjectDetailPage handles GET /projects/{projectID}.
func (h *ProjectHandler) ProjectDetailPage(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	project, err := h.getProject(r, projectID)
	if err != nil {
		if err == sql.ErrNoRows {
			http.Error(w, "project not found", http.StatusNotFound)
			return
		}
		h.internalError(w, "get project", err)
		return
	}
	renderProjectDetail(w, project)
}

// ListProjects handles GET /api/v1/projects.
func (h *ProjectHandler) ListProjects(w http.ResponseWriter, r *http.Request) {
	projects, err := h.listProjects(r)
	if err != nil {
		h.internalError(w, "list projects", err)
		return
	}
	writeJSON(w, http.StatusOK, projects)
}

// CreateProject handles POST /api/v1/projects.
func (h *ProjectHandler) CreateProject(w http.ResponseWriter, r *http.Request) {
	var req domain.CreateProjectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if req.Status == "" {
		req.Status = domain.ProjectPlanning
	}

	now := time.Now().UTC()
	p := domain.Project{
		ID:                 uuid.New(),
		LevelID:            req.LevelID,
		Name:               req.Name,
		Status:             req.Status,
		Description:        req.Description,
		EstimatedCostCents: req.EstimatedCostCents,
		EstimatedHours:     req.EstimatedHours,
		StartDate:          req.StartDate,
		TargetDate:         req.TargetDate,
		CreatedAt:          now,
		UpdatedAt:          now,
	}

	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO projects (id, level_id, name, status, description, estimated_cost_cents, actual_cost_cents,
		                      estimated_hours, actual_hours, start_date, target_date, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?, ?)`,
		p.ID.String(), p.LevelID, p.Name, string(p.Status), p.Description,
		p.EstimatedCostCents, p.EstimatedHours, p.StartDate, p.TargetDate,
		p.CreatedAt, p.UpdatedAt,
	)
	if err != nil {
		h.internalError(w, "create project", err)
		return
	}

	h.logger.Info("project created", "id", p.ID, "name", p.Name)
	writeJSON(w, http.StatusCreated, p)
}

// GetProject handles GET /api/v1/projects/{projectID}.
func (h *ProjectHandler) GetProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	p, err := h.getProject(r, projectID)
	if err != nil {
		if err == sql.ErrNoRows {
			writeError(w, http.StatusNotFound, "project not found")
			return
		}
		h.internalError(w, "get project", err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

// UpdateProject handles PUT /api/v1/projects/{projectID}.
func (h *ProjectHandler) UpdateProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")

	var req domain.UpdateProjectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := time.Now().UTC()
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE projects SET level_id=?, name=?, status=?, description=?, estimated_cost_cents=?,
		  actual_cost_cents=?, estimated_hours=?, actual_hours=?, start_date=?, target_date=?, updated_at=?
		WHERE id=?`,
		req.LevelID, req.Name, string(req.Status), req.Description, req.EstimatedCostCents,
		req.ActualCostCents, req.EstimatedHours, req.ActualHours,
		req.StartDate, req.TargetDate, now, projectID,
	)
	if err != nil {
		h.internalError(w, "update project", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}

	p, err := h.getProject(r, projectID)
	if err != nil {
		h.internalError(w, "fetch updated project", err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

// DeleteProject handles DELETE /api/v1/projects/{projectID}.
func (h *ProjectHandler) DeleteProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM projects WHERE id=?`, projectID)
	if err != nil {
		h.internalError(w, "delete project", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ─── Materials ───────────────────────────────────────────────────────────────

// ListMaterials handles GET /api/v1/projects/{projectID}/materials.
func (h *ProjectHandler) ListMaterials(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	materials, err := h.listMaterials(r, projectID)
	if err != nil {
		h.internalError(w, "list materials", err)
		return
	}
	writeJSON(w, http.StatusOK, materials)
}

// CreateMaterial handles POST /api/v1/projects/{projectID}/materials.
func (h *ProjectHandler) CreateMaterial(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")

	var req domain.CreateProjectMaterialRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	if req.Unit == "" {
		req.Unit = "each"
	}
	if req.Quantity == 0 {
		req.Quantity = 1
	}

	m := domain.ProjectMaterial{
		ID:            uuid.New(),
		ProjectID:     uuid.MustParse(projectID),
		Name:          req.Name,
		Quantity:      req.Quantity,
		Unit:          req.Unit,
		UnitCostCents: req.UnitCostCents,
		PurchaseURL:   req.PurchaseURL,
		Notes:         req.Notes,
		UpdatedAt:     time.Now().UTC(),
	}

	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO project_materials (id, project_id, name, quantity, unit, unit_cost_cents, purchase_url, notes, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		m.ID.String(), m.ProjectID.String(), m.Name, m.Quantity, m.Unit,
		m.UnitCostCents, m.PurchaseURL, m.Notes, m.UpdatedAt,
	)
	if err != nil {
		h.internalError(w, "create material", err)
		return
	}
	writeJSON(w, http.StatusCreated, m)
}

// UpdateMaterial handles PUT /api/v1/project-materials/{materialID}.
func (h *ProjectHandler) UpdateMaterial(w http.ResponseWriter, r *http.Request) {
	materialID := chi.URLParam(r, "materialID")

	var req domain.UpdateProjectMaterialRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := time.Now().UTC()
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE project_materials SET name=?, quantity=?, unit=?, unit_cost_cents=?, purchase_url=?, notes=?, updated_at=?
		WHERE id=?`,
		req.Name, req.Quantity, req.Unit, req.UnitCostCents, req.PurchaseURL, req.Notes, now, materialID,
	)
	if err != nil {
		h.internalError(w, "update material", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "material not found")
		return
	}

	var m domain.ProjectMaterial
	var id, projectIDStr string
	err = h.db.QueryRowContext(r.Context(),
		`SELECT id, project_id, name, quantity, unit, unit_cost_cents, purchase_url, notes, updated_at FROM project_materials WHERE id=?`,
		materialID,
	).Scan(&id, &projectIDStr, &m.Name, &m.Quantity, &m.Unit, &m.UnitCostCents, &m.PurchaseURL, &m.Notes, &m.UpdatedAt)
	if err != nil {
		h.internalError(w, "fetch updated material", err)
		return
	}
	m.ID = uuid.MustParse(id)
	m.ProjectID = uuid.MustParse(projectIDStr)
	writeJSON(w, http.StatusOK, m)
}

// DeleteMaterial handles DELETE /api/v1/project-materials/{materialID}.
func (h *ProjectHandler) DeleteMaterial(w http.ResponseWriter, r *http.Request) {
	materialID := chi.URLParam(r, "materialID")
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM project_materials WHERE id=?`, materialID)
	if err != nil {
		h.internalError(w, "delete material", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "material not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ─── Links ────────────────────────────────────────────────────────────────────

// ListLinks handles GET /api/v1/projects/{projectID}/links.
func (h *ProjectHandler) ListLinks(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	links, err := h.listLinks(r, projectID)
	if err != nil {
		h.internalError(w, "list links", err)
		return
	}
	writeJSON(w, http.StatusOK, links)
}

// CreateLink handles POST /api/v1/projects/{projectID}/links.
func (h *ProjectHandler) CreateLink(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")

	var req domain.CreateProjectLinkRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if req.LinkType == "" {
		req.LinkType = "REFERENCE"
	}

	l := domain.ProjectLink{
		ID:        uuid.New(),
		ProjectID: uuid.MustParse(projectID),
		Label:     req.Label,
		URL:       req.URL,
		LinkType:  req.LinkType,
		UpdatedAt: time.Now().UTC(),
	}

	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO project_links (id, project_id, label, url, link_type, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)`,
		l.ID.String(), l.ProjectID.String(), l.Label, l.URL, l.LinkType, l.UpdatedAt,
	)
	if err != nil {
		h.internalError(w, "create link", err)
		return
	}
	writeJSON(w, http.StatusCreated, l)
}

// UpdateLink handles PUT /api/v1/project-links/{linkID}.
func (h *ProjectHandler) UpdateLink(w http.ResponseWriter, r *http.Request) {
	linkID := chi.URLParam(r, "linkID")

	var req domain.UpdateProjectLinkRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := time.Now().UTC()
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE project_links SET label=?, url=?, link_type=?, updated_at=? WHERE id=?`,
		req.Label, req.URL, req.LinkType, now, linkID,
	)
	if err != nil {
		h.internalError(w, "update link", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "link not found")
		return
	}

	var l domain.ProjectLink
	var id, projectIDStr string
	err = h.db.QueryRowContext(r.Context(),
		`SELECT id, project_id, label, url, link_type, updated_at FROM project_links WHERE id=?`,
		linkID,
	).Scan(&id, &projectIDStr, &l.Label, &l.URL, &l.LinkType, &l.UpdatedAt)
	if err != nil {
		h.internalError(w, "fetch updated link", err)
		return
	}
	l.ID = uuid.MustParse(id)
	l.ProjectID = uuid.MustParse(projectIDStr)
	writeJSON(w, http.StatusOK, l)
}

// DeleteLink handles DELETE /api/v1/project-links/{linkID}.
func (h *ProjectHandler) DeleteLink(w http.ResponseWriter, r *http.Request) {
	linkID := chi.URLParam(r, "linkID")
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM project_links WHERE id=?`, linkID)
	if err != nil {
		h.internalError(w, "delete link", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "link not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ─── Project Markers ─────────────────────────────────────────────────────────

// ListProjectMarkers handles GET /api/v1/projects/{projectID}/markers.
func (h *ProjectHandler) ListProjectMarkers(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	markers, err := h.listProjectMarkers(r, projectID)
	if err != nil {
		h.internalError(w, "list project markers", err)
		return
	}
	writeJSON(w, http.StatusOK, markers)
}

// CreateProjectMarker handles POST /api/v1/projects/{projectID}/markers.
func (h *ProjectHandler) CreateProjectMarker(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")

	var req domain.CreateProjectMarkerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if req.Action == "" {
		req.Action = domain.ProjectMarkerAdd
	}

	m := domain.ProjectMarker{
		ID:          uuid.New(),
		ProjectID:   uuid.MustParse(projectID),
		LevelID:     uuid.MustParse(req.LevelID),
		Label:       req.Label,
		Category:    req.Category,
		Action:      req.Action,
		XCoordinate: req.XCoordinate,
		YCoordinate: req.YCoordinate,
		Notes:       req.Notes,
		UpdatedAt:   time.Now().UTC(),
	}

	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO project_markers (id, project_id, level_id, label, category, action, x_coordinate, y_coordinate, notes, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		m.ID.String(), m.ProjectID.String(), m.LevelID.String(),
		m.Label, string(m.Category), string(m.Action),
		m.XCoordinate, m.YCoordinate, m.Notes, m.UpdatedAt,
	)
	if err != nil {
		h.internalError(w, "create project marker", err)
		return
	}
	writeJSON(w, http.StatusCreated, m)
}

// UpdateProjectMarker handles PUT /api/v1/project-markers/{markerID}.
func (h *ProjectHandler) UpdateProjectMarker(w http.ResponseWriter, r *http.Request) {
	markerID := chi.URLParam(r, "markerID")

	var req domain.UpdateProjectMarkerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := time.Now().UTC()
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE project_markers SET label=?, category=?, action=?, x_coordinate=?, y_coordinate=?, notes=?, updated_at=?
		WHERE id=?`,
		req.Label, string(req.Category), string(req.Action),
		req.XCoordinate, req.YCoordinate, req.Notes, now, markerID,
	)
	if err != nil {
		h.internalError(w, "update project marker", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "project marker not found")
		return
	}

	var m domain.ProjectMarker
	var id, projectIDStr, levelIDStr string
	err = h.db.QueryRowContext(r.Context(), `
		SELECT id, project_id, level_id, label, category, action, x_coordinate, y_coordinate, notes, updated_at
		FROM project_markers WHERE id=?`, markerID,
	).Scan(&id, &projectIDStr, &levelIDStr, &m.Label, &m.Category, &m.Action,
		&m.XCoordinate, &m.YCoordinate, &m.Notes, &m.UpdatedAt)
	if err != nil {
		h.internalError(w, "fetch updated project marker", err)
		return
	}
	m.ID = uuid.MustParse(id)
	m.ProjectID = uuid.MustParse(projectIDStr)
	m.LevelID = uuid.MustParse(levelIDStr)
	writeJSON(w, http.StatusOK, m)
}

// DeleteProjectMarker handles DELETE /api/v1/project-markers/{markerID}.
func (h *ProjectHandler) DeleteProjectMarker(w http.ResponseWriter, r *http.Request) {
	markerID := chi.URLParam(r, "markerID")
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM project_markers WHERE id=?`, markerID)
	if err != nil {
		h.internalError(w, "delete project marker", err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "project marker not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ─── Private helpers ─────────────────────────────────────────────────────────

func (h *ProjectHandler) listProjects(r *http.Request) ([]domain.Project, error) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, level_id, name, status, description, estimated_cost_cents, actual_cost_cents,
		       estimated_hours, actual_hours, start_date, target_date, created_at, updated_at
		FROM projects ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	projects := []domain.Project{}
	for rows.Next() {
		var p domain.Project
		var id string
		if err := rows.Scan(&id, &p.LevelID, &p.Name, &p.Status, &p.Description,
			&p.EstimatedCostCents, &p.ActualCostCents,
			&p.EstimatedHours, &p.ActualHours,
			&p.StartDate, &p.TargetDate, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		p.ID = uuid.MustParse(id)
		projects = append(projects, p)
	}
	return projects, nil
}

func (h *ProjectHandler) getProject(r *http.Request, projectID string) (domain.Project, error) {
	var p domain.Project
	var id string
	err := h.db.QueryRowContext(r.Context(), `
		SELECT id, level_id, name, status, description, estimated_cost_cents, actual_cost_cents,
		       estimated_hours, actual_hours, start_date, target_date, created_at, updated_at
		FROM projects WHERE id=?`, projectID,
	).Scan(&id, &p.LevelID, &p.Name, &p.Status, &p.Description,
		&p.EstimatedCostCents, &p.ActualCostCents,
		&p.EstimatedHours, &p.ActualHours,
		&p.StartDate, &p.TargetDate, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		return p, err
	}
	p.ID = uuid.MustParse(id)
	return p, nil
}

func (h *ProjectHandler) listMaterials(r *http.Request, projectID string) ([]domain.ProjectMaterial, error) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, project_id, name, quantity, unit, unit_cost_cents, purchase_url, notes, updated_at
		FROM project_materials WHERE project_id=? ORDER BY rowid ASC`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	materials := []domain.ProjectMaterial{}
	for rows.Next() {
		var m domain.ProjectMaterial
		var id, projectIDStr string
		if err := rows.Scan(&id, &projectIDStr, &m.Name, &m.Quantity, &m.Unit,
			&m.UnitCostCents, &m.PurchaseURL, &m.Notes, &m.UpdatedAt); err != nil {
			return nil, err
		}
		m.ID = uuid.MustParse(id)
		m.ProjectID = uuid.MustParse(projectIDStr)
		materials = append(materials, m)
	}
	return materials, nil
}

func (h *ProjectHandler) listLinks(r *http.Request, projectID string) ([]domain.ProjectLink, error) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, project_id, label, url, link_type, updated_at
		FROM project_links WHERE project_id=? ORDER BY rowid ASC`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	links := []domain.ProjectLink{}
	for rows.Next() {
		var l domain.ProjectLink
		var id, projectIDStr string
		if err := rows.Scan(&id, &projectIDStr, &l.Label, &l.URL, &l.LinkType, &l.UpdatedAt); err != nil {
			return nil, err
		}
		l.ID = uuid.MustParse(id)
		l.ProjectID = uuid.MustParse(projectIDStr)
		links = append(links, l)
	}
	return links, nil
}

func (h *ProjectHandler) listProjectMarkers(r *http.Request, projectID string) ([]domain.ProjectMarker, error) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, project_id, level_id, label, category, action, x_coordinate, y_coordinate, notes, updated_at
		FROM project_markers WHERE project_id=? ORDER BY rowid ASC`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	markers := []domain.ProjectMarker{}
	for rows.Next() {
		var m domain.ProjectMarker
		var id, projectIDStr, levelIDStr string
		if err := rows.Scan(&id, &projectIDStr, &levelIDStr, &m.Label, &m.Category, &m.Action,
			&m.XCoordinate, &m.YCoordinate, &m.Notes, &m.UpdatedAt); err != nil {
			return nil, err
		}
		m.ID = uuid.MustParse(id)
		m.ProjectID = uuid.MustParse(projectIDStr)
		m.LevelID = uuid.MustParse(levelIDStr)
		markers = append(markers, m)
	}
	return markers, nil
}

func (h *ProjectHandler) internalError(w http.ResponseWriter, op string, err error) {
	h.logger.Error("handler error", "op", op, "error", err)
	writeError(w, http.StatusInternalServerError, "internal server error")
}
