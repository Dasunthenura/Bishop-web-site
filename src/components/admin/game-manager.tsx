import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, Activity, Check, ChevronRight, Download, Gamepad2, ImagePlus,
  Pencil, Plus, RefreshCw, Save, Search, ShieldCheck, Trash2, Upload, X,
} from 'lucide-react'
import { cloudAccessToken, supabase, type CatalogGame } from '../../lib/supabase'
import {
  cloudAdminArchiveGame,
  cloudAdminCreateGame,
  cloudAdminImportGames,
  cloudAdminListGames,
  cloudAdminUpdateGame,
  type AdminGameCover,
} from '../../lib/api'
import { moneyLkr } from '../../lib/game-logic'

type SubTab = 'overview' | 'all' | 'review' | 'import' | 'diagnostics'
type StatusFilter = 'all' | 'published' | 'draft' | 'archived' | 'blocked'
type Notice = { error: boolean; text: string } | null
type GameRow = CatalogGame & { id?: string; is_archived?: boolean; availability?: string; price_tier?: string }
type DiagResult = { name: string; status: 'ok' | 'warn' | 'fail'; detail: string }

const SUB_TABS: { id: SubTab; label: string }[] = [
  { id: 'overview', label: 'Games Overview' },
  { id: 'all', label: 'All Games' },
  { id: 'review', label: 'Review Game' },
  { id: 'import', label: 'Bulk Import' },
  { id: 'diagnostics', label: 'Diagnostics' },
]

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.')

/** Honest, client-side mirror of what blocks a game from the public catalog. */
function blockersFor(game: GameRow, cover?: AdminGameCover): string[] {
  if (game.is_archived) return ['Archived — hidden from the catalog']
  const blockers: string[] = []
  if (game.verification_status !== 'verified') blockers.push('Admin verification incomplete')
  if (!game.requirements_verified) blockers.push('Requirements not verified')
  if (!game.license_verified) blockers.push('Licence not confirmed')
  if (!cover) blockers.push('No cover image uploaded')
  else if (!cover.rights_verified) blockers.push('Cover rights not confirmed')
  return blockers
}

function Pill({ tone, children }: { tone: 'ok' | 'warn' | 'off' | 'info'; children: React.ReactNode }) {
  const styles = {
    ok: 'bg-emerald-50 text-emerald-deep border-emerald-200',
    warn: 'bg-amber-50 text-amber-900 border-amber-200',
    off: 'bg-mist text-muted border-line',
    info: 'bg-sky-50 text-sky-900 border-sky-200',
  }
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${styles[tone]}`}>{children}</span>
}

function emptyDraft() {
  return {
    title: '', slug: '', description: '', release_year: '', series: '', categories: '',
    platform: 'PC', developer: '', publisher: '', selling_price_lkr: '', price_tier: 'classic',
    availability: 'check_availability', license_note: 'Installation service charge only. Game license is not included.',
    license_verified: false, requirements_verified: false, verification_status: 'pending_verification',
    is_featured: false, is_published: false, minimum_requirements: '{}', recommended_requirements: '{}',
  }
}

export function GameManager() {
  const [tab, setTab] = useState<SubTab>('overview')
  const [rows, setRows] = useState<GameRow[]>([])
  const [covers, setCovers] = useState<Record<string, AdminGameCover>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  const [draft, setDraft] = useState<ReturnType<typeof emptyDraft> | null>(null)
  const [draftId, setDraftId] = useState<string | null>(null)
  const [images, setImages] = useState<Record<string, unknown>[]>([])

  const [reviewSlug, setReviewSlug] = useState('')

  const [importText, setImportText] = useState('')
  const [importPreview, setImportPreview] = useState<{ valid: Record<string, unknown>[]; errors: string[] } | null>(null)

  const [diag, setDiag] = useState<DiagResult[] | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = await cloudAccessToken()
      const result = await cloudAdminListGames(token)
      setRows((result.games || []) as GameRow[])
      setCovers(result.covers || {})
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const stats = useMemo(() => {
    const published = rows.filter((row) => row.is_published && !row.is_archived)
    const archived = rows.filter((row) => row.is_archived)
    const drafts = rows.filter((row) => !row.is_published && !row.is_archived)
    const blocked = drafts.filter((row) => blockersFor(row, covers[row.slug]).length > 0)
    const ready = drafts.filter((row) => blockersFor(row, covers[row.slug]).length === 0)
    return { total: rows.length, published: published.length, drafts: drafts.length, archived: archived.length, blocked: blocked.length, ready: ready.length }
  }, [rows, covers])

  const blockerBreakdown = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of rows) {
      if (row.is_archived) continue
      for (const blocker of blockersFor(row, covers[row.slug])) counts.set(blocker, (counts.get(blocker) || 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [rows, covers])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows.filter((row) => {
      const blockers = blockersFor(row, covers[row.slug])
      if (statusFilter === 'published' && !(row.is_published && !row.is_archived)) return false
      if (statusFilter === 'draft' && (row.is_published || row.is_archived)) return false
      if (statusFilter === 'archived' && !row.is_archived) return false
      if (statusFilter === 'blocked' && (row.is_archived || blockers.length === 0)) return false
      if (!query) return true
      return [row.title, row.slug, row.series, row.developer, row.publisher]
        .filter(Boolean).some((value) => String(value).toLowerCase().includes(query))
    })
  }, [rows, covers, search, statusFilter])

  const reviewGame = useMemo(() => rows.find((row) => row.slug === reviewSlug) || null, [rows, reviewSlug])

  const run = async (action: () => Promise<void>, successText?: string) => {
    setBusy(true)
    setNotice(null)
    try {
      await action()
      if (successText) setNotice({ error: false, text: successText })
    } catch (err) {
      setNotice({ error: true, text: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  const saveRow = (id: string | null, payload: Record<string, unknown>) => run(async () => {
    const token = await cloudAccessToken()
    if (id) await cloudAdminUpdateGame(token, id, payload)
    else await cloudAdminCreateGame(token, payload)
    await load()
    setDraft(null)
    setDraftId(null)
  }, id ? 'Game saved.' : 'Game created as a draft.')

  const patchRow = (game: GameRow, payload: Record<string, unknown>, successText: string) =>
    run(async () => {
      if (!game.id) throw new Error('This game has no saved record yet.')
      const token = await cloudAccessToken()
      await cloudAdminUpdateGame(token, game.id, payload)
      await load()
    }, successText)

  const archiveRow = (game: GameRow) => {
    if (!window.confirm(`Archive “${game.title}”? It is removed from the public catalog but kept in staff records.`)) return
    run(async () => {
      if (!game.id) throw new Error('This game has no saved record yet.')
      const token = await cloudAccessToken()
      await cloudAdminArchiveGame(token, game.id)
      await load()
    }, `${game.title} archived.`)
  }

  const beginEdit = (game?: GameRow) => {
    if (game) {
      setDraftId(game.id || null)
      setDraft({
        title: game.title || '', slug: game.slug || '', description: game.description || '',
        release_year: game.release_year ? String(game.release_year) : '', series: game.series || '',
        categories: Array.isArray(game.categories) ? game.categories.join(', ') : String(game.categories || ''),
        platform: game.platform || 'PC', developer: game.developer || '', publisher: game.publisher || '',
        selling_price_lkr: game.selling_price_lkr != null ? String(game.selling_price_lkr) : '',
        price_tier: (game as GameRow & { price_tier?: string }).price_tier || 'classic',
        availability: (game as GameRow).availability || 'check_availability',
        license_note: game.license_note || '', license_verified: Boolean(game.license_verified),
        requirements_verified: Boolean(game.requirements_verified),
        verification_status: game.verification_status || 'pending_verification',
        is_featured: Boolean(game.is_featured), is_published: Boolean(game.is_published),
        minimum_requirements: JSON.stringify(game.minimum_requirements || {}, null, 2),
        recommended_requirements: JSON.stringify(game.recommended_requirements || {}, null, 2),
      })
      loadImages(game.id)
    } else {
      setDraftId(null)
      setDraft(emptyDraft())
      setImages([])
    }
  }

  const loadImages = async (id?: string) => {
    if (!id || !supabase) { setImages([]); return }
    const result = await supabase.from('game_images').select('*').eq('game_id', id).order('sort_order')
    if (result.error) setNotice({ error: true, text: result.error.message })
    else setImages((result.data || []) as Record<string, unknown>[])
  }

  const uploadImage = async (file: File | undefined, kind: 'cover' | 'screenshot', gameId?: string) => {
    const targetId = gameId || draftId
    if (!file || !supabase || !targetId) { setNotice({ error: true, text: 'Save the game first, then upload images.' }); return }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setNotice({ error: true, text: 'Image must be JPG, PNG or WebP up to 5 MB.' }); return
    }
    await run(async () => {
      const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
      const bucket = kind === 'cover' ? 'game-covers' : 'game-screenshots'
      const path = `${targetId}/${crypto.randomUUID()}.${ext}`
      const put = await supabase!.storage.from(bucket).upload(path, file, { contentType: file.type })
      if (put.error) throw new Error(put.error.message)
      const record = await supabase!.from('game_images')
        .insert({ game_id: targetId, storage_path: path, image_kind: kind, alt_text: `${draft?.title || 'Game'} ${kind}` })
        .select('*').single()
      if (record.error) {
        await supabase!.storage.from(bucket).remove([path])
        throw new Error(record.error.message)
      }
      await loadImages(targetId)
    }, 'Image uploaded. Confirm its rights before it can gate publishing.')
  }

  const toggleImageRights = async (image: Record<string, unknown>, verified: boolean) => run(async () => {
    if (!supabase || !image.id) return
    const result = await supabase.from('game_images').update({ rights_verified: verified }).eq('id', String(image.id))
    if (result.error) throw new Error(result.error.message)
    if (draftId) await loadImages(draftId)
    await load()
  }, verified ? 'Image rights confirmed.' : 'Image rights marked unconfirmed.')

  const removeImage = async (image: Record<string, unknown>) => {
    if (!window.confirm('Remove this image from the game?')) return
    await run(async () => {
      if (!supabase || !image.id) return
      const bucket = image.image_kind === 'cover' ? 'game-covers' : 'game-screenshots'
      const result = await supabase.from('game_images').delete().eq('id', String(image.id))
      if (result.error) throw new Error(result.error.message)
      await supabase.storage.from(bucket).remove([String(image.storage_path)])
      if (draftId) await loadImages(draftId)
      await load()
    }, 'Image removed.')
  }

  const previewImport = () => {
    setNotice(null)
    try {
      const parsed = JSON.parse(importText)
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.games) ? parsed.games : null
      if (!list) throw new Error('Paste a JSON array of game records (or { "games": [...] }).')
      const valid: Record<string, unknown>[] = []
      const errors: string[] = []
      list.forEach((entry: Record<string, unknown>, index: number) => {
        if (!entry || typeof entry !== 'object') errors.push(`#${index + 1}: not an object.`)
        else if (!String(entry.title || '').trim()) errors.push(`#${index + 1}: missing title.`)
        else valid.push(entry)
      })
      setImportPreview({ valid, errors })
    } catch (err) {
      setNotice({ error: true, text: errorMessage(err) })
    }
  }

  const runImport = () => run(async () => {
    if (!importPreview || !importPreview.valid.length) throw new Error('Preview the import first.')
    const token = await cloudAccessToken()
    const result = await cloudAdminImportGames(token, importPreview.valid)
    await load()
    const skipped = result.skipped?.length ? ` · ${result.skipped.length} skipped: ${result.skipped.map((item) => `${item.slug} (${item.error})`).join('; ')}` : ''
    setNotice({
      error: false,
      text: `${result.imported.length} game(s) imported (${result.imported.filter((item) => item.action === 'created').length} new, ${result.imported.filter((item) => item.action === 'updated').length} updated)${skipped}`,
    })
    setImportText('')
    setImportPreview(null)
  })

  const downloadTemplate = () => {
    const template = [
      {
        slug: 'example-game-2024', title: 'Example Game', release_year: 2024, series: 'Example Series',
        categories: ['Shooting'], platform: 'PC', developer: 'Studio', publisher: 'Publisher',
        selling_price_lkr: 100, price_tier: 'classic',
        minimum_requirements: { os: 'Windows 10', cpu: 'Intel i5', ram: '8 GB', gpu: 'GTX 1050', storage: '60 GB' },
        recommended_requirements: { os: 'Windows 10', cpu: 'Intel i7', ram: '16 GB', gpu: 'GTX 1660', storage: '60 GB' },
        license_note: 'Installation service charge only. Game license is not included.',
      },
    ]
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'bishop-games-import-template.json'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const runDiagnostics = () => run(async () => {
    const results: DiagResult[] = []
    try {
      const token = await cloudAccessToken()
      const admin = await cloudAdminListGames(token)
      results.push({ name: 'Admin catalog endpoint (/api/admin/games)', status: 'ok', detail: `${admin.games.length} records readable with staff credentials.` })
      setRows(admin.games as GameRow[])
      setCovers(admin.covers || {})
    } catch (err) {
      results.push({ name: 'Admin catalog endpoint (/api/admin/games)', status: 'fail', detail: errorMessage(err) })
    }
    try {
      const view = await supabase!.from('public_games').select('id', { count: 'exact', head: true })
      if (view.error) throw new Error(view.error.message)
      results.push({ name: 'Public games view (public_games)', status: 'ok', detail: `${view.count ?? 0} games currently visible to visitors.` })
    } catch (err) {
      results.push({ name: 'Public games view (public_games)', status: 'fail', detail: errorMessage(err) })
    }
    try {
      const images = await supabase!.from('game_images').select('image_kind, rights_verified').limit(500)
      if (images.error) throw new Error(images.error.message)
      const list = images.data || []
      const coversTotal = list.filter((item) => item.image_kind === 'cover').length
      const coversOk = list.filter((item) => item.image_kind === 'cover' && item.rights_verified).length
      results.push({
        name: 'Cover images with confirmed rights',
        status: coversOk > 0 ? 'ok' : 'warn',
        detail: `${coversOk} of ${coversTotal} covers rights-confirmed (a game needs one to publish).`,
      })
    } catch (err) {
      results.push({ name: 'Cover images with confirmed rights', status: 'fail', detail: errorMessage(err) })
    }
    results.push({
      name: 'Games ready to publish',
      status: stats.ready > 0 ? 'ok' : 'warn',
      detail: `${stats.ready} draft(s) pass every verification check · ${stats.blocked} still blocked.`,
    })
    try {
      const response = await fetch('/api/site', { cache: 'no-store' })
      const data = await response.json()
      results.push({
        name: 'Public site API (/api/site)',
        status: data.gamesError ? 'warn' : 'ok',
        detail: data.gamesError ? `Games error surfaced honestly: ${data.gamesError}` : `Serving ${Array.isArray(data.games) ? data.games.length : 0} published game(s).`,
      })
    } catch (err) {
      results.push({ name: 'Public site API (/api/site)', status: 'fail', detail: errorMessage(err) })
    }
    setDiag(results)
  })

  const coverSrc = (game: GameRow) => {
    const cover = covers[game.slug]
    if (game.cover_url) return game.cover_url
    if (cover?.storage_path && supabase) return supabase.storage.from('game-covers').getPublicUrl(cover.storage_path).data.publicUrl
    return null
  }

  const draftGame = draftId ? rows.find((row) => row.id === draftId) : undefined
  const draftBlockers = draftGame ? blockersFor(draftGame, covers[draftGame.slug]) : []

  /* --------------------------------- render -------------------------------- */
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {SUB_TABS.map((item) => (
          <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-pressed={tab === item.id}
            className={'btn btn-sm ' + (tab === item.id ? 'btn-primary' : 'btn-ghost')}>
            {item.label}
          </button>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {notice && (
        <div className="service-notice" data-error={notice.error} role={notice.error ? 'alert' : 'status'}>
          {notice.error ? <AlertTriangle size={16} /> : <Check size={16} />}
          <span>{notice.text}</span>
        </div>
      )}
      {error && (
        <div className="service-notice" data-error role="alert">
          <AlertTriangle size={16} /><span>{error}</span>
        </div>
      )}

      {loading && !rows.length ? (
        <p className="service-empty">Loading the games catalog…</p>
      ) : (
        <>
          {/* ------------------------------ overview ----------------------------- */}
          {tab === 'overview' && (
            <div className="grid gap-4">
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  ['Total games', stats.total], ['Published', stats.published], ['Drafts', stats.drafts],
                  ['Ready to publish', stats.ready], ['Blocked', stats.blocked], ['Archived', stats.archived],
                ].map(([label, value]) => (
                  <div key={String(label)} className="card p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
                    <p className="mt-1 text-2xl font-black">{value}</p>
                  </div>
                ))}
              </div>

              <div className="card p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold"><ShieldCheck size={15} /> Why games stay hidden</h3>
                <p className="mt-1 text-xs text-slate-body">
                  A game only appears publicly when every check passes: admin verification, verified requirements,
                  confirmed licence and a cover image with confirmed rights. This is why the catalog can look empty
                  while drafts exist — nothing is silently deleted.
                </p>
                <ul className="mt-3 grid gap-1.5">
                  {blockerBreakdown.length === 0 && <li className="text-xs text-muted">No blockers — every non-archived game is publishable.</li>}
                  {blockerBreakdown.map(([label, count]) => (
                    <li key={label} className="flex items-center justify-between rounded-lg bg-mist px-3 py-2 text-xs">
                      <span className="font-medium">{label}</span>
                      <span className="font-tabular font-bold">{count}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn btn-primary btn-sm" onClick={() => setTab('review')}>Review a game <ChevronRight size={14} /></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => { setTab('all'); setStatusFilter('blocked') }}>See blocked drafts</button>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------- all ------------------------------- */}
          {tab === 'all' && (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, slug, series…"
                    className="field w-full pl-9 text-sm" />
                </div>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className="field h-11 w-auto text-sm">
                  <option value="all">All statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Drafts</option>
                  <option value="blocked">Blocked</option>
                  <option value="archived">Archived</option>
                </select>
                <button className="btn btn-primary btn-sm" onClick={() => beginEdit()}><Plus size={14} /> Add game</button>
              </div>

              <div className="grid gap-2">
                {filtered.map((game) => {
                  const blockers = blockersFor(game, covers[game.slug])
                  const src = coverSrc(game)
                  return (
                    <article key={game.id || game.slug} className="card flex flex-wrap items-center gap-3 p-3">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-mist">
                        {src ? <img src={src} alt="" className="h-full w-full object-cover" /> :
                          <span className="grid h-full w-full place-items-center text-muted"><Gamepad2 size={18} /></span>}
                      </div>
                      <div className="min-w-[180px] flex-1">
                        <strong className="block truncate text-sm">{game.title}</strong>
                        <p className="truncate font-mono text-[11px] text-muted">{game.slug}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {game.is_archived ? <Pill tone="off">Archived</Pill>
                            : game.is_published ? <Pill tone="ok"><Check size={10} /> Published</Pill>
                              : <Pill tone="warn">Draft</Pill>}
                          <Pill tone="info">{game.selling_price_lkr != null ? moneyLkr(Number(game.selling_price_lkr)) : 'On request'}</Pill>
                          {blockers.length > 0 && !game.is_archived && <Pill tone="warn">{blockers.length} blocker{blockers.length > 1 ? 's' : ''}</Pill>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!game.is_archived && !game.is_published && (
                          <button className="btn btn-primary btn-sm" disabled={busy || blockers.length > 0}
                            title={blockers.length ? blockers.join('; ') : 'Publish to the public catalog'}
                            onClick={() => void patchRow(game, { is_published: true }, `${game.title} is now published.`)}>
                            Publish
                          </button>
                        )}
                        {!game.is_archived && game.is_published && (
                          <button className="btn btn-ghost btn-sm" disabled={busy}
                            onClick={() => void patchRow(game, { is_published: false }, `${game.title} moved back to draft.`)}>
                            Unpublish
                          </button>
                        )}
                        <button className="btn btn-ghost btn-sm"
                          onClick={() => { setReviewSlug(game.slug); setDraft(null); setDraftId(null); setTab('review') }}>
                          Review
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => beginEdit(game)}>
                          <Pencil size={13} /> Edit
                        </button>
                        {!game.is_archived && (
                          <button className="btn btn-ghost btn-sm" aria-label={`Archive ${game.title}`} onClick={() => archiveRow(game)}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      {blockers.length > 0 && !game.is_archived && (
                        <p className="w-full text-[11.5px] text-amber-800">Blocked: {blockers.join(' · ')}</p>
                      )}
                    </article>
                  )
                })}
                {!filtered.length && <p className="service-empty">No games match this filter.</p>}
              </div>
            </div>
          )}

          {/* ------------------------------- review ----------------------------- */}
          {tab === 'review' && (
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-slate-body">Game to review</label>
                <select value={reviewSlug} onChange={(event) => { setReviewSlug(event.target.value); setDraftId(null); setDraft(null) }} className="field h-11 w-auto max-w-[320px] text-sm">
                  <option value="">Choose a game…</option>
                  {rows.map((row) => <option key={row.id || row.slug} value={row.slug}>{row.title}</option>)}
                </select>
                {reviewGame && (
                  <button className="btn btn-ghost btn-sm" onClick={() => beginEdit(reviewGame)}>
                    <Pencil size={13} /> Edit details
                  </button>
                )}
              </div>

              {!reviewGame && <p className="service-empty">Pick a game to run the one-click verification review.</p>}

              {reviewGame && (() => {
                const blockers = blockersFor(reviewGame, covers[reviewGame.slug])
                const src = coverSrc(reviewGame)
                const checks: { label: string; done: boolean; action?: React.ReactNode }[] = [
                  {
                    label: 'Admin verification (release, identity, specification facts)',
                    done: reviewGame.verification_status === 'verified',
                    action: (
                      <button className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => void patchRow(reviewGame, { verification_status: reviewGame.verification_status === 'verified' ? 'pending_verification' : 'verified' },
                          reviewGame.verification_status === 'verified' ? 'Verification reopened.' : 'Marked as verified.')}>
                        {reviewGame.verification_status === 'verified' ? 'Reopen' : 'Mark verified'}
                      </button>
                    ),
                  },
                  {
                    label: 'System requirements recorded and verified',
                    done: Boolean(reviewGame.requirements_verified),
                    action: (
                      <button className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => void patchRow(reviewGame, { requirements_verified: !reviewGame.requirements_verified },
                          reviewGame.requirements_verified ? 'Requirements marked unverified.' : 'Requirements marked verified.')}>
                        {reviewGame.requirements_verified ? 'Reopen' : 'Mark verified'}
                      </button>
                    ),
                  },
                  {
                    label: 'Game licence status confirmed (you provide the licence)',
                    done: Boolean(reviewGame.license_verified),
                    action: (
                      <button className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => void patchRow(reviewGame, { license_verified: !reviewGame.license_verified },
                          reviewGame.license_verified ? 'Licence reopened.' : 'Licence confirmed.')}>
                        {reviewGame.license_verified ? 'Reopen' : 'Confirm'}
                      </button>
                    ),
                  },
                  {
                    label: 'Cover image uploaded with confirmed rights',
                    done: Boolean(covers[reviewGame.slug]?.rights_verified),
                    action: (
                      <label className="btn btn-ghost btn-sm cursor-pointer">
                        <ImagePlus size={13} /> Upload cover
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                          onChange={(event) => void uploadImage(event.target.files?.[0], 'cover', reviewGame.id)} />
                      </label>
                    ),
                  },
                ]

                return (
                  <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                    <div className="card p-4">
                      <h3 className="text-sm font-bold">Verification checklist — {reviewGame.title}</h3>
                      <ul className="mt-3 grid gap-2">
                        {checks.map((check) => (
                          <li key={check.label} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-mist/50 px-3 py-2.5">
                            <span className="flex items-center gap-2 text-xs font-medium">
                              {check.done ? <Check size={14} className="text-emerald-deep" /> : <AlertTriangle size={14} className="text-amber-600" />}
                              {check.label}
                            </span>
                            <span className="flex items-center gap-1.5">
                              <Pill tone={check.done ? 'ok' : 'warn'}>{check.done ? 'Done' : 'Pending'}</Pill>
                              {check.action}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {blockers.length === 0 ? (
                        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                          Every check passed. {reviewGame.is_published ? 'This game is live in the public catalog.' : 'You can publish it now.'}
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          Still blocked: {blockers.join(' · ')}. Publishing stays disabled until every check passes — this
                          keeps unverified titles out of the public catalog instead of pretending they are ready.
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap gap-2">
                        {!reviewGame.is_published ? (
                          <button className="btn btn-primary btn-sm" disabled={busy || blockers.length > 0}
                            title={blockers.length ? blockers.join('; ') : undefined}
                            onClick={() => void patchRow(reviewGame, { is_published: true }, `${reviewGame.title} is now published.`)}>
                            Publish game
                          </button>
                        ) : (
                          <button className="btn btn-ghost btn-sm" disabled={busy}
                            onClick={() => void patchRow(reviewGame, { is_published: false }, `${reviewGame.title} moved back to draft.`)}>
                            Unpublish
                          </button>
                        )}
                        <button className="btn btn-ghost btn-sm" onClick={() => beginEdit(reviewGame)}><Pencil size={13} /> Full edit form</button>
                      </div>
                    </div>

                    <div className="card p-4">
                      <h3 className="text-sm font-bold">Cover & screenshots</h3>
                      {src ? (
                        <img src={src} alt={`Cover of ${reviewGame.title}`} className="mt-3 aspect-[4/3] w-full rounded-lg object-cover" />
                      ) : (
                        <div className="mt-3 grid aspect-[4/3] place-items-center rounded-lg bg-mist text-[11px] text-muted">No cover yet</div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <label className="btn btn-ghost btn-sm cursor-pointer">
                          <Upload size={13} /> Cover
                          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                            onChange={(event) => void uploadImage(event.target.files?.[0], 'cover', reviewGame.id)} />
                        </label>
                        <label className="btn btn-ghost btn-sm cursor-pointer">
                          <Upload size={13} /> Screenshot
                          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                            onChange={(event) => void uploadImage(event.target.files?.[0], 'screenshot', reviewGame.id)} />
                        </label>
                      </div>
                      <ImageLibrary gameId={reviewGame.id} onImagesChanged={() => { void load(); if (reviewGame.id) void loadImages(reviewGame.id) }} />
                    </div>
                  </div>
                )
              })()}
            </div>
          )}

          {/* ------------------------------- import ----------------------------- */}
          {tab === 'import' && (
            <div className="grid gap-4">
              <div className="card p-4">
                <h3 className="text-sm font-bold">Bulk import methods</h3>
                <ol className="mt-3 grid gap-2 text-xs leading-5 text-slate-body">
                  <li className="rounded-xl border border-line bg-mist/50 p-3">
                    <strong>Method 1 — Generate a game list:</strong> download the JSON template, fill it in, and send it
                    to Bishop for import.{' '}
                    <button className="font-semibold text-emerald-deep underline" onClick={downloadTemplate}>Download template</button>
                  </li>
                  <li className="rounded-xl border border-line bg-mist/50 p-3">
                    <strong>Method 2 — Import a JSON list:</strong> paste a JSON array below, preview it, then import.
                    New games are always created as drafts.
                  </li>
                  <li className="rounded-xl border border-line bg-mist/50 p-3">
                    <strong>Method 3 — Add one game:</strong>{' '}
                    <button className="font-semibold text-emerald-deep underline" onClick={() => beginEdit()}>open the single-game form</button>.
                  </li>
                  <li className="rounded-xl border border-line bg-mist/50 p-3">
                    <strong>Method 4 — Review imported games:</strong>{' '}
                    <button className="font-semibold text-emerald-deep underline" onClick={() => setTab('review')}>open the review checklist</button>{' '}
                    and confirm requirements, licence and cover rights one by one.
                  </li>
                  <li className="rounded-xl border border-line bg-mist/50 p-3">
                    <strong>Method 5 — Publish approved games:</strong> publishing is enabled per game only when every
                    verification check passes (see the review tab).
                  </li>
                </ol>
              </div>

              <div className="card p-4">
                <h3 className="text-sm font-bold">Method 2 — paste JSON</h3>
                <textarea value={importText} onChange={(event) => { setImportText(event.target.value); setImportPreview(null) }}
                  rows={8} spellCheck={false}
                  placeholder={'[\n  { "slug": "my-game-2024", "title": "My Game", "release_year": 2024, "series": "My Series", "selling_price_lkr": 100 }\n]'}
                  className="field mt-2 w-full font-mono text-xs" />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button className="btn btn-ghost btn-sm" onClick={previewImport} disabled={!importText.trim()}>Preview</button>
                  <button className="btn btn-primary btn-sm" disabled={busy || !importPreview?.valid.length} onClick={() => void runImport()}>
                    Import {importPreview?.valid.length ?? 0} game(s)
                  </button>
                </div>
                {importPreview && (
                  <div className="mt-3 text-xs">
                    <p className="font-semibold text-emerald-deep">{importPreview.valid.length} valid record(s)</p>
                    {importPreview.errors.length > 0 && (
                      <ul className="mt-1 grid gap-0.5 text-amber-800">
                        {importPreview.errors.map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ----------------------------- diagnostics -------------------------- */}
          {tab === 'diagnostics' && (
            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-body">
                  Runs read-only checks against the staff endpoint, the public view, the image library and the site API.
                </p>
                <button className="btn btn-primary btn-sm" onClick={() => void runDiagnostics()} disabled={busy}>
                  <Activity size={14} /> Run diagnostics
                </button>
              </div>
              {diag === null && <p className="service-empty">No diagnostics run yet.</p>}
              {diag?.map((result) => (
                <div key={result.name} className="card flex flex-wrap items-start gap-3 p-3.5">
                  <span className="mt-0.5">
                    {result.status === 'ok' ? <Check size={16} className="text-emerald-deep" />
                      : result.status === 'warn' ? <AlertTriangle size={16} className="text-amber-600" />
                        : <X size={16} className="text-red-600" />}
                  </span>
                  <div className="min-w-[220px] flex-1">
                    <p className="text-sm font-bold">{result.name}</p>
                    <p className="text-xs text-slate-body">{result.detail}</p>
                  </div>
                  <Pill tone={result.status === 'ok' ? 'ok' : result.status === 'warn' ? 'warn' : 'off'}>
                    {result.status.toUpperCase()}
                  </Pill>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ------------------------------ edit modal ----------------------------- */}
      {draft && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-ink/50 p-3" role="dialog" aria-modal="true" aria-label="Game editor">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold">{draftId ? 'Edit game' : 'Add game (saved as draft)'}</h3>
              <button className="grid h-9 w-9 place-items-center rounded-full bg-mist" aria-label="Close"
                onClick={() => { setDraft(null); setDraftId(null) }}><X size={16} /></button>
            </div>

            {draftId && draftBlockers.length > 0 && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[11.5px] text-amber-900">
                Publishing is blocked until: {draftBlockers.join('; ')}.
              </p>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-body sm:col-span-2">Title *
                <input className="field mt-1 text-sm" required value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">URL slug *
                <input className="field mt-1 font-mono text-sm" required value={draft.slug}
                  onChange={(event) => setDraft({ ...draft, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">Release year
                <input className="field mt-1 text-sm" inputMode="numeric" value={draft.release_year}
                  onChange={(event) => setDraft({ ...draft, release_year: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">Series
                <input className="field mt-1 text-sm" value={draft.series}
                  onChange={(event) => setDraft({ ...draft, series: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">Categories (comma-separated)
                <input className="field mt-1 text-sm" value={draft.categories}
                  onChange={(event) => setDraft({ ...draft, categories: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">Developer
                <input className="field mt-1 text-sm" value={draft.developer}
                  onChange={(event) => setDraft({ ...draft, developer: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">Publisher
                <input className="field mt-1 text-sm" value={draft.publisher}
                  onChange={(event) => setDraft({ ...draft, publisher: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">Service price (LKR)
                <input className="field mt-1 text-sm" inputMode="numeric" value={draft.selling_price_lkr}
                  onChange={(event) => setDraft({ ...draft, selling_price_lkr: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body">Price tier
                <select className="field mt-1 text-sm" value={draft.price_tier}
                  onChange={(event) => setDraft({ ...draft, price_tier: event.target.value })}>
                  <option value="classic">Classic</option><option value="modern">Modern</option><option value="custom">Custom</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-body sm:col-span-2">Description
                <textarea className="field mt-1 min-h-[70px] text-sm" rows={3} value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body sm:col-span-2">Minimum requirements (JSON)
                <textarea className="field mt-1 font-mono text-xs" rows={3} value={draft.minimum_requirements}
                  onChange={(event) => setDraft({ ...draft, minimum_requirements: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body sm:col-span-2">Recommended requirements (JSON)
                <textarea className="field mt-1 font-mono text-xs" rows={3} value={draft.recommended_requirements}
                  onChange={(event) => setDraft({ ...draft, recommended_requirements: event.target.value })} />
              </label>
              <label className="text-xs font-semibold text-slate-body sm:col-span-2">Licence note
                <input className="field mt-1 text-sm" value={draft.license_note}
                  onChange={(event) => setDraft({ ...draft, license_note: event.target.value })} />
              </label>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {([
                ['requirements_verified', 'Requirements verified'],
                ['license_verified', 'Licence confirmed'],
                ['is_featured', 'Feature in the store'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-xs font-semibold text-slate-body">
                  <input type="checkbox" checked={Boolean(draft[key])}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })} />
                  {label}
                </label>
              ))}
              <label className="text-xs font-semibold text-slate-body">Verification status
                <select className="field mt-1 text-sm" value={draft.verification_status}
                  onChange={(event) => setDraft({ ...draft, verification_status: event.target.value })}>
                  <option value="pending_verification">Pending verification</option>
                  <option value="verified">Verified</option>
                </select>
              </label>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-primary btn-sm" disabled={busy}
                onClick={() => {
                  let minimum: unknown; let recommended: unknown
                  try { minimum = JSON.parse(draft.minimum_requirements || '{}') } catch { setNotice({ error: true, text: 'Minimum requirements must be valid JSON.' }); return }
                  try { recommended = JSON.parse(draft.recommended_requirements || '{}') } catch { setNotice({ error: true, text: 'Recommended requirements must be valid JSON.' }); return }
                  void saveRow(draftId, {
                    ...draft,
                    release_year: draft.release_year ? Number(draft.release_year) : null,
                    selling_price_lkr: draft.selling_price_lkr ? Number(draft.selling_price_lkr) : null,
                    minimum_requirements: minimum,
                    recommended_requirements: recommended,
                    categories: draft.categories.split(',').map((item) => item.trim()).filter(Boolean),
                    is_published: false, // publishing happens from the review tab after checks pass
                  })
                }}>
                <Save size={14} /> Save
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => { setDraft(null); setDraftId(null) }}>Cancel</button>
            </div>
            <p className="mt-2 text-[11px] text-muted">
              Saves are always drafts. Publishing runs the full verification gate server-side.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

/** Image library for a saved game: cover/screenshot thumbnails with rights toggles. */
function ImageLibrary({ gameId, onImagesChanged }: { gameId?: string; onImagesChanged: () => void }) {
  const [images, setImages] = useState<Record<string, unknown>[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!gameId || !supabase) { setImages([]); return }
    supabase.from('game_images').select('*').eq('game_id', gameId).order('sort_order').then(({ data, error }) => {
      if (!active) return
      if (error) setError(error.message)
      else setImages((data || []) as Record<string, unknown>[])
    })
    return () => { active = false }
  }, [gameId, onImagesChanged])

  if (!gameId) return <p className="mt-3 text-[11.5px] text-muted">Save the game first to manage images.</p>
  if (error) return <p className="mt-3 text-[11.5px] text-red-700">{error}</p>

  return (
    <div className="mt-3 grid gap-2">
      {!images.length && <p className="text-[11.5px] text-muted">No images uploaded yet.</p>}
      {images.map((image) => {
        const bucket = image.image_kind === 'cover' ? 'game-covers' : 'game-screenshots'
        const src = supabase ? supabase.storage.from(bucket).getPublicUrl(String(image.storage_path)).data.publicUrl : ''
        return (
          <figure key={String(image.id)} className="rounded-xl border border-line p-2">
            <img src={src} alt={String(image.alt_text || '')} className="h-24 w-full rounded-lg object-cover" />
            <figcaption className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted">
              <span>{String(image.image_kind)}</span>
              <span className="flex items-center gap-2">
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={Boolean(image.rights_verified)}
                    onChange={(event) => {
                      if (!supabase) return
                      supabase.from('game_images').update({ rights_verified: event.target.checked })
                        .eq('id', String(image.id))
                        .then(({ error }) => {
                          if (error) setError(error.message)
                          else setImages((list) => list.map((item) => item.id === image.id ? { ...item, rights_verified: event.target.checked } : item))
                          onImagesChanged()
                        })
                    }} />
                  Rights confirmed
                </label>
                <button type="button" aria-label="Remove image" className="text-muted hover:text-red-600"
                  onClick={() => {
                    const sb = supabase
                    if (!sb || !window.confirm('Remove this image?')) return
                    const bucketName = image.image_kind === 'cover' ? 'game-covers' : 'game-screenshots'
                    sb.from('game_images').delete().eq('id', String(image.id)).then(({ error }) => {
                      if (error) { setError(error.message); return }
                      void sb.storage.from(bucketName).remove([String(image.storage_path)])
                      setImages((list) => list.filter((item) => item.id !== image.id))
                      onImagesChanged()
                    })
                  }}>
                  <Trash2 size={12} />
                </button>
              </span>
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}
