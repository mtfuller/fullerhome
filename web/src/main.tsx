import { StrictMode, useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { HomeMapCanvas, type EditMode, type Selection, type GhostLevel } from './HomeMapCanvas'
import type { HomeLevel, AssetMarker, Room, Zone, WallSegment, MarkerCategory, ZoneType, LevelType, HomeMapState, Point, MapConfig, GridUnit, BreakerPanel, Circuit, CircuitConnection, MarkerEvent, EventType, Project, ProjectMarker, ProjectMarkerAction } from './types'
import {
  PALETTE, LEVEL_TYPE_LABELS, LEVEL_TYPE_ORDER, MARKER_CATEGORY_LABELS, MARKER_CATEGORY_COLOURS,
  ZONE_TYPE_LABELS, ZONE_TYPE_COLOURS, GRID_UNIT_LABELS, EVENT_TYPE_LABELS, EVENT_TYPE_COLOURS,
  PROJECT_STATUS_LABELS, PROJECT_STATUS_BG, PROJECT_STATUS_COLOURS,
  PROJECT_MARKER_ACTION_LABELS, PROJECT_MARKER_ACTION_COLOURS,
  parseWalls, newId,
} from './types'

// ─── API helpers ────────────────────────────────────────────────────────────

const api = {
  async createLevel(name: string, type: string): Promise<HomeLevel> {
    const r = await fetch('/api/v1/levels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type, created_by: 'user' }),
    })
    return r.json()
  },
  async updateLevel(id: string, name: string, type: string, wallsJson: string, mapConfigJson = ''): Promise<HomeLevel> {
    const r = await fetch(`/api/v1/levels/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type, walls_json: wallsJson, map_config_json: mapConfigJson }),
    })
    return r.json()
  },
  async deleteLevel(id: string) {
    await fetch(`/api/v1/levels/${id}`, { method: 'DELETE' })
  },
  async createMarker(levelId: string, label: string, category: string, x: number, y: number, notes: string, roomId: string | null = null): Promise<AssetMarker> {
    const r = await fetch(`/api/v1/levels/${levelId}/markers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, category, x_coordinate: x, y_coordinate: y, notes, room_id: roomId ?? '' }),
    })
    return r.json()
  },
  async updateMarker(levelId: string, id: string, label: string, category: string, x: number, y: number, notes: string, roomId: string | null = null): Promise<AssetMarker> {
    const r = await fetch(`/api/v1/levels/${levelId}/markers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, category, x_coordinate: x, y_coordinate: y, notes, room_id: roomId ?? '' }),
    })
    return r.json()
  },
  async deleteMarker(levelId: string, id: string) {
    await fetch(`/api/v1/levels/${levelId}/markers/${id}`, { method: 'DELETE' })
  },
  async createRoom(levelId: string, name: string, x: number, y: number): Promise<Room> {
    const r = await fetch(`/api/v1/levels/${levelId}/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, x_coordinate: x, y_coordinate: y }),
    })
    return r.json()
  },
  async updateRoom(levelId: string, id: string, name: string, x: number, y: number): Promise<Room> {
    const r = await fetch(`/api/v1/levels/${levelId}/rooms/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, x_coordinate: x, y_coordinate: y }),
    })
    return r.json()
  },
  async deleteRoom(levelId: string, id: string) {
    await fetch(`/api/v1/levels/${levelId}/rooms/${id}`, { method: 'DELETE' })
  },
  async createZone(levelId: string, name: string, type: string, pointsJson: string): Promise<Zone> {
    const r = await fetch(`/api/v1/levels/${levelId}/zones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type, points_json: pointsJson }),
    })
    return r.json()
  },
  async updateZone(levelId: string, id: string, name: string, type: string, pointsJson: string): Promise<Zone> {
    const r = await fetch(`/api/v1/levels/${levelId}/zones/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type, points_json: pointsJson }),
    })
    return r.json()
  },
  async deleteZone(levelId: string, id: string) {
    await fetch(`/api/v1/levels/${levelId}/zones/${id}`, { method: 'DELETE' })
  },
}

const projectApi = {
  async list(): Promise<Project[]> {
    const r = await fetch('/api/v1/projects')
    return r.json()
  },
  async listMarkers(projectId: string): Promise<ProjectMarker[]> {
    const r = await fetch(`/api/v1/projects/${projectId}/markers`)
    return r.json()
  },
  async createMarker(projectId: string, levelId: string, label: string, category: MarkerCategory, action: ProjectMarkerAction, x: number, y: number, notes: string): Promise<ProjectMarker> {
    const r = await fetch(`/api/v1/projects/${projectId}/markers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level_id: levelId, label, category, action, x_coordinate: x, y_coordinate: y, notes }),
    })
    return r.json()
  },
  async updateMarker(id: string, label: string, category: MarkerCategory, action: ProjectMarkerAction, x: number, y: number, notes: string): Promise<ProjectMarker> {
    const r = await fetch(`/api/v1/project-markers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, category, action, x_coordinate: x, y_coordinate: y, notes }),
    })
    return r.json()
  },
  async deleteMarker(id: string) {
    await fetch(`/api/v1/project-markers/${id}`, { method: 'DELETE' })
  },
}

// ─── Dialog ────────────────────────────────────────────────────────────────────

interface SelectOption { value: string; label: string; disabled?: boolean }

interface DialogField {
  label: string
  key: string
  type?: 'text' | 'select'
  value: string
  options?: SelectOption[]
}

interface DialogProps {
  title: string
  fields: DialogField[]
  onConfirm: (values: Record<string, string>) => void
  onCancel: () => void
}

function Dialog({ title, fields, onConfirm, onCancel }: DialogProps) {
  const [vals, setVals] = useState<Record<string, string>>(
    Object.fromEntries(fields.map(f => [f.key, f.value]))
  )
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
    }} onClick={e => e.target === e.currentTarget && onCancel()}>
      <div style={{
        background: '#fff', borderRadius: 8, padding: '1.5rem',
        minWidth: 320, boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
        fontFamily: 'sans-serif',
      }}>
        <h3 style={{ color: PALETTE.sage, marginBottom: '1rem', fontFamily: 'Georgia, serif' }}>{title}</h3>
        {fields.map(f => (
          <div key={f.key} style={{ marginBottom: '0.75rem' }}>
            <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 4 }}>{f.label}</label>
            {f.type === 'select' ? (
              <select
                value={vals[f.key]}
                onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))}
                style={{ width: '100%', padding: '0.4rem 0.6rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontSize: 14, outline: 'none', fontFamily: 'sans-serif' }}
              >
                {f.options?.map(opt => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>{opt.label}</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={vals[f.key]}
                autoFocus={f === fields[0]}
                onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && onConfirm(vals)}
                style={{
                  width: '100%', padding: '0.4rem 0.6rem', border: `1px solid ${PALETTE.border}`,
                  borderRadius: 4, fontSize: 14, outline: 'none',
                }}
              />
            )}
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button onClick={onCancel} style={btnStyle('ghost')}>Cancel</button>
          <button onClick={() => onConfirm(vals)} style={btnStyle('primary')}>Confirm</button>
        </div>
      </div>
    </div>
  )
}

function btnStyle(variant: 'primary' | 'ghost' | 'danger' | 'tool' | 'tool-active'): React.CSSProperties {
  const base: React.CSSProperties = {
    padding: '0.35rem 0.8rem', borderRadius: 4, cursor: 'pointer',
    fontSize: 12, fontFamily: 'sans-serif', border: 'none', transition: 'background 0.1s',
  }
  if (variant === 'primary') return { ...base, background: PALETTE.sage, color: '#fff' }
  if (variant === 'ghost') return { ...base, background: 'transparent', color: PALETTE.text, border: `1px solid ${PALETTE.border}` }
  if (variant === 'danger') return { ...base, background: '#fee2e2', color: '#dc2626' }
  if (variant === 'tool') return { ...base, background: PALETTE.bg, color: PALETTE.text, border: `1px solid ${PALETTE.border}` }
  if (variant === 'tool-active') return { ...base, background: PALETTE.sage, color: '#fff', border: `1px solid ${PALETTE.sage}` }
  return base
}

function AutoSaveStatus({ saving, savePending, saveError, lastSavedAt, onRetry }: {
  saving: boolean; savePending: boolean; saveError: string | null; lastSavedAt: Date | null; onRetry: () => void
}) {
  const base: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'sans-serif' }
  if (saving || savePending) return <span style={{ ...base, color: '#999' }}>Saving…</span>
  if (saveError) return (
    <span style={{ ...base, color: '#dc2626' }}>
      Save failed
      <button onClick={onRetry} style={{ ...btnStyle('ghost'), padding: '0.1rem 0.4rem', fontSize: 10 }}>Retry</button>
    </span>
  )
  if (lastSavedAt) return <span style={{ ...base, color: '#aaa' }}>✓ Saved</span>
  return null
}

// ─── Level type options (enforces single ground floor) ────────────────────────

const ALL_LEVEL_TYPES = Object.keys(LEVEL_TYPE_LABELS) as (keyof typeof LEVEL_TYPE_LABELS)[]

function levelTypeOptions(existingLevels: HomeLevel[], excludeLevelId?: string): SelectOption[] {
  const hasGround = existingLevels.some(l => l.type === 'GROUND' && l.id !== excludeLevelId)
  return ALL_LEVEL_TYPES.map(t => ({
    value: t,
    label: LEVEL_TYPE_LABELS[t],
    disabled: t === 'GROUND' && hasGround,
  }))
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function nearestRoom(x: number, y: number, rooms: Room[]): Room | null {
  if (rooms.length === 0) return null
  let nearest: Room | null = null
  let minDist = Infinity
  for (const r of rooms) {
    const d = Math.hypot(x - r.x_coordinate, y - r.y_coordinate)
    if (d < minDist) { minDist = d; nearest = r }
  }
  return nearest
}

const EXTERIOR_ZONE_LEVEL_TYPES: LevelType[] = ['GROUND', 'YARD']
const EXTERIOR_ZONE_TYPES: ZoneType[] = ['GRASS', 'DRIVEWAY', 'FLOWER_BED', 'PATIO', 'DECK', 'GARDEN', 'POOL', 'SIDEWALK', 'PARKING']
const INTERIOR_ZONE_TYPES: ZoneType[] = ['COUNTERTOP', 'FURNITURE_AREA', 'CLOSET', 'BATHROOM', 'KITCHEN_AREA', 'STAIRCASE', 'CUSTOM']
const ZONE_LEVEL_TYPES: LevelType[] = ['GROUND', 'YARD', 'GARAGE', 'BASEMENT', 'FLOOR_1', 'FLOOR_2', 'FLOOR_3', 'ATTIC']

// ─── Main App ─────────────────────────────────────────────────────────────────

type LevelState = { walls: WallSegment[]; markers: AssetMarker[]; rooms: Room[]; zones: Zone[] }

function App({ initialState }: { initialState: HomeMapState }) {
  const [levels, setLevels] = useState<HomeLevel[]>(initialState.levels)
  const [activeLevelId, setActiveLevelId] = useState<string | null>(initialState.levels[0]?.id ?? null)

  const [allMarkers, setAllMarkers] = useState<AssetMarker[]>(initialState.markers ?? [])
  const [allRooms, setAllRooms] = useState<Room[]>(initialState.rooms ?? [])
  const [allZones, setAllZones] = useState<Zone[]>(initialState.zones ?? [])
  const [allWalls, setAllWalls] = useState<Record<string, WallSegment[]>>(() => {
    const m: Record<string, WallSegment[]> = {}
    for (const lvl of initialState.levels) m[lvl.id] = parseWalls(lvl.walls_json)
    return m
  })

  const activeLevel = levels.find(l => l.id === activeLevelId) ?? null
  const walls = activeLevelId ? (allWalls[activeLevelId] ?? []) : []
  const markers = allMarkers.filter(m => m.level_id === activeLevelId)
  const rooms = allRooms.filter(r => r.level_id === activeLevelId)
  const zones = allZones.filter(z => z.level_id === activeLevelId)

  const canUseZones = activeLevel ? (ZONE_LEVEL_TYPES as string[]).includes(activeLevel.type) : false
  const isExteriorLevel = activeLevel ? (EXTERIOR_ZONE_LEVEL_TYPES as string[]).includes(activeLevel.type) : true
  const availableZoneTypes: ZoneType[] = isExteriorLevel ? EXTERIOR_ZONE_TYPES : INTERIOR_ZONE_TYPES

  // Ghost levels: all other levels' data
  const ghostLevels: GhostLevel[] = levels
    .filter(l => l.id !== activeLevelId)
    .map(l => ({
      walls: allWalls[l.id] ?? [],
      markers: allMarkers.filter(m => m.level_id === l.id),
      rooms: allRooms.filter(r => r.level_id === l.id),
      zones: allZones.filter(z => z.level_id === l.id),
    }))

  // Undo/redo
  const [history, setHistory] = useState<LevelState[]>([])
  const [future, setFuture] = useState<LevelState[]>([])

  function snapshot(): LevelState { return { walls: [...walls], markers: [...markers], rooms: [...rooms], zones: [...zones] } }

  function pushHistory() {
    setHistory(h => [...h.slice(-29), snapshot()])
    setFuture([])
  }

  // Edit state
  const [mode, setMode] = useState<EditMode>('select')
  const [selectedCategory, setSelectedCategory] = useState<MarkerCategory>('OUTLET')
  const [selectedZoneType, setSelectedZoneType] = useState<ZoneType>('GRASS')
  const [selection, setSelection] = useState<Selection>({ kind: 'none' })

  // Dialogs
  const [markerDialog, setMarkerDialog] = useState<{ x: number; y: number } | null>(null)
  const [roomDialog, setRoomDialog] = useState<{ x: number; y: number } | null>(null)
  const [zoneDialog, setZoneDialog] = useState<{ points: Point[]; type: ZoneType } | null>(null)
  const [addLevelDialog, setAddLevelDialog] = useState(false)
  const [renameLevelDialog, setRenameLevelDialog] = useState(false)

  // Map background state (satellite tiles per level)
  const [mapConfigs, setMapConfigs] = useState<Record<string, MapConfig | null>>(() => {
    const m: Record<string, MapConfig | null> = {}
    for (const lvl of initialState.levels) {
      try { m[lvl.id] = lvl.map_config_json ? JSON.parse(lvl.map_config_json) : null } catch { m[lvl.id] = null }
    }
    return m
  })
  const [showMapPanel, setShowMapPanel] = useState(false)
  const [mapAddress, setMapAddress] = useState('')
  const [mapZoom, setMapZoom] = useState(18)
  const [mapOpacity, setMapOpacity] = useState(0.6)
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState<string | null>(null)

  // Grid unit
  const [gridUnit, setGridUnit] = useState<GridUnit>('none')

  // Circuit overlay (manual panel)
  const [showCircuitPanel, setShowCircuitPanel] = useState(false)
  const [circuitPanels, setCircuitPanels] = useState<BreakerPanel[]>([])
  const [circuitCircuits, setCircuitCircuits] = useState<Circuit[]>([])
  const [circuitConnections, setCircuitConnections] = useState<CircuitConnection[]>([])
  const [selectedOverlayPanelId, setSelectedOverlayPanelId] = useState<string | null>(null)
  const [selectedOverlayCircuitId, setSelectedOverlayCircuitId] = useState<string | null>(null)
  const [circuitPanelsLoading, setCircuitPanelsLoading] = useState(false)

  // Auto circuit overlay (from selected marker)
  interface MarkerCircuitPeers { peerIds: string[]; panelMarkerId: string; label: string }
  const [markerCircuitPeers, setMarkerCircuitPeers] = useState<MarkerCircuitPeers | null>(null)

  // Search
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)

  // Projects
  const [allProjects, setAllProjects] = useState<Project[]>([])
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)
  const [allProjectMarkers, setAllProjectMarkers] = useState<ProjectMarker[]>([])
  const [selectedAction, setSelectedAction] = useState<ProjectMarkerAction>('ADD')
  const [planMarkerDialog, setPlanMarkerDialog] = useState<{ x: number; y: number } | null>(null)

  const activeProject = allProjects.find(p => p.id === activeProjectId) ?? null
  const projectMarkersForLevel = allProjectMarkers.filter(pm => pm.level_id === activeLevelId)

  // Load projects on mount; activate project + level from URL ?project=id&level=id
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const urlProject = params.get('project')
    const urlLevel = params.get('level')
    if (urlLevel) setActiveLevelId(urlLevel)
    if (urlProject) {
      setActiveProjectId(urlProject)
      setMode('plan')
    }
    projectApi.list().then(projects => {
      setAllProjects(projects)
      // if a project was set from URL but no explicit level param, switch to project's level
      if (urlProject && !urlLevel) {
        const proj = projects.find(p => p.id === urlProject)
        if (proj?.level_id) setActiveLevelId(proj.level_id)
      }
    }).catch(console.error)
  }, []) // eslint-disable-line

  // When active project changes, load its markers
  useEffect(() => {
    if (!activeProjectId) { setAllProjectMarkers([]); return }
    projectApi.listMarkers(activeProjectId).then(setAllProjectMarkers).catch(console.error)
  }, [activeProjectId]) // eslint-disable-line

  // When entering plan mode without an active project, fall back to select
  useEffect(() => {
    if (mode === 'plan' && !activeProjectId) setMode('select')
  }, [mode, activeProjectId])

  // Keep panel fields in sync with the active level's config
  useEffect(() => {
    if (!activeLevelId) return
    const cfg = mapConfigs[activeLevelId]
    if (cfg) { setMapZoom(cfg.zoom); setMapOpacity(cfg.opacity) }
  }, [activeLevelId]) // eslint-disable-line

  // Reset zone mode when switching to a level that doesn't support zones
  useEffect(() => {
    if (mode === 'zone' && !canUseZones) setMode('select')
  }, [canUseZones]) // eslint-disable-line

  // Reset selectedZoneType when switching levels so it matches the available zone category
  useEffect(() => {
    if (!activeLevel) return
    const types = (EXTERIOR_ZONE_LEVEL_TYPES as string[]).includes(activeLevel.type) ? EXTERIOR_ZONE_TYPES : INTERIOR_ZONE_TYPES
    if (!(types as string[]).includes(selectedZoneType)) {
      setSelectedZoneType(types[0])
    }
  }, [activeLevelId]) // eslint-disable-line

  // Load breaker panels when circuit overlay opens
  useEffect(() => {
    if (!showCircuitPanel) return
    setCircuitPanelsLoading(true)
    fetch('/api/v1/breaker-panels')
      .then(r => r.json())
      .then((data: BreakerPanel[]) => {
        setCircuitPanels(data)
        if (data.length > 0 && !selectedOverlayPanelId) setSelectedOverlayPanelId(data[0].id)
      })
      .catch(console.error)
      .finally(() => setCircuitPanelsLoading(false))
  }, [showCircuitPanel]) // eslint-disable-line

  // Load circuits when panel selection changes
  useEffect(() => {
    if (!selectedOverlayPanelId) { setCircuitCircuits([]); setSelectedOverlayCircuitId(null); return }
    fetch(`/api/v1/breaker-panels/${selectedOverlayPanelId}/circuits`)
      .then(r => r.json())
      .then((data: Circuit[]) => {
        setCircuitCircuits(data)
        setSelectedOverlayCircuitId(data.length > 0 ? data[0].id : null)
      })
      .catch(console.error)
  }, [selectedOverlayPanelId])

  // Load connections when circuit selection changes
  useEffect(() => {
    if (!selectedOverlayCircuitId) { setCircuitConnections([]); return }
    fetch(`/api/v1/circuits/${selectedOverlayCircuitId}/connections`)
      .then(r => r.json())
      .then(setCircuitConnections)
      .catch(console.error)
  }, [selectedOverlayCircuitId])

  // Auto-highlight circuit peers when an electrical marker is selected
  const selectedMarkerId = selection.kind === 'marker' ? (selection.markerId ?? null) : null
  useEffect(() => {
    if (!selectedMarkerId) { setMarkerCircuitPeers(null); return }
    const marker = allMarkers.find(m => m.id === selectedMarkerId)
    const electricalCats: MarkerCategory[] = ['OUTLET', 'SWITCH', 'APPLIANCE', 'LIGHTING', 'BREAKER']
    if (!marker || !electricalCats.includes(marker.category)) { setMarkerCircuitPeers(null); return }
    fetch(`/api/v1/markers/${selectedMarkerId}/circuit-peers`)
      .then(r => r.json())
      .then((data: { circuits: Array<{ circuit_id: string; circuit_label: string; slot_number: number; panel_marker_id: string; peer_marker_ids: string[] }> }) => {
        if (!data.circuits || data.circuits.length === 0) { setMarkerCircuitPeers(null); return }
        const peerIds = [...new Set(data.circuits.flatMap(c => c.peer_marker_ids ?? []))]
        const panelMarkerId = data.circuits[0].panel_marker_id
        const label = data.circuits.map(c => `${c.circuit_label} · Slot ${c.slot_number}`).join(', ')
        setMarkerCircuitPeers({ peerIds, panelMarkerId, label })
      })
      .catch(() => setMarkerCircuitPeers(null))
  }, [selectedMarkerId]) // eslint-disable-line

  // Save state
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savePending, setSavePending] = useState(false)
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingSaveRef = useRef(false)
  const latestSaveDataRef = useRef({ levelId: activeLevelId, level: activeLevel, walls: allWalls, configs: mapConfigs })
  // Update ref every render so save callbacks always use the latest state
  latestSaveDataRef.current = { levelId: activeLevelId, level: activeLevel, walls: allWalls, configs: mapConfigs }

  function scheduleAutoSave() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    pendingSaveRef.current = true
    setSavePending(true)
    saveTimerRef.current = setTimeout(() => {
      pendingSaveRef.current = false
      saveActiveLevel()
    }, 800)
  }

  async function saveActiveLevel() {
    const { levelId, level, walls, configs } = latestSaveDataRef.current
    if (!level || !levelId) return
    setSavePending(false)
    setSaving(true)
    setSaveError(null)
    try {
      const wallsJson = JSON.stringify(walls[levelId] ?? [])
      const cfg = configs[levelId]
      const mapConfigJson = cfg ? JSON.stringify(cfg) : ''
      await api.updateLevel(levelId, level.name, level.type, wallsJson, mapConfigJson)
      setLastSavedAt(new Date())
    } catch (_err) {
      setSaveError('Save failed')
    } finally {
      setSaving(false)
    }
  }

  // Flush any pending debounced save before the user navigates away
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!pendingSaveRef.current) return
      clearTimeout(saveTimerRef.current!)
      pendingSaveRef.current = false
      const { levelId, level, walls, configs } = latestSaveDataRef.current
      if (!level || !levelId) return
      const wallsJson = JSON.stringify(walls[levelId] ?? [])
      const cfg = configs[levelId]
      const mapConfigJson = cfg ? JSON.stringify(cfg) : ''
      fetch(`/api/v1/levels/${levelId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: level.name, type: level.type, walls_json: wallsJson, map_config_json: mapConfigJson }),
        keepalive: true,
      })
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [])

  // Wall mutations
  const handleWallsChange = useCallback((newWalls: WallSegment[]) => {
    if (!activeLevelId) return
    pushHistory()
    setAllWalls(prev => ({ ...prev, [activeLevelId]: newWalls }))
    scheduleAutoSave()
  }, [activeLevelId])

  // Marker mutations
  const handleMarkerPlace = useCallback((x: number, y: number) => {
    setMarkerDialog({ x, y })
    setMode('select')
  }, [])

  const handleMarkerMove = useCallback((id: string, x: number, y: number) => {
    setAllMarkers(prev => prev.map(m => m.id !== id ? m : { ...m, x_coordinate: x, y_coordinate: y }))
  }, [])

  const handleMarkerDelete = useCallback((id: string) => {
    if (!activeLevelId) return
    pushHistory()
    setAllMarkers(prev => prev.filter(m => m.id !== id))
    api.deleteMarker(activeLevelId, id).catch(() => setSaveError('Delete failed'))
  }, [activeLevelId, allMarkers])

  const handleMarkerSaveMove = useCallback(async (id: string, x: number, y: number) => {
    if (!activeLevelId) return
    const marker = allMarkers.find(m => m.id === id)
    if (!marker) return
    let roomId = marker.room_id ?? null
    if (marker.category === 'OUTLET' || marker.category === 'SWITCH') {
      const nr = nearestRoom(x, y, rooms)
      roomId = nr?.id ?? null
    }
    try {
      const updated = await api.updateMarker(activeLevelId, id, marker.label, String(marker.category), x, y, marker.notes, roomId)
      if (roomId !== marker.room_id) {
        setAllMarkers(prev => prev.map(m => m.id === updated.id ? updated : m))
      }
    } catch { setSaveError('Save failed') }
  }, [activeLevelId, allMarkers, rooms])

  // Room mutations
  const handleRoomPlace = useCallback((x: number, y: number) => {
    setRoomDialog({ x, y })
    setMode('select')
  }, [])

  const handleRoomMove = useCallback((id: string, x: number, y: number) => {
    setAllRooms(prev => prev.map(r => r.id !== id ? r : { ...r, x_coordinate: x, y_coordinate: y }))
  }, [])

  const handleRoomDelete = useCallback((id: string) => {
    if (!activeLevelId) return
    pushHistory()
    setAllRooms(prev => prev.filter(r => r.id !== id))
    api.deleteRoom(activeLevelId, id).catch(() => setSaveError('Delete failed'))
  }, [activeLevelId])

  // Map background
  async function handleGeocode() {
    if (!mapAddress.trim() || !activeLevelId) return
    setGeocoding(true)
    setGeocodeError(null)
    try {
      const r = await fetch(`/api/v1/geocode?q=${encodeURIComponent(mapAddress.trim())}`)
      if (!r.ok) { setGeocodeError('Address not found'); return }
      const { lat, lon } = await r.json()
      const cfg: MapConfig = { lat, lon, zoom: mapZoom, opacity: mapOpacity }
      setMapConfigs(prev => ({ ...prev, [activeLevelId]: cfg }))
      scheduleAutoSave()
    } catch { setGeocodeError('Geocoding failed') } finally { setGeocoding(false) }
  }

  function handleClearMapBg() {
    if (!activeLevelId) return
    setMapConfigs(prev => ({ ...prev, [activeLevelId]: null }))
    scheduleAutoSave()
  }

  function handleMapConfigChange(partial: Partial<MapConfig>) {
    if (!activeLevelId) return
    setMapConfigs(prev => {
      const existing = prev[activeLevelId] ?? { lat: 0, lon: 0, zoom: mapZoom, opacity: mapOpacity }
      return { ...prev, [activeLevelId]: { ...existing, ...partial } }
    })
    scheduleAutoSave()
  }

  // Zone mutations
  const handleZoneCreate = useCallback((points: Point[], type: ZoneType, name: string) => {
    if (!activeLevelId) return
    if (name === '') {
      // Show dialog to name the zone
      setZoneDialog({ points, type })
      setMode('select')
      return
    }
    const pointsJson = JSON.stringify(points)
    api.createZone(activeLevelId, name, type, pointsJson)
      .then(z => setAllZones(prev => [...prev, z]))
      .catch(() => setSaveError('Save failed'))
  }, [activeLevelId])

  const handleZoneDelete = useCallback((id: string) => {
    if (!activeLevelId) return
    const zone = allZones.find(z => z.id === id)
    if (!zone) return
    setAllZones(prev => prev.filter(z => z.id !== id))
    api.deleteZone(activeLevelId, id).catch(() => setSaveError('Delete failed'))
  }, [activeLevelId, allZones])

  // Project marker mutations
  const handleProjectMarkerPlace = useCallback((x: number, y: number) => {
    setPlanMarkerDialog({ x, y })
    setMode('select')
  }, [])

  const handleProjectMarkerMove = useCallback((id: string, x: number, y: number) => {
    setAllProjectMarkers(prev => prev.map(pm => pm.id !== id ? pm : { ...pm, x_coordinate: x, y_coordinate: y }))
  }, [])

  const handleProjectMarkerSaveMove = useCallback(async (id: string, x: number, y: number) => {
    const pm = allProjectMarkers.find(m => m.id === id)
    if (!pm) return
    try {
      await projectApi.updateMarker(pm.id, pm.label, pm.category, pm.action, x, y, pm.notes)
    } catch { setSaveError('Save failed') }
  }, [allProjectMarkers])

  const handleProjectMarkerDelete = useCallback((id: string) => {
    setAllProjectMarkers(prev => prev.filter(pm => pm.id !== id))
    projectApi.deleteMarker(id).catch(() => setSaveError('Delete failed'))
  }, [])

  // Save marker/room/project-marker moves on mouse-up
  useEffect(() => {
    const up = (_e: MouseEvent) => {
      if (!activeLevelId) return
      const sel = selection
      if (sel.kind === 'marker' && sel.markerId) {
        const m = allMarkers.find(x => x.id === sel.markerId)
        if (m) handleMarkerSaveMove(m.id, m.x_coordinate, m.y_coordinate)
      }
      if (sel.kind === 'room' && sel.roomId) {
        const room = allRooms.find(r => r.id === sel.roomId)
        if (room) {
          api.updateRoom(activeLevelId, room.id, room.name, room.x_coordinate, room.y_coordinate).catch(() => setSaveError('Save failed'))
        }
      }
      if (sel.kind === 'project_marker' && sel.projectMarkerId) {
        const pm = allProjectMarkers.find(m => m.id === sel.projectMarkerId)
        if (pm) handleProjectMarkerSaveMove(pm.id, pm.x_coordinate, pm.y_coordinate)
      }
    }
    window.addEventListener('mouseup', up)
    return () => window.removeEventListener('mouseup', up)
  }, [activeLevelId, selection, allMarkers, allRooms, allProjectMarkers, handleMarkerSaveMove, handleProjectMarkerSaveMove])

  // Undo/redo
  function undo() {
    if (history.length === 0 || !activeLevelId) return
    const prev = history[history.length - 1]
    setFuture(f => [snapshot(), ...f])
    setHistory(h => h.slice(0, -1))
    setAllWalls(w => ({ ...w, [activeLevelId]: prev.walls }))
    setAllMarkers(ms => [...ms.filter(m => m.level_id !== activeLevelId), ...prev.markers])
    setAllRooms(rs => [...rs.filter(r => r.level_id !== activeLevelId), ...prev.rooms])
    setAllZones(zs => [...zs.filter(z => z.level_id !== activeLevelId), ...prev.zones])
    scheduleAutoSave()
  }

  function redo() {
    if (future.length === 0 || !activeLevelId) return
    const next = future[0]
    setHistory(h => [...h, snapshot()])
    setFuture(f => f.slice(1))
    setAllWalls(w => ({ ...w, [activeLevelId]: next.walls }))
    setAllMarkers(ms => [...ms.filter(m => m.level_id !== activeLevelId), ...next.markers])
    setAllRooms(rs => [...rs.filter(r => r.level_id !== activeLevelId), ...next.rooms])
    setAllZones(zs => [...zs.filter(z => z.level_id !== activeLevelId), ...next.zones])
    scheduleAutoSave()
  }

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') { e.preventDefault(); undo() }
        if (e.key === 'y' || (e.shiftKey && e.key === 'z')) { e.preventDefault(); redo() }
        if (e.key === 's') { e.preventDefault(); saveActiveLevel() }
      }
      if (e.key === 's') setMode('select')
      // block base-edit shortcuts when a project overlay is active
      if (!activeProjectId) {
        if (e.key === 'd') setMode('draw')
        if (e.key === 'r') setMode('room')
        if (e.key === 'm') setMode('marker')
        if (e.key === 'z' && !e.ctrlKey && !e.metaKey) setMode('zone')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeProjectId]) // eslint-disable-line

  const selectedMarker = selection.kind === 'marker' ? allMarkers.find(m => m.id === selection.markerId) ?? null : null
  const selectedRoom = selection.kind === 'room' ? allRooms.find(r => r.id === selection.roomId) ?? null : null
  const selectedZone = selection.kind === 'zone' ? allZones.find(z => z.id === selection.zoneId) ?? null : null

  // Circuit overlay derived values — manual panel takes priority over auto-highlight
  // Include the selected marker itself so it gets a glow ring even when it's the only
  // connection on the circuit (e.g. panel is on a different floor with no other outlets).
  const circuitOverlayIds = useMemo(() => {
    if (showCircuitPanel) return circuitConnections.map(c => c.marker_id)
    if (!markerCircuitPeers) return []
    const ids = new Set(markerCircuitPeers.peerIds)
    if (selectedMarkerId) ids.add(selectedMarkerId)
    return [...ids]
  }, [showCircuitPanel, circuitConnections, markerCircuitPeers, selectedMarkerId])
  const circuitPanelMarkerId = useMemo(() => {
    if (showCircuitPanel) {
      const panel = circuitPanels.find(p => p.id === selectedOverlayPanelId)
      return panel?.marker_id ?? null
    }
    return markerCircuitPeers?.panelMarkerId ?? null
  }, [showCircuitPanel, circuitPanels, selectedOverlayPanelId, markerCircuitPeers])

  // Search results
  interface SearchResult { kind: 'marker' | 'room' | 'zone'; id: string; label: string; levelId: string; levelName: string }
  const searchResults = useMemo((): SearchResult[] => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const levelName = (id: string) => {
      const lvl = levels.find(l => l.id === id)
      return lvl ? (LEVEL_TYPE_LABELS[lvl.type] ?? lvl.type) : '?'
    }
    const results: SearchResult[] = []
    allMarkers.forEach(m => {
      if (m.label.toLowerCase().includes(q) || m.notes.toLowerCase().includes(q))
        results.push({ kind: 'marker', id: m.id, label: m.label, levelId: m.level_id, levelName: levelName(m.level_id) })
    })
    allRooms.forEach(r => {
      if (r.name.toLowerCase().includes(q))
        results.push({ kind: 'room', id: r.id, label: r.name, levelId: r.level_id, levelName: levelName(r.level_id) })
    })
    allZones.forEach(z => {
      if (z.name.toLowerCase().includes(q))
        results.push({ kind: 'zone', id: z.id, label: z.name, levelId: z.level_id, levelName: levelName(z.level_id) })
    })
    return results.slice(0, 20)
  }, [searchQuery, allMarkers, allRooms, allZones, levels])

  function handleSearchResultClick(result: SearchResult) {
    setActiveLevelId(result.levelId)
    setSearchQuery('')
    setSearchFocused(false)
    if (result.kind === 'marker') setSelection({ kind: 'marker', markerId: result.id })
    else if (result.kind === 'room') setSelection({ kind: 'room', roomId: result.id })
    else if (result.kind === 'zone') setSelection({ kind: 'zone', zoneId: result.id })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: PALETTE.bg }}>
      {/* Toolbar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6, padding: '0 1rem',
        height: 44, background: '#fff', borderBottom: `1px solid ${PALETTE.border}`,
        flexShrink: 0, flexWrap: 'wrap',
      }}>
        <span style={{ fontFamily: 'sans-serif', fontSize: 11, color: '#999', marginRight: 4 }}>MODE</span>
        <button onClick={() => setMode('select')} title="Select (S)" style={btnStyle(mode === 'select' ? 'tool-active' : 'tool')}>Select</button>
        {mode !== 'plan' && (
          <>
            <button onClick={() => setMode('draw')} title="Draw Walls (D)" style={btnStyle(mode === 'draw' ? 'tool-active' : 'tool')}>Draw Walls</button>
            {canUseZones && <button onClick={() => setMode('zone')} title="Draw Zone (Z)" style={btnStyle(mode === 'zone' ? 'tool-active' : 'tool')}>Draw Zone</button>}
            <button onClick={() => setMode('room')} title="Room Label (R)" style={btnStyle(mode === 'room' ? 'tool-active' : 'tool')}>Room Label</button>
            <button onClick={() => setMode('marker')} title="Place Marker (M)" style={btnStyle(mode === 'marker' ? 'tool-active' : 'tool')}>Place Marker</button>
          </>
        )}
        {activeProject && (
          <button
            onClick={() => setMode(mode === 'plan' ? 'select' : 'plan')}
            title={`Plan Mode — ${activeProject.name}`}
            style={btnStyle(mode === 'plan' ? 'tool-active' : 'tool')}
          >
            Plan
          </button>
        )}

        {mode === 'marker' && (
          <>
            <div style={{ width: 1, height: 24, background: PALETTE.border, margin: '0 4px' }} />
            <span style={{ fontFamily: 'sans-serif', fontSize: 11, color: '#999' }}>TYPE</span>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value as MarkerCategory)}
              style={{ fontSize: 12, padding: '0.2rem 0.4rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontFamily: 'sans-serif' }}
            >
              {(Object.keys(MARKER_CATEGORY_LABELS) as MarkerCategory[]).map(c => (
                <option key={c} value={c}>{MARKER_CATEGORY_LABELS[c]}</option>
              ))}
            </select>
          </>
        )}

        {mode === 'plan' && (
          <>
            <div style={{ width: 1, height: 24, background: PALETTE.border, margin: '0 4px' }} />
            <span style={{ fontFamily: 'sans-serif', fontSize: 11, color: '#999' }}>ACTION</span>
            <select
              value={selectedAction}
              onChange={e => setSelectedAction(e.target.value as ProjectMarkerAction)}
              style={{ fontSize: 12, padding: '0.2rem 0.4rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontFamily: 'sans-serif' }}
            >
              {(['ADD', 'MODIFY', 'REMOVE'] as ProjectMarkerAction[]).map(a => (
                <option key={a} value={a} style={{ color: PROJECT_MARKER_ACTION_COLOURS[a] }}>
                  {PROJECT_MARKER_ACTION_LABELS[a]}
                </option>
              ))}
            </select>
            <span style={{ fontFamily: 'sans-serif', fontSize: 11, color: '#999' }}>TYPE</span>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value as MarkerCategory)}
              style={{ fontSize: 12, padding: '0.2rem 0.4rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontFamily: 'sans-serif' }}
            >
              {(Object.keys(MARKER_CATEGORY_LABELS) as MarkerCategory[]).map(c => (
                <option key={c} value={c}>{MARKER_CATEGORY_LABELS[c]}</option>
              ))}
            </select>
          </>
        )}

        {mode === 'zone' && (
          <>
            <div style={{ width: 1, height: 24, background: PALETTE.border, margin: '0 4px' }} />
            <span style={{ fontFamily: 'sans-serif', fontSize: 11, color: '#999' }}>ZONE</span>
            <select
              value={selectedZoneType}
              onChange={e => setSelectedZoneType(e.target.value as ZoneType)}
              style={{ fontSize: 12, padding: '0.2rem 0.4rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontFamily: 'sans-serif' }}
            >
              {availableZoneTypes.map(z => (
                <option key={z} value={z} style={{ color: ZONE_TYPE_COLOURS[z] }}>{ZONE_TYPE_LABELS[z]}</option>
              ))}
            </select>
            <div style={{ width: 14, height: 14, borderRadius: 3, background: ZONE_TYPE_COLOURS[selectedZoneType] }} />
          </>
        )}

        <div style={{ flex: 1 }} />

        <span style={{ fontFamily: 'sans-serif', fontSize: 10, color: '#bbb' }}>Scroll=zoom · Space+drag=pan · 0=reset</span>
        <div style={{ width: 1, height: 24, background: PALETTE.border, margin: '0 4px' }} />
        <button onClick={undo} disabled={history.length === 0} title="Undo (Ctrl+Z)" style={btnStyle('ghost')}>↩ Undo</button>
        <button onClick={redo} disabled={future.length === 0} title="Redo (Ctrl+Y)" style={btnStyle('ghost')}>↪ Redo</button>
        <div style={{ width: 1, height: 24, background: PALETTE.border, margin: '0 4px' }} />
        <button
          onClick={() => setShowMapPanel(p => !p)}
          title="Satellite background"
          style={btnStyle(showMapPanel ? 'tool-active' : 'tool')}
        >Map Bg</button>
        <button
          onClick={() => setShowCircuitPanel(p => !p)}
          title="Circuit wiring overlay"
          style={btnStyle(showCircuitPanel ? 'tool-active' : 'tool')}
        >Circuits</button>
        <div style={{ width: 1, height: 24, background: PALETTE.border, margin: '0 4px' }} />
        <span style={{ fontFamily: 'sans-serif', fontSize: 11, color: '#999' }}>SCALE</span>
        <select
          value={gridUnit}
          onChange={e => setGridUnit(e.target.value as GridUnit)}
          style={{ fontSize: 12, padding: '0.2rem 0.4rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontFamily: 'sans-serif' }}
        >
          {(Object.keys(GRID_UNIT_LABELS) as GridUnit[]).map(u => (
            <option key={u} value={u}>{GRID_UNIT_LABELS[u]}</option>
          ))}
        </select>
        <div style={{ width: 1, height: 24, background: PALETTE.border, margin: '0 4px' }} />
        <AutoSaveStatus saving={saving} savePending={savePending} saveError={saveError} lastSavedAt={lastSavedAt} onRetry={saveActiveLevel} />
      </div>

      {/* Project banner */}
      {activeProject && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '0 1rem', height: 32, flexShrink: 0,
          background: PROJECT_STATUS_BG[activeProject.status],
          borderBottom: `1px solid ${PROJECT_STATUS_COLOURS[activeProject.status]}33`,
          fontFamily: 'sans-serif', fontSize: 12,
        }}>
          <span style={{ color: PROJECT_STATUS_COLOURS[activeProject.status], fontWeight: 600 }}>
            {PROJECT_STATUS_LABELS[activeProject.status]}
          </span>
          <span style={{ color: PALETTE.text, fontWeight: 500 }}>{activeProject.name}</span>
          <span style={{ color: '#aaa' }}>— planning overlay active</span>
          <span style={{ flex: 1 }} />
          <a
            href={`/projects/${activeProject.id}`}
            style={{ color: PALETTE.sage, fontSize: 11, textDecoration: 'none' }}
          >
            Open Details ↗
          </a>
          <button
            onClick={() => { setActiveProjectId(null); setMode('select') }}
            style={{ ...btnStyle('ghost'), padding: '0.1rem 0.5rem', fontSize: 11 }}
          >
            Deactivate
          </button>
        </div>
      )}

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Levels Panel */}
        <aside style={{
          width: 200, background: '#fff', borderRight: `1px solid ${PALETTE.border}`,
          display: 'flex', flexDirection: 'column', flexShrink: 0, overflow: 'hidden',
        }}>
          <div style={{ padding: '0.75rem 0.75rem 0.5rem', borderBottom: `1px solid ${PALETTE.border}` }}>
            <span style={{ fontSize: 11, fontFamily: 'sans-serif', color: '#999', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Levels</span>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem' }}>
            {[...levels].sort((a, b) => (LEVEL_TYPE_ORDER[a.type] ?? 99) - (LEVEL_TYPE_ORDER[b.type] ?? 99)).map(lvl => (
              <div key={lvl.id} style={{ marginBottom: 3 }}>
                <div
                  onClick={() => { setActiveLevelId(lvl.id); setSelection({ kind: 'none' }) }}
                  style={{
                    padding: '0.5rem 0.6rem', borderRadius: 5, cursor: 'pointer',
                    background: lvl.id === activeLevelId ? PALETTE.sage : 'transparent',
                    color: lvl.id === activeLevelId ? '#fff' : PALETTE.text,
                    fontFamily: 'sans-serif', fontSize: 13,
                    border: `1px solid ${lvl.id === activeLevelId ? PALETTE.sage : PALETTE.border}`,
                  }}
                >
                  <div style={{ fontWeight: 500 }}>{LEVEL_TYPE_LABELS[lvl.type] ?? lvl.type}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ padding: '0.5rem', borderTop: `1px solid ${PALETTE.border}`, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button onClick={() => setAddLevelDialog(true)} style={{ ...btnStyle('primary'), width: '100%', textAlign: 'center' }}>+ Add Level</button>
            {activeLevel && (
              <>
                <button onClick={() => setRenameLevelDialog(true)} style={{ ...btnStyle('ghost'), width: '100%', textAlign: 'center' }}>Change Type</button>
                <button
                  onClick={async () => {
                    const levelDisplayName = LEVEL_TYPE_LABELS[activeLevel.type] ?? activeLevel.type
                    if (!confirm(`Delete "${levelDisplayName}"? All walls, markers, rooms, and zones will be lost.`)) return
                    await api.deleteLevel(activeLevelId!)
                    const remaining = levels.filter(l => l.id !== activeLevelId)
                    setLevels(remaining)
                    setAllWalls(w => { const n = { ...w }; delete n[activeLevelId!]; return n })
                    setAllMarkers(ms => ms.filter(m => m.level_id !== activeLevelId))
                    setAllRooms(rs => rs.filter(r => r.level_id !== activeLevelId))
                    setAllZones(zs => zs.filter(z => z.level_id !== activeLevelId))
                    setActiveLevelId(remaining[0]?.id ?? null)
                  }}
                  style={{ ...btnStyle('danger'), width: '100%', textAlign: 'center' }}
                >Delete Level</button>
              </>
            )}
          </div>

          {/* Projects panel */}
          <div style={{ borderTop: `2px solid ${PALETTE.border}`, flexShrink: 0 }}>
            <div style={{ padding: '0.5rem 0.75rem 0.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, fontFamily: 'sans-serif', color: '#999', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Projects</span>
              <a href="/projects" style={{ fontSize: 10, color: PALETTE.sage, textDecoration: 'none', fontFamily: 'sans-serif' }}>Manage ↗</a>
            </div>
            <div style={{ padding: '0 0.5rem 0.5rem', overflowY: 'auto', maxHeight: 180 }}>
              {allProjects.length === 0 && (
                <p style={{ fontFamily: 'sans-serif', fontSize: 11, color: '#bbb', padding: '0.25rem 0.25rem 0' }}>
                  No projects yet.
                </p>
              )}
              {allProjects.map(p => (
                <div
                  key={p.id}
                  style={{
                    marginBottom: 3, padding: '0.35rem 0.5rem', borderRadius: 5, cursor: 'pointer',
                    border: `1px solid ${p.id === activeProjectId ? PROJECT_STATUS_COLOURS[p.status] : PALETTE.border}`,
                    background: p.id === activeProjectId ? PROJECT_STATUS_BG[p.status] : 'transparent',
                  }}
                  onClick={() => {
                    if (activeProjectId === p.id) {
                      setActiveProjectId(null); setMode('select')
                    } else {
                      setActiveProjectId(p.id); setMode('plan')
                      if (p.level_id) setActiveLevelId(p.level_id)
                    }
                  }}
                >
                  <div style={{ fontFamily: 'sans-serif', fontSize: 12, fontWeight: 500, color: PALETTE.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                  <div style={{ fontFamily: 'sans-serif', fontSize: 10, color: PROJECT_STATUS_COLOURS[p.status], marginTop: 1 }}>{PROJECT_STATUS_LABELS[p.status]}</div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Canvas */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: PALETTE.bg }}>
          {activeLevel ? (
            <HomeMapCanvas
              walls={walls}
              markers={markers}
              rooms={rooms}
              zones={zones}
              ghostLevels={ghostLevels}
              projectMarkers={projectMarkersForLevel}
              mode={mode}
              selectedCategory={selectedCategory}
              selectedZoneType={selectedZoneType}
              selectedAction={selectedAction}
              mapConfig={activeLevelId ? (mapConfigs[activeLevelId] ?? null) : null}
              gridUnit={gridUnit}
              circuitOverlayIds={circuitOverlayIds.length > 0 ? circuitOverlayIds : undefined}
              circuitPanelMarkerId={circuitPanelMarkerId}
              onWallsChange={handleWallsChange}
              onMarkerPlace={handleMarkerPlace}
              onMarkerMove={handleMarkerMove}
              onMarkerDelete={handleMarkerDelete}
              onRoomPlace={handleRoomPlace}
              onRoomMove={handleRoomMove}
              onRoomDelete={handleRoomDelete}
              onZoneCreate={handleZoneCreate}
              onZoneDelete={handleZoneDelete}
              onProjectMarkerPlace={handleProjectMarkerPlace}
              onProjectMarkerMove={handleProjectMarkerMove}
              onProjectMarkerDelete={handleProjectMarkerDelete}
              selection={selection}
              onSelectionChange={setSelection}
            />
          ) : (
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              height: '100%', fontFamily: 'sans-serif', color: '#999', fontSize: 14,
            }}>
              Add a level to get started
            </div>
          )}
          {/* Mode hint */}
          <div style={{
            position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)',
            background: 'rgba(0,0,0,0.55)', color: '#fff', borderRadius: 20,
            padding: '0.25rem 0.9rem', fontSize: 11, fontFamily: 'sans-serif',
            pointerEvents: 'none', whiteSpace: 'nowrap',
          }}>
            {mode === 'select' && 'Click to select · Drag to move · Delete to remove'}
            {mode === 'draw' && 'Click to place vertices · Double-click to finish · Esc to cancel'}
            {mode === 'zone' && `Click to place zone vertices · Double-click to finish (≥3 pts) · Esc to cancel`}
            {mode === 'room' && 'Click to place a room label'}
            {mode === 'marker' && `Click to place ${MARKER_CATEGORY_LABELS[selectedCategory]} marker`}
            {mode === 'plan' && `Click to place ${PROJECT_MARKER_ACTION_LABELS[selectedAction]} ${MARKER_CATEGORY_LABELS[selectedCategory]} planning marker`}
          </div>

          {/* Circuit overlay panel */}
          {showCircuitPanel && (
            <div style={{
              position: 'absolute', top: 8, right: showMapPanel ? 276 : 8,
              background: '#fff', border: `1px solid ${PALETTE.border}`, borderRadius: 8,
              padding: '1rem', width: 260, boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
              fontFamily: 'sans-serif', fontSize: 12, zIndex: 10,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <span style={{ fontWeight: 600, color: PALETTE.sage, fontSize: 13 }}>Circuit Overlay</span>
                <button onClick={() => { setShowCircuitPanel(false); setCircuitConnections([]) }} style={{ ...btnStyle('ghost'), padding: '0.1rem 0.4rem', fontSize: 14, lineHeight: 1 }}>×</button>
              </div>

              {circuitPanelsLoading && <p style={{ color: '#aaa', fontSize: 11 }}>Loading panels…</p>}
              {!circuitPanelsLoading && circuitPanels.length === 0 && (
                <p style={{ color: '#aaa', fontSize: 11 }}>No breaker panels found. Add panels on the Electrical page first.</p>
              )}

              {circuitPanels.length > 0 && (
                <>
                  <label style={{ display: 'block', color: '#888', marginBottom: 3 }}>Panel</label>
                  <select
                    value={selectedOverlayPanelId ?? ''}
                    onChange={e => setSelectedOverlayPanelId(e.target.value || null)}
                    style={{ width: '100%', padding: '0.3rem 0.5rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontSize: 12, marginBottom: '0.6rem' }}
                  >
                    {circuitPanels.map(p => <option key={p.id} value={p.id}>{p.marker_label}</option>)}
                  </select>

                  <label style={{ display: 'block', color: '#888', marginBottom: 3 }}>Circuit</label>
                  <select
                    value={selectedOverlayCircuitId ?? ''}
                    onChange={e => setSelectedOverlayCircuitId(e.target.value || null)}
                    style={{ width: '100%', padding: '0.3rem 0.5rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontSize: 12, marginBottom: '0.75rem' }}
                  >
                    <option value="">— select circuit —</option>
                    {circuitCircuits.map(c => (
                      <option key={c.id} value={c.id}>Slot {c.slot_number} · {c.label} ({c.amperage}A)</option>
                    ))}
                  </select>

                  {selectedOverlayCircuitId && (
                    <div>
                      <div style={{ fontSize: 11, color: PALETTE.sage, fontWeight: 600, marginBottom: 4 }}>
                        Connected ({circuitConnections.length})
                      </div>
                      {circuitConnections.length === 0 && (
                        <p style={{ color: '#aaa', fontSize: 11 }}>No connections on this circuit.</p>
                      )}
                      {circuitConnections.map(conn => (
                        <div key={conn.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 0', borderBottom: `1px solid ${PALETTE.border}` }}>
                          <div style={{ width: 8, height: 8, borderRadius: 2, background: MARKER_CATEGORY_COLOURS[conn.marker_category] ?? '#888', flexShrink: 0 }} />
                          <span style={{ flex: 1, fontSize: 11, color: PALETTE.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{conn.marker_label}</span>
                          <span style={{ fontSize: 10, color: '#aaa' }}>{(() => { const l = levels.find(x => x.id === conn.level_id); return l ? (LEVEL_TYPE_LABELS[l.type] ?? l.type) : '?' })()}</span>
                        </div>
                      ))}
                      {circuitConnections.length > 0 && (
                        <p style={{ fontSize: 10, color: '#f59e0b', marginTop: 6 }}>
                          Amber rings + lines shown on current level.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Satellite map background panel */}
          {showMapPanel && activeLevelId && (
            <div style={{
              position: 'absolute', top: 8, right: 8,
              background: '#fff', border: `1px solid ${PALETTE.border}`, borderRadius: 8,
              padding: '1rem', width: 260, boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
              fontFamily: 'sans-serif', fontSize: 12, zIndex: 10,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <span style={{ fontWeight: 600, color: PALETTE.sage, fontSize: 13 }}>Satellite Background</span>
                <button onClick={() => setShowMapPanel(false)} style={{ ...btnStyle('ghost'), padding: '0.1rem 0.4rem', fontSize: 14, lineHeight: 1 }}>×</button>
              </div>

              <label style={{ display: 'block', color: '#888', marginBottom: 3 }}>Address or place name</label>
              <div style={{ display: 'flex', gap: 4, marginBottom: '0.6rem' }}>
                <input
                  type="text"
                  placeholder="e.g. 123 Main St, Springfield"
                  value={mapAddress}
                  onChange={e => setMapAddress(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleGeocode()}
                  style={{ flex: 1, padding: '0.3rem 0.5rem', border: `1px solid ${PALETTE.border}`, borderRadius: 4, fontSize: 12, outline: 'none' }}
                />
                <button onClick={handleGeocode} disabled={geocoding || !mapAddress.trim()} style={btnStyle('primary')}>
                  {geocoding ? '…' : 'Find'}
                </button>
              </div>
              {geocodeError && <p style={{ color: '#dc2626', margin: '0 0 0.5rem', fontSize: 11 }}>{geocodeError}</p>}

              <label style={{ display: 'block', color: '#888', marginBottom: 3 }}>
                Zoom level ({mapZoom})
                <span style={{ float: 'right', color: '#bbb' }}>14 – 21</span>
              </label>
              <input
                type="range" min={14} max={21} value={mapZoom}
                onChange={e => {
                  const z = Number(e.target.value)
                  setMapZoom(z)
                  handleMapConfigChange({ zoom: z })
                }}
                style={{ width: '100%', marginBottom: '0.6rem' }}
              />

              <label style={{ display: 'block', color: '#888', marginBottom: 3 }}>
                Opacity ({Math.round(mapOpacity * 100)}%)
              </label>
              <input
                type="range" min={10} max={100} value={Math.round(mapOpacity * 100)}
                onChange={e => {
                  const op = Number(e.target.value) / 100
                  setMapOpacity(op)
                  handleMapConfigChange({ opacity: op })
                }}
                style={{ width: '100%', marginBottom: '0.75rem' }}
              />

              {mapConfigs[activeLevelId] && (
                <button onClick={handleClearMapBg} style={{ ...btnStyle('danger'), width: '100%', textAlign: 'center' }}>
                  Clear Background
                </button>
              )}
              <p style={{ color: '#bbb', fontSize: 10, margin: '0.5rem 0 0', lineHeight: 1.4 }}>
                Imagery © Esri. Changes save with the level.
              </p>
            </div>
          )}
        </div>

        {/* Properties Panel */}
        <aside style={{
          width: 220, background: '#fff', borderLeft: `1px solid ${PALETTE.border}`,
          display: 'flex', flexDirection: 'column', flexShrink: 0, overflow: 'hidden',
        }}>
          <div style={{ padding: '0.75rem 0.75rem 0.5rem', borderBottom: `1px solid ${PALETTE.border}` }}>
            <span style={{ fontSize: 11, fontFamily: 'sans-serif', color: '#999', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Properties</span>
          </div>
          {/* Search */}
          <div style={{ position: 'relative', padding: '0.4rem 0.5rem', borderBottom: `1px solid ${PALETTE.border}` }}>
            <input
              type="search"
              placeholder="Search markers, rooms, zones…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              style={{ ...inputStyle, fontSize: 11, padding: '0.25rem 0.4rem' }}
            />
            {searchFocused && searchResults.length > 0 && (
              <div style={{
                position: 'absolute', top: '100%', left: 0, right: 0,
                background: '#fff', border: `1px solid ${PALETTE.border}`, borderTop: 'none',
                borderRadius: '0 0 4px 4px', zIndex: 20, maxHeight: 280, overflowY: 'auto',
                boxShadow: '0 4px 12px rgba(0,0,0,0.10)',
              }}>
                {searchResults.map(r => (
                  <button
                    key={r.kind + r.id}
                    onMouseDown={() => handleSearchResultClick(r)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      width: '100%', padding: '6px 8px', border: 'none',
                      background: 'transparent', cursor: 'pointer', textAlign: 'left',
                      borderBottom: `1px solid ${PALETTE.border}`,
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = PALETTE.sageLight)}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <div style={{
                      width: 8, height: 8, borderRadius: 2, flexShrink: 0,
                      background: r.kind === 'marker'
                        ? (MARKER_CATEGORY_COLOURS[allMarkers.find(m => m.id === r.id)?.category ?? 'OUTLET'] ?? '#888')
                        : r.kind === 'room' ? PALETTE.sage : '#6b9e5e',
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: PALETTE.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</div>
                      <div style={{ fontSize: 10, color: '#aaa' }}>{r.levelName} · {r.kind}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '0.75rem' }}>
            {selection.kind === 'none' && (
              <p style={{ fontFamily: 'sans-serif', fontSize: 12, color: '#aaa' }}>Select an element on the canvas to view and edit its properties.</p>
            )}
            {selection.kind === 'wall' && (
              <WallProps
                wallId={selection.wallId!}
                walls={walls}
                onDelete={() => {
                  handleWallsChange(walls.filter(w => w.id !== selection.wallId))
                  setSelection({ kind: 'none' })
                }}
              />
            )}
            {selection.kind === 'vertex' && (
              <VertexProps
                wallId={selection.wallId!}
                pointIndex={selection.pointIndex!}
                walls={walls}
                onWallsChange={handleWallsChange}
              />
            )}
            {selectedMarker && activeLevelId && (
              <MarkerProps
                marker={selectedMarker}
                levelId={activeLevelId}
                rooms={rooms}
                circuitLabel={markerCircuitPeers?.label ?? null}
                circuitPeerCount={markerCircuitPeers?.peerIds.length ?? 0}
                onUpdate={async (label, category, notes, roomId) => {
                  try {
                    const updated = await api.updateMarker(activeLevelId, selectedMarker.id, label, category, selectedMarker.x_coordinate, selectedMarker.y_coordinate, notes, roomId)
                    setAllMarkers(ms => ms.map(m => m.id === updated.id ? updated : m))
                  } catch { setSaveError('Save failed') }
                }}
                onDelete={() => handleMarkerDelete(selectedMarker.id)}
              />
            )}
            {selectedRoom && activeLevelId && (
              <RoomProps
                room={selectedRoom}
                onUpdate={async (name) => {
                  try {
                    const updated = await api.updateRoom(activeLevelId, selectedRoom.id, name, selectedRoom.x_coordinate, selectedRoom.y_coordinate)
                    setAllRooms(rs => rs.map(r => r.id === updated.id ? updated : r))
                  } catch { setSaveError('Save failed') }
                }}
                onDelete={() => handleRoomDelete(selectedRoom.id)}
              />
            )}
            {selectedZone && activeLevelId && (
              <ZoneProps
                zone={selectedZone}
                onUpdate={async (name, type) => {
                  try {
                    const updated = await api.updateZone(activeLevelId, selectedZone.id, name, type, selectedZone.points_json)
                    setAllZones(zs => zs.map(z => z.id === updated.id ? updated : z))
                  } catch { setSaveError('Save failed') }
                }}
                onDelete={() => { handleZoneDelete(selectedZone.id); setSelection({ kind: 'none' }) }}
              />
            )}
            {selection.kind === 'project_marker' && selection.projectMarkerId && (() => {
              const pm = allProjectMarkers.find(m => m.id === selection.projectMarkerId)
              return pm ? (
                <ProjectMarkerProps
                  marker={pm}
                  onUpdate={async (label, category, action, notes) => {
                    const updated = await projectApi.updateMarker(pm.id, label, category, action, pm.x_coordinate, pm.y_coordinate, notes)
                    setAllProjectMarkers(ms => ms.map(m => m.id === updated.id ? updated : m))
                  }}
                  onDelete={() => { handleProjectMarkerDelete(pm.id); setSelection({ kind: 'none' }) }}
                />
              ) : null
            })()}
          </div>
        </aside>
      </div>

      {/* Dialogs */}
      {addLevelDialog && (
        <Dialog
          title="Add Level"
          fields={[
            {
              label: 'Type', key: 'type', type: 'select', value: 'GROUND',
              options: levelTypeOptions(levels),
            },
          ]}
          onConfirm={async vals => {
            setAddLevelDialog(false)
            const type = vals.type || 'GROUND'
            const name = LEVEL_TYPE_LABELS[type as LevelType] ?? type
            const lvl = await api.createLevel(name, type)
            setLevels(prev => [...prev, lvl])
            setAllWalls(w => ({ ...w, [lvl.id]: [] }))
            setMapConfigs(m => ({ ...m, [lvl.id]: null }))
            setActiveLevelId(lvl.id)
          }}
          onCancel={() => setAddLevelDialog(false)}
        />
      )}
      {renameLevelDialog && activeLevel && (
        <Dialog
          title="Change Level Type"
          fields={[
            {
              label: 'Type', key: 'type', type: 'select', value: activeLevel.type,
              options: levelTypeOptions(levels, activeLevelId!),
            },
          ]}
          onConfirm={async vals => {
            setRenameLevelDialog(false)
            const type = vals.type || activeLevel.type
            const name = LEVEL_TYPE_LABELS[type as LevelType] ?? type
            const updated = await api.updateLevel(activeLevelId!, name, type, JSON.stringify(allWalls[activeLevelId!] ?? []))
            setLevels(prev => prev.map(l => l.id === updated.id ? updated : l))
          }}
          onCancel={() => setRenameLevelDialog(false)}
        />
      )}
      {markerDialog && activeLevelId && (
        <Dialog
          title="Add Marker"
          fields={[
            { label: 'Label', key: 'label', value: MARKER_CATEGORY_LABELS[selectedCategory] },
            { label: 'Notes', key: 'notes', value: '' },
          ]}
          onConfirm={async vals => {
            const d = markerDialog
            setMarkerDialog(null)
            let roomId: string | null = null
            if (selectedCategory === 'OUTLET' || selectedCategory === 'SWITCH') {
              roomId = nearestRoom(d.x, d.y, rooms)?.id ?? null
            }
            const m = await api.createMarker(activeLevelId, vals.label || 'Marker', selectedCategory, d.x, d.y, vals.notes, roomId)
            setAllMarkers(prev => [...prev, m])
          }}
          onCancel={() => setMarkerDialog(null)}
        />
      )}
      {roomDialog && activeLevelId && (
        <Dialog
          title="Add Room Label"
          fields={[{ label: 'Room Name', key: 'name', value: '' }]}
          onConfirm={async vals => {
            const d = roomDialog
            setRoomDialog(null)
            const r = await api.createRoom(activeLevelId, vals.name || 'Room', d.x, d.y)
            setAllRooms(prev => [...prev, r])
          }}
          onCancel={() => setRoomDialog(null)}
        />
      )}
      {zoneDialog && activeLevelId && (
        <Dialog
          title="Name This Zone"
          fields={[
            { label: zoneDialog.type === 'CUSTOM' ? 'Zone Name' : 'Zone Name (optional)', key: 'name', value: zoneDialog.type === 'CUSTOM' ? '' : ZONE_TYPE_LABELS[zoneDialog.type] },
          ]}
          onConfirm={async vals => {
            const d = zoneDialog
            setZoneDialog(null)
            const pointsJson = JSON.stringify(d.points)
            const z = await api.createZone(activeLevelId, vals.name || ZONE_TYPE_LABELS[d.type], d.type, pointsJson)
            setAllZones(prev => [...prev, z])
          }}
          onCancel={() => setZoneDialog(null)}
        />
      )}
      {planMarkerDialog && activeLevelId && activeProjectId && (
        <Dialog
          title="Add Planning Marker"
          fields={[
            { label: 'Label', key: 'label', value: MARKER_CATEGORY_LABELS[selectedCategory] },
            { label: 'Notes', key: 'notes', value: '' },
          ]}
          onConfirm={async vals => {
            const d = planMarkerDialog
            setPlanMarkerDialog(null)
            const pm = await projectApi.createMarker(
              activeProjectId, activeLevelId,
              vals.label || MARKER_CATEGORY_LABELS[selectedCategory],
              selectedCategory, selectedAction,
              d.x, d.y, vals.notes,
            )
            setAllProjectMarkers(prev => [...prev, pm])
            setMode('plan')
          }}
          onCancel={() => { setPlanMarkerDialog(null); setMode('plan') }}
        />
      )}
    </div>
  )
}

// ─── Property sub-panels ──────────────────────────────────────────────────────

function WallProps({ wallId, walls, onDelete }: { wallId: string; walls: WallSegment[]; onDelete: () => void }) {
  const wall = walls.find(w => w.id === wallId)
  if (!wall) return null
  return (
    <div style={{ fontFamily: 'sans-serif', fontSize: 12 }}>
      <PropRow label="Segment" value={`${wall.points.length} vertices`} />
      <PropRow label="Closed" value={wall.closed ? 'Yes' : 'No'} />
      <button onClick={onDelete} style={{ ...btnStyle('danger'), marginTop: 12, width: '100%' }}>Delete Wall</button>
    </div>
  )
}

function VertexProps({ wallId, pointIndex, walls, onWallsChange }: {
  wallId: string; pointIndex: number; walls: WallSegment[]; onWallsChange: (w: WallSegment[]) => void
}) {
  const wall = walls.find(w => w.id === wallId)
  const pt = wall?.points[pointIndex]
  if (!pt) return null
  const set = (axis: 'x' | 'y', val: string) => {
    const v = parseFloat(val)
    if (isNaN(v)) return
    onWallsChange(walls.map(w => w.id !== wallId ? w : {
      ...w, points: w.points.map((p, i) => i !== pointIndex ? p : { ...p, [axis]: Math.min(100, Math.max(0, v)) })
    }))
  }
  return (
    <div style={{ fontFamily: 'sans-serif', fontSize: 12 }}>
      <PropLabel>X Position (%)</PropLabel>
      <input type="number" min={0} max={100} step={0.1} defaultValue={pt.x.toFixed(1)}
        onBlur={e => set('x', e.target.value)} style={inputStyle} />
      <PropLabel>Y Position (%)</PropLabel>
      <input type="number" min={0} max={100} step={0.1} defaultValue={pt.y.toFixed(1)}
        onBlur={e => set('y', e.target.value)} style={inputStyle} />
      <p style={{ color: '#aaa', fontSize: 11, marginTop: 8 }}>Delete key removes this vertex</p>
    </div>
  )
}

function MarkerProps({ marker, levelId, rooms, circuitLabel, circuitPeerCount, onUpdate, onDelete }: {
  marker: AssetMarker
  levelId: string
  rooms: Room[]
  circuitLabel: string | null
  circuitPeerCount: number
  onUpdate: (label: string, category: string, notes: string, roomId: string | null) => void
  onDelete: () => void
}) {
  const [label, setLabel] = useState(marker.label)
  const [category, setCategory] = useState<MarkerCategory>(marker.category)
  const [notes, setNotes] = useState(marker.notes)
  const [roomId, setRoomId] = useState<string | null>(marker.room_id)
  const [events, setEvents] = useState<MarkerEvent[]>([])
  const [newEventType, setNewEventType] = useState<EventType>('NOTE')
  const [newEventNote, setNewEventNote] = useState('')
  const [addingEvent, setAddingEvent] = useState(false)

  // Track latest values in a ref so blur/change handlers always read current state
  const vals = useRef({ label, category, notes, roomId })
  vals.current = { label, category, notes, roomId }

  useEffect(() => { setLabel(marker.label); setCategory(marker.category); setNotes(marker.notes); setRoomId(marker.room_id) }, [marker.id])

  useEffect(() => {
    setEvents([])
    fetch(`/api/v1/levels/${levelId}/markers/${marker.id}/events`)
      .then(r => r.json())
      .then(setEvents)
      .catch(console.error)
  }, [marker.id, levelId])

  function save(overrides?: Partial<typeof vals.current>) {
    const { label: l, category: c, notes: n, roomId: r } = { ...vals.current, ...overrides }
    onUpdate(l, c, n, r)
  }

  async function handleAddEvent() {
    if (addingEvent) return
    setAddingEvent(true)
    try {
      const r = await fetch(`/api/v1/levels/${levelId}/markers/${marker.id}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: newEventType, note: newEventNote }),
      })
      const evt: MarkerEvent = await r.json()
      setEvents(prev => [evt, ...prev])
      setNewEventNote('')
    } catch (e) { console.error(e) } finally { setAddingEvent(false) }
  }

  const colour = MARKER_CATEGORY_COLOURS[category]

  return (
    <div style={{ fontFamily: 'sans-serif', fontSize: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
        <div style={{ width: 16, height: 16, background: colour, borderRadius: 3 }} />
        <span style={{ fontWeight: 600, color: PALETTE.text }}>{marker.label}</span>
      </div>
      <PropLabel>Label</PropLabel>
      <input
        value={label}
        onChange={e => setLabel(e.target.value)}
        onBlur={e => save({ label: e.target.value })}
        style={inputStyle}
      />
      <PropLabel>Category</PropLabel>
      <select value={category} onChange={e => {
        const c = e.target.value as MarkerCategory
        setCategory(c)
        save({ category: c })
      }} style={inputStyle}>
        {(Object.keys(MARKER_CATEGORY_LABELS) as MarkerCategory[]).map(c => (
          <option key={c} value={c}>{MARKER_CATEGORY_LABELS[c]}</option>
        ))}
      </select>
      <PropLabel>Notes</PropLabel>
      <textarea
        value={notes}
        onChange={e => setNotes(e.target.value)}
        onBlur={e => save({ notes: e.target.value })}
        style={{ ...inputStyle, resize: 'vertical', minHeight: 60 }}
      />
      <PropRow label="Position" value={`${marker.x_coordinate.toFixed(1)}%, ${marker.y_coordinate.toFixed(1)}%`} />
      {(marker.category === 'OUTLET' || marker.category === 'SWITCH') && (
        <>
          <PropLabel>Room</PropLabel>
          <select value={roomId ?? ''} onChange={e => {
            const r = e.target.value || null
            setRoomId(r)
            save({ roomId: r })
          }} style={inputStyle}>
            <option value="">— no room —</option>
            {rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </>
      )}
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <button onClick={onDelete} style={btnStyle('danger')}>Delete</button>
      </div>

      {/* Circuit membership */}
      {circuitLabel && (
        <div style={{ marginTop: 10, padding: '6px 8px', background: '#fffbeb', border: '1px solid #f59e0b', borderRadius: 5 }}>
          <div style={{ fontSize: 10, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Circuit</div>
          <div style={{ fontSize: 11, color: '#78350f', fontWeight: 500 }}>{circuitLabel}</div>
          {circuitPeerCount > 0 && (
            <div style={{ fontSize: 10, color: '#92400e', marginTop: 2 }}>
              {circuitPeerCount} other outlet{circuitPeerCount !== 1 ? 's' : ''}/switch{circuitPeerCount !== 1 ? 'es' : ''} highlighted
            </div>
          )}
          {circuitPeerCount === 0 && (
            <div style={{ fontSize: 10, color: '#92400e', marginTop: 2 }}>No other connections on this circuit</div>
          )}
        </div>
      )}

      {/* Maintenance log */}
      <div style={{ marginTop: 14, borderTop: `1px solid ${PALETTE.border}`, paddingTop: 10 }}>
        <div style={{ fontSize: 11, color: '#888', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Maintenance Log</div>

        {/* Add event form */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
          <select
            value={newEventType}
            onChange={e => setNewEventType(e.target.value as EventType)}
            style={{ flex: 1, ...inputStyle, fontSize: 11, padding: '0.2rem 0.3rem' }}
          >
            {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map(t => (
              <option key={t} value={t}>{EVENT_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <button
            onClick={handleAddEvent}
            disabled={addingEvent}
            style={{ ...btnStyle('primary'), padding: '0.2rem 0.5rem', fontSize: 11 }}
          >+ Log</button>
        </div>
        <input
          value={newEventNote}
          onChange={e => setNewEventNote(e.target.value)}
          placeholder="Optional note…"
          onKeyDown={e => e.key === 'Enter' && handleAddEvent()}
          style={{ ...inputStyle, fontSize: 11, marginBottom: 8 }}
        />

        {/* Event list */}
        {events.length === 0 && (
          <p style={{ color: '#bbb', fontSize: 11, textAlign: 'center', padding: '4px 0' }}>No entries yet.</p>
        )}
        {events.map(evt => (
          <div key={evt.id} style={{ padding: '5px 0', borderBottom: `1px solid ${PALETTE.border}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 6, height: 6, borderRadius: 3, background: EVENT_TYPE_COLOURS[evt.event_type], flexShrink: 0 }} />
              <span style={{ fontWeight: 600, fontSize: 11, color: EVENT_TYPE_COLOURS[evt.event_type] }}>{EVENT_TYPE_LABELS[evt.event_type]}</span>
              <span style={{ marginLeft: 'auto', fontSize: 10, color: '#bbb' }}>{new Date(evt.created_at).toLocaleDateString()}</span>
            </div>
            {evt.note && <p style={{ margin: '2px 0 0 11px', fontSize: 11, color: '#666' }}>{evt.note}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

function RoomProps({ room, onUpdate, onDelete }: {
  room: Room; onUpdate: (name: string) => void; onDelete: () => void
}) {
  const [name, setName] = useState(room.name)
  useEffect(() => { setName(room.name) }, [room.id])
  return (
    <div style={{ fontFamily: 'sans-serif', fontSize: 12 }}>
      <PropLabel>Room Name</PropLabel>
      <input
        value={name}
        onChange={e => setName(e.target.value)}
        onBlur={e => onUpdate(e.target.value)}
        style={inputStyle}
      />
      <PropRow label="Position" value={`${room.x_coordinate.toFixed(1)}%, ${room.y_coordinate.toFixed(1)}%`} />
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <button onClick={onDelete} style={btnStyle('danger')}>Delete</button>
      </div>
    </div>
  )
}

function ZoneProps({ zone, onUpdate, onDelete }: {
  zone: Zone
  onUpdate: (name: string, type: string) => void
  onDelete: () => void
}) {
  const [name, setName] = useState(zone.name)
  const [type, setType] = useState<ZoneType>(zone.type)
  const nameRef = useRef(name)
  nameRef.current = name
  useEffect(() => { setName(zone.name); setType(zone.type) }, [zone.id])
  const colour = ZONE_TYPE_COLOURS[type]
  return (
    <div style={{ fontFamily: 'sans-serif', fontSize: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
        <div style={{ width: 16, height: 16, background: colour, borderRadius: 3 }} />
        <span style={{ fontWeight: 600, color: PALETTE.text }}>{ZONE_TYPE_LABELS[zone.type]}</span>
      </div>
      <PropLabel>Name</PropLabel>
      <input
        value={name}
        onChange={e => setName(e.target.value)}
        onBlur={e => onUpdate(e.target.value, type)}
        style={inputStyle}
      />
      <PropLabel>Zone Type</PropLabel>
      <select value={type} onChange={e => {
        const t = e.target.value as ZoneType
        setType(t)
        onUpdate(nameRef.current, t)
      }} style={inputStyle}>
        {(Object.keys(ZONE_TYPE_LABELS) as ZoneType[]).map(z => (
          <option key={z} value={z}>{ZONE_TYPE_LABELS[z]}</option>
        ))}
      </select>
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <button onClick={onDelete} style={btnStyle('danger')}>Delete</button>
      </div>
    </div>
  )
}

function ProjectMarkerProps({ marker, onUpdate, onDelete }: {
  marker: ProjectMarker
  onUpdate: (label: string, category: MarkerCategory, action: ProjectMarkerAction, notes: string) => void
  onDelete: () => void
}) {
  const [label, setLabel] = useState(marker.label)
  const [category, setCategory] = useState<MarkerCategory>(marker.category)
  const [action, setAction] = useState<ProjectMarkerAction>(marker.action)
  const [notes, setNotes] = useState(marker.notes)

  const vals = useRef({ label, category, action, notes })
  vals.current = { label, category, action, notes }

  useEffect(() => {
    setLabel(marker.label); setCategory(marker.category); setAction(marker.action); setNotes(marker.notes)
  }, [marker.id])

  function save(overrides?: Partial<typeof vals.current>) {
    const { label: l, category: c, action: a, notes: n } = { ...vals.current, ...overrides }
    onUpdate(l, c, a, n)
  }

  const actionColour = PROJECT_MARKER_ACTION_COLOURS[action]
  return (
    <div style={{ fontFamily: 'sans-serif', fontSize: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
        <div style={{ width: 12, height: 12, border: `2px dashed ${actionColour}`, borderRadius: 2 }} />
        <span style={{ fontWeight: 600, color: PALETTE.text }}>Planning Marker</span>
      </div>
      <div style={{ padding: '4px 6px', borderRadius: 4, background: PROJECT_STATUS_BG['PLANNING'], fontSize: 11, color: actionColour, fontWeight: 600, marginBottom: 8, fontFamily: 'sans-serif' }}>
        {PROJECT_MARKER_ACTION_LABELS[action]} intent
      </div>
      <PropLabel>Label</PropLabel>
      <input
        value={label}
        onChange={e => setLabel(e.target.value)}
        onBlur={e => save({ label: e.target.value })}
        style={inputStyle}
      />
      <PropLabel>Category</PropLabel>
      <select value={category} onChange={e => {
        const c = e.target.value as MarkerCategory
        setCategory(c)
        save({ category: c })
      }} style={inputStyle}>
        {(Object.keys(MARKER_CATEGORY_LABELS) as MarkerCategory[]).map(c => (
          <option key={c} value={c}>{MARKER_CATEGORY_LABELS[c]}</option>
        ))}
      </select>
      <PropLabel>Action</PropLabel>
      <select value={action} onChange={e => {
        const a = e.target.value as ProjectMarkerAction
        setAction(a)
        save({ action: a })
      }} style={{ ...inputStyle, color: actionColour }}>
        {(['ADD', 'MODIFY', 'REMOVE'] as ProjectMarkerAction[]).map(a => (
          <option key={a} value={a} style={{ color: PROJECT_MARKER_ACTION_COLOURS[a] }}>{PROJECT_MARKER_ACTION_LABELS[a]}</option>
        ))}
      </select>
      <PropLabel>Notes</PropLabel>
      <textarea
        value={notes}
        onChange={e => setNotes(e.target.value)}
        onBlur={e => save({ notes: e.target.value })}
        style={{ ...inputStyle, resize: 'vertical', minHeight: 60 }}
      />
      <PropRow label="Position" value={`${marker.x_coordinate.toFixed(1)}%, ${marker.y_coordinate.toFixed(1)}%`} />
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <button onClick={onDelete} style={btnStyle('danger')}>Delete</button>
      </div>
    </div>
  )
}

function PropLabel({ children }: { children: React.ReactNode }) {
  return <label style={{ display: 'block', fontSize: 11, color: '#888', marginBottom: 3, marginTop: 8 }}>{children}</label>
}

function PropRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 12, fontFamily: 'sans-serif' }}>
      <span style={{ color: '#888' }}>{label}</span>
      <span style={{ color: PALETTE.text }}>{value}</span>
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '0.3rem 0.5rem', fontSize: 12, fontFamily: 'sans-serif',
  border: `1px solid ${PALETTE.border}`, borderRadius: 4, outline: 'none',
  background: PALETTE.bg, color: PALETTE.text,
}

// ─── Mount ────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('home-map-root')
  if (!root) return

  let initialState: HomeMapState = { levels: [], markers: [], rooms: [], zones: [] }
  const raw = root.dataset.state
  if (raw) {
    try { initialState = JSON.parse(raw) } catch (e) { console.error('FullerHome: failed to parse state', e) }
  }

  initialState.markers ??= []
  initialState.rooms ??= []
  initialState.zones ??= []

  createRoot(root).render(
    <StrictMode>
      <App initialState={initialState} />
    </StrictMode>
  )
})

void newId
