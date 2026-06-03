package database

import (
	"database/sql"
	"fmt"

	_ "modernc.org/sqlite"
)

// DB wraps the sql.DB connection for SQLite.
type DB struct {
	*sql.DB
}

// Open opens (or creates) the SQLite database at path and enables WAL mode.
func Open(path string) (*DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}

	// SQLite only supports one writer at a time; serialise through a single
	// connection so concurrent requests never race for the write lock.
	db.SetMaxOpenConns(1)

	if _, err := db.Exec("PRAGMA journal_mode=WAL"); err != nil {
		return nil, fmt.Errorf("enable WAL: %w", err)
	}
	if _, err := db.Exec("PRAGMA foreign_keys=ON"); err != nil {
		return nil, fmt.Errorf("enable foreign keys: %w", err)
	}

	return &DB{db}, nil
}

// Migrate runs schema migrations idempotently.
func Migrate(db *DB) error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS spatial_levels (
			id          TEXT PRIMARY KEY,
			name        TEXT NOT NULL,
			type        TEXT NOT NULL,
			order_index INTEGER NOT NULL DEFAULT 0,
			walls_json  TEXT NOT NULL DEFAULT '[]',
			created_by  TEXT NOT NULL DEFAULT '',
			updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS asset_markers (
			id           TEXT PRIMARY KEY,
			level_id     TEXT NOT NULL REFERENCES spatial_levels(id) ON DELETE CASCADE,
			label        TEXT NOT NULL,
			category     TEXT NOT NULL,
			x_coordinate REAL NOT NULL DEFAULT 0,
			y_coordinate REAL NOT NULL DEFAULT 0,
			notes        TEXT NOT NULL DEFAULT '',
			updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS rooms (
			id           TEXT PRIMARY KEY,
			level_id     TEXT NOT NULL REFERENCES spatial_levels(id) ON DELETE CASCADE,
			name         TEXT NOT NULL,
			x_coordinate REAL NOT NULL DEFAULT 0,
			y_coordinate REAL NOT NULL DEFAULT 0,
			updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS spatial_zones (
			id          TEXT PRIMARY KEY,
			level_id    TEXT NOT NULL REFERENCES spatial_levels(id) ON DELETE CASCADE,
			name        TEXT NOT NULL DEFAULT '',
			type        TEXT NOT NULL,
			points_json TEXT NOT NULL DEFAULT '[]',
			updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS sensor_telemetry (
			id           INTEGER PRIMARY KEY AUTOINCREMENT,
			marker_id    TEXT NOT NULL REFERENCES asset_markers(id) ON DELETE CASCADE,
			temperature  REAL NOT NULL DEFAULT 0,
			humidity     REAL NOT NULL DEFAULT 0,
			water_leaked INTEGER NOT NULL DEFAULT 0,
			timestamp    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS breaker_panels (
			id          TEXT PRIMARY KEY,
			marker_id   TEXT NOT NULL REFERENCES asset_markers(id) ON DELETE CASCADE,
			total_slots INTEGER NOT NULL DEFAULT 20,
			notes       TEXT NOT NULL DEFAULT '',
			updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS circuits (
			id           TEXT PRIMARY KEY,
			panel_id     TEXT NOT NULL REFERENCES breaker_panels(id) ON DELETE CASCADE,
			slot_number  INTEGER NOT NULL,
			label        TEXT NOT NULL DEFAULT '',
			amperage     INTEGER NOT NULL DEFAULT 15,
			breaker_type TEXT NOT NULL DEFAULT 'SINGLE',
			notes        TEXT NOT NULL DEFAULT '',
			updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS circuit_connections (
			id         TEXT PRIMARY KEY,
			circuit_id TEXT NOT NULL REFERENCES circuits(id) ON DELETE CASCADE,
			marker_id  TEXT NOT NULL REFERENCES asset_markers(id) ON DELETE CASCADE,
			notes      TEXT NOT NULL DEFAULT '',
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
	}

	for _, stmt := range statements {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("migrate: %w", err)
		}
	}

	// Additive column migrations — tolerate "duplicate column" errors on re-run
	_, _ = db.Exec(`ALTER TABLE spatial_levels ADD COLUMN map_config_json TEXT NOT NULL DEFAULT ''`)
	_, _ = db.Exec(`ALTER TABLE asset_markers ADD COLUMN room_id TEXT REFERENCES rooms(id) ON DELETE SET NULL`)

	// marker_events: timestamped maintenance log per asset marker
	_, _ = db.Exec(`CREATE TABLE IF NOT EXISTS marker_events (
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		marker_id  TEXT NOT NULL REFERENCES asset_markers(id) ON DELETE CASCADE,
		event_type TEXT NOT NULL DEFAULT 'NOTE',
		note       TEXT NOT NULL DEFAULT '',
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`)

	// projects and related tables
	_, _ = db.Exec(`CREATE TABLE IF NOT EXISTS projects (
		id                   TEXT PRIMARY KEY,
		level_id             TEXT NOT NULL DEFAULT '',
		name                 TEXT NOT NULL,
		status               TEXT NOT NULL DEFAULT 'PLANNING',
		description          TEXT NOT NULL DEFAULT '',
		estimated_cost_cents INTEGER NOT NULL DEFAULT 0,
		actual_cost_cents    INTEGER NOT NULL DEFAULT 0,
		estimated_hours      REAL NOT NULL DEFAULT 0,
		actual_hours         REAL NOT NULL DEFAULT 0,
		start_date           TEXT NOT NULL DEFAULT '',
		target_date          TEXT NOT NULL DEFAULT '',
		created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`)
	// migrate: add level_id to existing projects tables (no-op on new DBs)
	_, _ = db.Exec(`ALTER TABLE projects ADD COLUMN level_id TEXT NOT NULL DEFAULT ''`)
	_, _ = db.Exec(`CREATE TABLE IF NOT EXISTS project_materials (
		id              TEXT PRIMARY KEY,
		project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
		name            TEXT NOT NULL,
		quantity        REAL NOT NULL DEFAULT 1,
		unit            TEXT NOT NULL DEFAULT 'each',
		unit_cost_cents INTEGER NOT NULL DEFAULT 0,
		purchase_url    TEXT NOT NULL DEFAULT '',
		notes           TEXT NOT NULL DEFAULT '',
		updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`)
	_, _ = db.Exec(`CREATE TABLE IF NOT EXISTS project_links (
		id         TEXT PRIMARY KEY,
		project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
		label      TEXT NOT NULL,
		url        TEXT NOT NULL,
		link_type  TEXT NOT NULL DEFAULT 'REFERENCE',
		updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`)
	_, _ = db.Exec(`CREATE TABLE IF NOT EXISTS project_markers (
		id           TEXT PRIMARY KEY,
		project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
		level_id     TEXT NOT NULL REFERENCES spatial_levels(id) ON DELETE CASCADE,
		label        TEXT NOT NULL,
		category     TEXT NOT NULL,
		action       TEXT NOT NULL DEFAULT 'ADD',
		x_coordinate REAL NOT NULL DEFAULT 0,
		y_coordinate REAL NOT NULL DEFAULT 0,
		notes        TEXT NOT NULL DEFAULT '',
		updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`)

	return nil
}

// Ping checks database reachability.
func (db *DB) Ping() error {
	return db.DB.Ping()
}
