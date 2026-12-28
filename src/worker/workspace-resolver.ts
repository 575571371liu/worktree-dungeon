export type KnownWorkspace = {
  workspaceListId: string
  eventWorkspaceId?: string
  kind: 'worktree' | 'folder'
  name: string
  branch: string | null
  path: string
  normalizedPath: string
  panes: Map<string, { state: 'working' | 'blocked' | 'waiting' | 'done'; stateStartedAt: number }>
  focusMs: number
  chestsEarned: number
  lastWorkingAt: number | null
}

export function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

export class WorkspaceKeyResolver {
  private readonly byListId = new Map<string, KnownWorkspace>()
  private readonly eventToListId = new Map<string, string>()
  private readonly pathToListId = new Map<string, string>()

  registerWorkspace(entry: {
    workspaceListId: string
    eventWorkspaceId?: string
    kind: 'worktree' | 'folder'
    name: string
    branch: string | null
    path: string
    initialState?: 'working' | 'permission' | 'done' | 'active' | 'inactive'
    now?: number
  }): KnownWorkspace | null {
    // Only track git worktrees
    if (entry.kind !== 'worktree') return null

    const normPath = normalizePath(entry.path)
    const existing = this.byListId.get(entry.workspaceListId)
    if (existing) {
      existing.name = entry.name
      existing.branch = entry.branch
      if (entry.path) {
        existing.path = entry.path
        existing.normalizedPath = normPath
        this.pathToListId.set(normPath, existing.workspaceListId)
      }
      if (entry.eventWorkspaceId) {
        existing.eventWorkspaceId = entry.eventWorkspaceId
        this.eventToListId.set(entry.eventWorkspaceId, existing.workspaceListId)
      }
      if (entry.initialState === 'working' && existing.panes.size === 0) {
        existing.panes.set('__reconciled__', { state: 'working', stateStartedAt: entry.now ?? Date.now() })
        existing.lastWorkingAt = entry.now ?? Date.now()
      }
      return existing
    }

    const record: KnownWorkspace = {
      workspaceListId: entry.workspaceListId,
      eventWorkspaceId: entry.eventWorkspaceId,
      kind: 'worktree',
      name: entry.name,
      branch: entry.branch,
      path: entry.path,
      normalizedPath: normPath,
      panes: new Map(),
      focusMs: 0,
      chestsEarned: 0,
      lastWorkingAt: null
    }

    if (entry.initialState === 'working') {
      record.panes.set('__reconciled__', { state: 'working', stateStartedAt: entry.now ?? Date.now() })
      record.lastWorkingAt = entry.now ?? Date.now()
    }

    this.byListId.set(record.workspaceListId, record)
    if (entry.eventWorkspaceId) {
      this.eventToListId.set(entry.eventWorkspaceId, record.workspaceListId)
    }
    if (normPath) {
      this.pathToListId.set(normPath, record.workspaceListId)
    }
    return record
  }

  linkAlias(workspaceListId: string, eventWorkspaceId?: string, path?: string): void {
    if (eventWorkspaceId) this.eventToListId.set(eventWorkspaceId, workspaceListId)
    if (path) this.pathToListId.set(normalizePath(path), workspaceListId)
  }

  resolve(hint: { workspaceListId?: string | null; workspaceId?: string | null; path?: string | null }): KnownWorkspace | null {
    if (hint.workspaceListId && this.byListId.has(hint.workspaceListId)) {
      return this.byListId.get(hint.workspaceListId) ?? null
    }
    if (hint.workspaceId) {
      if (this.byListId.has(hint.workspaceId)) {
        return this.byListId.get(hint.workspaceId) ?? null
      }
      const mapped = this.eventToListId.get(hint.workspaceId)
      if (mapped && this.byListId.has(mapped)) {
        return this.byListId.get(mapped) ?? null
      }
    }
    if (hint.path) {
      const mapped = this.pathToListId.get(normalizePath(hint.path))
      if (mapped && this.byListId.has(mapped)) {
        return this.byListId.get(mapped) ?? null
      }
    }
    return null
  }

  remove(hint: { workspaceListId?: string | null; workspaceId?: string | null; path?: string | null }): KnownWorkspace | null {
    const ws = this.resolve(hint)
    if (!ws) return null
    this.byListId.delete(ws.workspaceListId)
    if (ws.eventWorkspaceId) this.eventToListId.delete(ws.eventWorkspaceId)
    if (ws.normalizedPath) this.pathToListId.delete(ws.normalizedPath)
    return ws
  }

  /**
   * Reconciles current worktrees against workspace.list().
   * Strictly refuses to archive missing worktrees when `truncated === true`.
   */
  reconcileList(
    workspaces: {
      id: string
      kind: 'worktree' | 'folder'
      name: string
      branch: string | null
      path: string
      status?: { state: 'working' | 'permission' | 'done' | 'active' | 'inactive' }
    }[],
    truncated: boolean,
    now: number
  ): KnownWorkspace[] {
    const seen = new Set<string>()
    for (const row of workspaces) {
      if (row.kind !== 'worktree') continue
      seen.add(row.id)
      this.registerWorkspace({
        workspaceListId: row.id,
        kind: 'worktree',
        name: row.name,
        branch: row.branch,
        path: row.path,
        initialState: row.status?.state,
        now
      })
    }

    if (truncated) {
      // Never auto-archive when the host returned a truncated workspace list
      return []
    }

    const archived: KnownWorkspace[] = []
    for (const [id, ws] of this.byListId.entries()) {
      if (!seen.has(id)) {
        this.byListId.delete(id)
        if (ws.eventWorkspaceId) this.eventToListId.delete(ws.eventWorkspaceId)
        if (ws.normalizedPath) this.pathToListId.delete(ws.normalizedPath)
        archived.push(ws)
      }
    }
    return archived
  }

  allWorktrees(): KnownWorkspace[] {
    return Array.from(this.byListId.values())
  }

  countWorkingWorktrees(): number {
    let count = 0
    for (const ws of this.byListId.values()) {
      for (const pane of ws.panes.values()) {
        if (pane.state === 'working') {
          count += 1
          break
        }
      }
    }
    return count
  }

  resetPaneBaselines(now: number): void {
    for (const ws of this.byListId.values()) {
      for (const pane of ws.panes.values()) {
        pane.stateStartedAt = now
      }
      if (ws.lastWorkingAt !== null) {
        ws.lastWorkingAt = now
      }
    }
  }
}
