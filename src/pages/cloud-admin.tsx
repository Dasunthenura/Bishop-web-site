import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Activity, Boxes, Briefcase, ClipboardList, Download, Gamepad2, ImagePlus, KeyRound, LayoutDashboard, LogOut, Package, Plus, RefreshCw, Save, Settings, ShieldAlert, Trash2, Upload, Wrench } from 'lucide-react'
import { adminRoleForUser, cloudAccessToken, cloudSignIn, cloudSignOut, currentCloudAdmin, supabase, supabaseConfigured } from '../lib/supabase'
import { cloudAdminArchiveProduct, cloudAdminArchiveWork, cloudAdminCreateProduct, cloudAdminCreateWork, cloudAdminListProducts, cloudAdminListWorks, cloudAdminUpdateProduct, cloudAdminUpdateWork, isMissingApi, type CloudWorkRecord } from '../lib/api'
import type { Product } from '../lib/types'
import { downloadProductTemplate, exportProducts, previewProductImport } from '../lib/product-spreadsheet'
import { GameManager } from '../components/admin/game-manager'
import { ServiceManager, type ServiceAdminAdapter, type AdminService } from '../components/admin/service-manager'
import { serviceRowFromPackage, type ServiceBookingStatus } from '../lib/services'

type Tab = 'overview' | 'products' | 'categories' | 'games' | 'services' | 'repairs' | 'software' | 'works' | 'warranties' | 'import' | 'settings'
type Row = Record<string, any>
const tabs: { id: Tab; label: string; Icon: typeof Package }[] = [
  { id: 'overview', label: 'Dashboard', Icon: LayoutDashboard }, { id: 'products', label: 'Products', Icon: Package },
  { id: 'categories', label: 'Categories', Icon: Boxes }, { id: 'games', label: 'PC Games', Icon: Gamepad2 },
  { id: 'services', label: 'Services & Bookings', Icon: Wrench },
  { id: 'repairs', label: 'Repair Jobs', Icon: Wrench }, { id: 'software', label: 'Software Projects', Icon: ClipboardList }, { id: 'works', label: 'Work Showcase', Icon: Briefcase },
  { id: 'warranties', label: 'Warranty', Icon: KeyRound }, { id: 'import', label: 'Import / Export', Icon: Upload },
  { id: 'settings', label: 'Website Settings', Icon: Settings },
]
const repairStatuses = ['job_received','diagnosing','waiting_customer_approval','waiting_parts','repair_in_progress','quality_testing','repair_completed','ready_for_collection','collected','cancelled']
const projectStatuses = ['project_received','requirements_analysis','ui_ux_design','development','testing','client_review','deployment','completed','on_hold']
const availabilityOptions = ['in_stock','out_of_stock','check_availability']
const emptyProduct = () => ({ sku:'', name:'', brand:'', category_id:'', subcategory:'', description:'', selling_price_lkr:'', proposed_price_lkr:'', price_approved:false, stock_quantity:'', availability:'check_availability', warranty:'', is_featured:false, is_published:false, specifications:'{}' })
const randomCode = (prefix: 'BT'|'SW'|'WR') => {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  return `${prefix}-${Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('').toUpperCase()}`
}
const hashCode = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2,'0')).join('')
const referenceHint = (value:string) => `${value.slice(0,2)}-••••••-${value.slice(-6)}`
const fmt = (value: unknown) => value == null || value === '' ? '—' : String(value)

export default function CloudAdminPage() {
  const [admin, setAdmin] = useState<{id:string; email:string} | null>(null)
  const [authBusy, setAuthBusy] = useState(true)
  const [tab, setTab] = useState<Tab>('overview')
  const [rows, setRows] = useState<Row[]>([])
  const [categories, setCategories] = useState<Row[]>([])
  const [productImageCounts, setProductImageCounts] = useState<Record<string,number>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<Row | null>(null)
  const [showProductForm, setShowProductForm] = useState(false)
  const [productDraft, setProductDraft] = useState<Row>(emptyProduct())
  const [trackingCode, setTrackingCode] = useState('')
  const [importRows, setImportRows] = useState<Awaited<ReturnType<typeof previewProductImport>> | null>(null)
  const importFile = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!supabase) { setAuthBusy(false); return }
    let active = true
    currentCloudAdmin().then(value => { if(active) setAdmin(value) }).catch(err => { if(active) setError(err.message) }).finally(() => { if(active) setAuthBusy(false) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) { setAdmin(null); return }
      queueMicrotask(() => adminRoleForUser(session.user.id).then(allowed => setAdmin(allowed ? { id:session.user.id, email:session.user.email || '' } : null)).catch(err => setError(err.message)))
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  const reload = useCallback(async () => {
    if (!supabase || !admin) return
    setBusy(true); setError('')
    try {
      if (tab === 'overview') {
        const results = await Promise.all([
          supabase.from('products').select('id,category_id,is_archived'), supabase.from('games').select('id,is_archived'),
          supabase.from('repair_jobs').select('id,status'), supabase.from('software_projects').select('id,current_phase'),
          supabase.from('admin_activity_logs').select('*').order('created_at',{ascending:false}).limit(8),
          supabase.from('categories').select('id,department'),
        ])
        for (const result of results) if(result.error) throw result.error
        setRows(results.slice(0,5).flatMap(result => result.data || []));setCategories(results[5].data||[])
      } else if (tab === 'products' || tab === 'import') {
        const [products, cats, imageRows] = await Promise.all([
          (async () => {
            // Primary path: staff catalog runs through the same /api/admin/products
            // Function backed by Supabase Postgres. Static-only hosts fall back to
            // the direct authenticated Supabase query.
            try { return (await cloudAdminListProducts(await cloudAccessToken())) as Row[] }
            catch (error) {
              if (!isMissingApi(error)) throw error
              const result = await supabase.from('products').select('*').order('updated_at',{ascending:false})
              if (result.error) throw result.error
              return (result.data || []) as Row[]
            }
          })(),
          supabase.from('categories').select('*').order('sort_order'),
          supabase.from('product_images').select('product_id'),
        ])
        if(cats.error) throw cats.error; if(imageRows.error) throw imageRows.error
        const counts:Record<string,number>={};for(const image of imageRows.data||[])counts[image.product_id]=(counts[image.product_id]||0)+1
        setProductImageCounts(counts);setRows(products); setCategories(cats.data || [])
      } else if (tab === 'categories') {
        const result = await supabase.from('categories').select('*').order('sort_order')
        if(result.error) throw result.error; setRows(result.data || [])
      } else if (tab === 'games') {
        // GameManager loads through the authenticated server-side games API.
      } else if (tab === 'services') {
        // ServiceManager loads the service-centre tables directly under admin RLS.
      } else if (tab === 'repairs') {
        const result = await supabase.from('repair_jobs').select('*').order('updated_at',{ascending:false})
        if(result.error) throw result.error; setRows(result.data || [])
      } else if (tab === 'software') {
        const result = await supabase.from('software_projects').select('*').order('updated_at',{ascending:false})
        if(result.error) throw result.error; setRows(result.data || [])
      } else if (tab === 'works') {
        try { setRows((await cloudAdminListWorks(await cloudAccessToken())) as Row[]) }
        catch (error) {
          if (!isMissingApi(error)) throw error
          const result = await supabase.from('portfolio_projects').select('*').order('sort_order', { ascending: true })
          if (result.error) throw result.error; setRows(result.data || [])
        }
      } else if (tab === 'warranties') {
        const result = await supabase.from('warranties').select('*').order('created_at',{ascending:false})
        if(result.error) throw result.error; setRows(result.data || [])
      } else {
        const result = await supabase.from('website_settings').select('*').order('key')
        if(result.error) throw result.error; setRows(result.data || [])
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load Supabase records.') }
    finally { setBusy(false) }
  }, [admin, tab])
  useEffect(() => { void reload() }, [reload])

  const run = async (action: () => Promise<void>) => {
    if(busy) return
    setBusy(true); setError(''); setNotice('')
    try { await action(); setNotice('Saved to Supabase.'); await reload() }
    catch(err) { setError(err instanceof Error ? err.message : 'Supabase operation failed.') }
    finally { setBusy(false) }
  }

  // Service-centre adapter: staff writes go straight to Supabase under the session
  // JWT, so public.is_site_admin() RLS remains the authorization boundary.
  const serviceAdapter: ServiceAdminAdapter = useMemo(() => ({
    listServices: async () => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.from('service_packages').select('*').order('sort_order', { ascending: true })
      if (error) throw error
      return data ?? []
    },
    saveService: async (service: AdminService, id?: string) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const row = serviceRowFromPackage(service)
      if (id) {
        const { error } = await supabase.from('service_packages').update(row).eq('id', id)
        if (error) throw error
        await audit('service.updated', 'service_packages', id)
      } else {
        const { error } = await supabase.from('service_packages').insert(row)
        if (error) throw error
        await audit('service.created', 'service_packages')
      }
    },
    archiveService: async (id: string) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { error } = await supabase.from('service_packages').update({ is_archived: true, is_published: false }).eq('id', id)
      if (error) throw error
      await audit('service.archived', 'service_packages', id)
    },
    listBookings: async () => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.from('service_bookings').select('*').order('created_at', { ascending: false }).limit(200)
      if (error) throw error
      return data ?? []
    },
    updateBooking: async (id: string, patch: { status?: ServiceBookingStatus; internalNotes?: string }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const payload: Record<string, unknown> = {}
      if (patch.status) payload.status = patch.status
      if (patch.internalNotes !== undefined) payload.internal_notes = patch.internalNotes
      const { error } = await supabase.from('service_bookings').update(payload).eq('id', id)
      if (error) throw error
      await audit('booking.updated', 'service_bookings', id)
    },
  }), [admin])

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError('')
    const form = new FormData(event.currentTarget)
    try { setAdmin(await cloudSignIn(String(form.get('email')),String(form.get('password')))) }
    catch(err) { setError(err instanceof Error ? err.message : 'Sign-in failed.') }
    finally { setBusy(false) }
  }

  const audit = async (action: string, entityType: string, entityId?: string) => {
    if(!supabase || !admin) return
    const { error } = await supabase.from('admin_activity_logs').insert({ actor_id:admin.id, action, entity_type:entityType, entity_id:entityId || null })
    if(error) throw error
  }


  const saveProduct = async (draft: Row, id?: string) => {
    if(!supabase) throw new Error('Supabase is not configured.')
    let specs: unknown
    try { specs=JSON.parse(String(draft.specifications || '{}')) } catch { throw new Error('Specifications must be valid JSON.') }
    const row = {
      sku:String(draft.sku).trim(), name:String(draft.name).trim(), brand:String(draft.brand||'').trim() || null,
      category_id:draft.category_id || null, subcategory:String(draft.subcategory||'').trim() || null,
      description:String(draft.description||''), specifications:specs,
      selling_price_lkr:draft.price_approved ? (draft.selling_price_lkr !== '' ? Number(draft.selling_price_lkr) : draft.proposed_price_lkr !== '' ? Number(draft.proposed_price_lkr) : null) : null,
      proposed_price_lkr:draft.selling_price_lkr !== '' && !draft.price_approved ? Number(draft.selling_price_lkr) : (draft.proposed_price_lkr === '' ? null : Number(draft.proposed_price_lkr)),
      price_approved:Boolean(draft.price_approved), stock_quantity:draft.stock_quantity === '' ? null : Number(draft.stock_quantity),
      availability:draft.availability, warranty:String(draft.warranty||'').trim() || null,
      is_featured:Boolean(draft.is_featured), is_published:id ? Boolean(draft.is_published) : false, is_archived:Boolean(draft.is_archived),
    }
    if(!row.sku || !row.name) throw new Error('SKU and product name are required.')
    if(row.selling_price_lkr != null && (!Number.isFinite(row.selling_price_lkr)||row.selling_price_lkr<0)) throw new Error('Selling price must be non-negative.')
    if(row.stock_quantity != null && (!Number.isInteger(row.stock_quantity)||row.stock_quantity<0)) throw new Error('Private stock must be a whole non-negative number.')
    try {
      const token = await cloudAccessToken()
      const saved = id ? await cloudAdminUpdateProduct(token, id, row) : await cloudAdminCreateProduct(token, row)
      return String(saved.id)
    } catch (error) {
      if (!isMissingApi(error)) throw error
      const result = id ? await supabase.from('products').update(row).eq('id',id).select('id').single() : await supabase.from('products').insert(row).select('id').single()
      if(result.error) throw result.error
      await audit(id?'product.updated':'product.created','products',result.data.id)
      return result.data.id as string
    }
  }



  const saveWork = async (draft: Row, id?: string) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const row = draft as unknown as CloudWorkRecord
    if (!String(row.title || '').trim()) throw new Error('Title is required.')
    for (const [value, label] of [[row.url, 'Live Site / Demo URL'], [row.cover_image_url, 'Cover Image URL']] as const) {
      if (value) {
        let valid = false
        try { const parsed = new URL(String(value)); valid = parsed.protocol === 'http:' || parsed.protocol === 'https:' } catch { valid = false }
        if (!valid) throw new Error(`${label} must be a valid http(s) URL.`)
      }
    }
    try {
      const token = await cloudAccessToken()
      if (id) await cloudAdminUpdateWork(token, id, row)
      else await cloudAdminCreateWork(token, row)
    } catch (error) {
      if (!isMissingApi(error)) throw error
      if (id) {
        const result = await supabase.from('portfolio_projects').update(row).eq('id', id)
        if (result.error) throw result.error
        await audit('work.updated', 'portfolio_projects', id)
      } else {
        const result = await supabase.from('portfolio_projects').insert(row).select('id').single()
        if (result.error) throw result.error
        await audit('work.created', 'portfolio_projects', result.data.id)
      }
    }
  }

  const saveService = async (form: FormData, kind:'repair'|'software', id?:string) => {
    const client = supabase
    if(!client) throw new Error('Supabase is not configured.')
    const code = id ? '' : randomCode(kind==='repair'?'BT':'SW')
    const hash = code ? await hashCode(code) : undefined
    const publicUpdate=String(form.get('public_message')||'').trim()
    const status=String(form.get('status'))
    const updateParent = async (table:string, updateTable:string, foreignKey:string, payload:Row) => {
      const saved=id ? await client.from(table as any).update(payload).eq('id',id).select('id').single() : await client.from(table as any).insert(payload).select('id').single()
      if(saved.error) throw saved.error
      {
        const automaticMessage = `${kind==='repair'?'Repair status':'Project phase'} updated: ${status.replaceAll('_',' ')}`
        const entry = kind==='repair' ? { [foreignKey]:saved.data.id, status, public_message:publicUpdate || automaticMessage } : { [foreignKey]:saved.data.id, phase:status, progress_percent:Number(form.get('progress_percent')||0), public_message:publicUpdate || automaticMessage }
        const added=await client.from(updateTable as any).insert(entry as any)
        if(added.error) throw added.error
      }
      await audit(id?`${kind}.updated`:`${kind}.created`,table,saved.data.id)
      return saved.data.id
    }
    if(kind==='repair') {
      const payload:Row = { customer_name:String(form.get('customer_name')).trim(),customer_phone:String(form.get('customer_phone')||''),customer_email:String(form.get('customer_email')||''),device_type:String(form.get('device_type')).trim(),device_brand:String(form.get('device_brand')||''),device_model:String(form.get('device_model')||''),reported_issue:String(form.get('reported_issue')).trim(),estimated_cost_lkr:form.get('estimated_cost_lkr')?Number(form.get('estimated_cost_lkr')):null,status,date_received:String(form.get('date_received')),estimated_completion:form.get('estimated_completion')||null,internal_notes:String(form.get('internal_notes')||''),is_public:form.get('is_public')==='on' }
      if(!id) { payload.tracking_code_hash=hash; payload.tracking_code_hint=referenceHint(code) }
      const savedId=await updateParent('repair_jobs','repair_job_updates','repair_job_id',payload)
      if(code) setTrackingCode(code)
      return
    }
    const payload:Row = { project_name:String(form.get('project_name')).trim(),client_name:String(form.get('client_name')).trim(),client_phone:String(form.get('client_phone')||''),client_email:String(form.get('client_email')||''),project_type:String(form.get('project_type')).trim(),start_date:String(form.get('start_date')),expected_completion:form.get('expected_completion')||null,current_phase:status,progress_percent:Number(form.get('progress_percent')||0),internal_notes:String(form.get('internal_notes')||''),is_public:form.get('is_public')==='on' }
    if(!id){payload.tracking_code_hash=hash;payload.tracking_code_hint=referenceHint(code)}
    await updateParent('software_projects','software_project_updates','software_project_id',payload)
    if(code) setTrackingCode(code)
  }

  if(!supabaseConfigured) return <section className="wrap my-12 rounded-2xl border border-amber-300 bg-amber-50 p-6"><h1 className="text-xl font-bold">Cloud admin requires Supabase</h1><p className="mt-2 text-sm">Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to use the production dashboard. The SQLite admin is not used from this route in production.</p></section>
  if(authBusy) return <div className="grid min-h-[60vh] place-items-center"><RefreshCw className="animate-spin"/></div>
  if(!admin) return <div className="grid min-h-[75vh] place-items-center bg-mist/50 px-4"><form onSubmit={login} className="card w-full max-w-md space-y-4 p-6"><div className="flex items-center gap-3"><ShieldAlert className="text-emerald-deep"/><div><h1 className="text-xl font-bold">Website Admin</h1><p className="text-sm text-slate-body">Sign in with the authorized Supabase account.</p></div></div><label className="block text-sm">Email<input name="email" type="email" required autoComplete="username" className="field mt-1"/></label><label className="block text-sm">Password<input name="password" type="password" required autoComplete="current-password" className="field mt-1"/></label><button disabled={busy} className="btn btn-primary w-full">{busy?'Signing in…':'Sign in'}</button>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<button type="button" className="text-sm text-emerald-deep underline" onClick={async()=>{const email=String(new FormData(document.querySelector('form')!).get('email')||''); if(!email||!supabase) return setError('Enter your email first.'); const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/admin'}); setError(error?.message||'If this email is registered, a recovery link was sent.') }}>Forgot password?</button></form></div>

  const filtered = rows
  const closeEditor=()=>{setEditing(null);setShowProductForm(false);setProductDraft(emptyProduct())}
  const beginProduct=(row?:Row)=>{setError('');setEditing(row?{...row}:null);setShowProductForm(true);setProductDraft(row?{...row,_saved_id:row.id,selling_price_lkr:row.price_approved?row.selling_price_lkr??'':'',proposed_price_lkr:row.proposed_price_lkr??'',stock_quantity:row.stock_quantity??'',specifications:JSON.stringify(row.specifications||{},null,2)}:emptyProduct())}

  const saveServiceForm=(event:FormEvent<HTMLFormElement>,kind:'repair'|'software',id?:string)=>{event.preventDefault();const form=new FormData(event.currentTarget);void run(async()=>{await saveService(form,kind,id);setEditing(null)})}

  return <div className="min-h-[75vh] bg-mist/30"><header className="border-b border-line bg-white"><div className="wrap flex flex-wrap items-center justify-between gap-3 py-5"><div><p className="eyebrow">Bishop Technologies</p><h1 className="text-2xl font-bold">Website Admin</h1><p className="text-xs text-slate-body">{admin.email} · Supabase protected</p></div><div className="flex gap-2"><button className="btn btn-ghost btn-sm" onClick={()=>void reload()} disabled={busy}><RefreshCw size={14}/>Refresh</button><button className="btn btn-ghost btn-sm" onClick={()=>void cloudSignOut()}><LogOut size={14}/>Logout</button></div></div></header>
  <div className="wrap grid gap-5 py-5 lg:grid-cols-[210px_1fr]"><nav className="flex gap-2 overflow-x-auto lg:flex-col">{tabs.map(({id,label,Icon})=><button key={id} onClick={()=>{setTab(id);closeEditor()}} aria-pressed={tab===id} className={`btn btn-sm justify-start whitespace-nowrap ${tab===id?'btn-primary':'btn-ghost'}`}><Icon size={15}/>{label}</button>)}</nav>
  <main className="min-w-0 space-y-4">{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-mint p-3 text-sm text-emerald-deep">{notice}</p>}{trackingCode&&<section className="rounded-xl border border-emerald-300 bg-emerald-50 p-4"><div className="flex justify-between"><strong>Customer tracking code — copy and deliver securely</strong><button onClick={()=>setTrackingCode('')} aria-label="Close">×</button></div><code className="mt-2 block break-all">{trackingCode}</code></section>}
  {tab==='overview'&&<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
    ['Products',rows.filter(r=>!r.is_archived&&r.sku).length],['Computer accessories',rows.filter(r=>r.sku&&!r.is_archived&&categories.some(c=>c.id===r.category_id&&c.department==='computer')).length],['Mobile accessories',rows.filter(r=>r.sku&&!r.is_archived&&categories.some(c=>c.id===r.category_id&&c.department==='mobile')).length],['Games',rows.filter(r=>!r.is_archived&&r.title).length],['Active repairs',rows.filter(r=>r.status&&!['collected','cancelled','ready_for_collection'].includes(r.status)).length],['Completed repairs',rows.filter(r=>r.status==='collected'||r.status==='repair_completed').length],['Active projects',rows.filter(r=>r.current_phase&&!['completed','on_hold'].includes(r.current_phase)).length],['Completed projects',rows.filter(r=>r.current_phase==='completed').length],['Recent admin events',rows.filter(r=>r.action).length],
  ].map(([label,value])=><article key={String(label)} className="card p-4"><p className="text-sm text-slate-body">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article>)}</section>}
  {tab==='products'&&<><div className="flex flex-wrap justify-end gap-2"><button className="btn btn-ghost btn-sm" onClick={()=>downloadProductTemplate()}><Download size={14}/>Template</button><button className="btn btn-ghost btn-sm" onClick={()=>exportProducts(rows.map(r=>({ ...r, name_si:'', price:r.selling_price_lkr||0, priceLKR:r.selling_price_lkr, priceStatus:r.price_approved?'approved':'draft', stock:r.stock_quantity??-1, department:'', category:r.subcategory||'', detail:r.description,image_url:null,imageAlt:'',featured:r.is_featured,published:r.is_published,updated_at:r.updated_at,warranty:r.warranty||'' } as Product)))}><Download size={14}/>Export</button><button className="btn btn-primary btn-sm" onClick={()=>beginProduct()}><Plus size={14}/>Add product</button></div>{showProductForm&&<ProductForm draft={productDraft} categories={categories} onChange={setProductDraft} onCancel={closeEditor} onSubmit={()=>void run(async()=>{const existingId=productDraft._saved_id||editing?.id;const id=await saveProduct(productDraft,existingId);setEditing({id});setProductDraft({...productDraft,_saved_id:id,...(existingId?{}:{is_published:false})});})} busy={busy} />}<ItemList rows={filtered} primary="name" secondary={r=>`${r.sku} · ${r.subcategory||'Accessories'} · ${r.price_approved&&r.selling_price_lkr!=null?'LKR '+r.selling_price_lkr:'Contact for Price'} · ${r.availability} · ${productImageCounts[r.id]?`${productImageCounts[r.id]} photo(s)`:'Image needs verification'} · ${r.is_published?'Published':'Hidden'}`} onEdit={beginProduct} onArchive={row=>void run(async()=>{try{await cloudAdminArchiveProduct(await cloudAccessToken(),String(row.id))}catch(archiveError){if(!isMissingApi(archiveError))throw archiveError;const {error:fallbackError}=await supabase!.from('products').update({is_archived:true,is_published:false}).eq('id',row.id);if(fallbackError)throw fallbackError;await audit('product.archived','products',row.id)}})}/></>}
  {tab==='categories'&&<CategoryPanel rows={rows} onSave={(payload,id)=>void run(async()=>{const result=id?await supabase!.from('categories').update(payload).eq('id',id):await supabase!.from('categories').insert(payload);if(result.error)throw result.error})} />}
  {tab==='games'&&<GameManager />}
  {tab==='services'&&<ServiceManager adapter={serviceAdapter} />}
  {(tab==='repairs'||tab==='software')&&<><div className="flex justify-end"><button className="btn btn-primary btn-sm" onClick={()=>setEditing({id:'',status:tab==='repairs'?'job_received':'project_received',progress_percent:0})}><Plus size={14}/>New {tab==='repairs'?'repair':'project'}</button></div>{editing&&<ServiceForm kind={tab==='repairs'?'repair':'software'} row={editing} onCancel={closeEditor} onSubmit={event=>saveServiceForm(event,tab==='repairs'?'repair':'software',editing.id||undefined)} busy={busy}/>}<ItemList rows={rows} primary={tab==='repairs'?'device_model':'project_name'} secondary={r=>`${r.tracking_code_hint} · ${r.status||r.current_phase} · ${r.is_public?'Public tracking on':'Hidden'}`} onEdit={row=>setEditing(row)} /></>}
  {tab==='works'&&<WorkShowcasePanel rows={rows} onSave={(payload,id)=>void run(async()=>{await saveWork(payload,id)})} onArchive={row=>void run(async()=>{try{await cloudAdminArchiveWork(await cloudAccessToken(),String(row.id))}catch(archiveError){if(!isMissingApi(archiveError))throw archiveError;const {error:fallbackError}=await supabase!.from('portfolio_projects').update({is_published:false}).eq('id',row.id);if(fallbackError)throw fallbackError;await audit('work.archived','portfolio_projects',row.id)}})} />}
  {tab==='warranties'&&<WarrantyPanel rows={rows} onSave={(payload,id)=>void run(async()=>{if(id){const {error}=await supabase!.from('warranties').update(payload).eq('id',id);if(error)throw error}else{const reference=randomCode('WR');const {error}=await supabase!.from('warranties').insert({...payload,reference_hash:await hashCode(reference),reference_hint:referenceHint(reference)});if(error)throw error;setTrackingCode(reference)}})}/>}
  {tab==='settings'&&<SettingsPanel rows={rows} onSave={(payload,id)=>void run(async()=>{const result=id?await supabase!.from('website_settings').update(payload).eq('key',id):await supabase!.from('website_settings').insert(payload);if(result.error)throw result.error})}/>}
  {tab==='import'&&<ImportPanel rows={rows} onFile={async file=>{try{setImportRows(await previewProductImport(file,rows.map(r=>({id:r.id,name:r.name,name_si:'',sku:r.sku,category:r.subcategory||'',brand:r.brand||'',price:r.selling_price_lkr||0,priceLKR:r.selling_price_lkr,priceStatus:r.price_approved?'approved':'draft',stock:r.stock_quantity??0,detail:r.description,image_url:null,imageAlt:'',warranty:r.warranty||'',featured:r.is_featured,published:r.is_published,updated_at:r.updated_at} as Product))))}catch(err){setError(err instanceof Error?err.message:'Import failed.')}}} onApply={review=>void run(async()=>{for(const item of review){if(!item.product)continue;const p=item.product;const existing=rows.find(r=>r.sku.toLowerCase()===p.sku.toLowerCase());const priceApproved=Boolean(existing?.price_approved);await saveProduct({sku:p.sku,name:p.name,brand:p.brand,category_id:categories.find(c=>c.slug===(p.department?.includes('Mobile')?'mobile-accessories':'computer-accessories'))?.id,subcategory:p.category,description:p.detail,specifications:{},selling_price_lkr:existing?.selling_price_lkr??'',proposed_price_lkr:item.priceProvided?p.priceLKR??'':existing?.proposed_price_lkr??'',price_approved:priceApproved,stock_quantity:item.stockProvided?p.stock:existing?.stock_quantity??'',availability:p.availability||'check_availability',warranty:p.warranty,is_featured:p.featured,is_published:existing?.is_published??false,is_archived:false})}setImportRows(null)})} preview={importRows} busy={busy}/>}
  {tab==='warranties'&&rows.length===0&&<p className="service-empty">No warranty records yet.</p>}
  </main></div></div>
}

function ItemList({rows,primary,secondary,onEdit,onArchive}: {rows:Row[];primary:string;secondary:(row:Row)=>string;onEdit:(row:Row)=>void;onArchive?:(row:Row)=>void}) { return <div className="grid gap-2">{rows.map(row=><article key={row.id} className="card flex flex-wrap items-center justify-between gap-3 p-3"><div className="min-w-0"><strong className="block truncate">{fmt(row[primary])}</strong><p className="break-all text-xs text-slate-body">{secondary(row)}</p></div><div className="flex gap-2"><button className="btn btn-ghost btn-sm" onClick={()=>onEdit(row)}>Edit</button>{onArchive&&<button className="btn btn-ghost btn-sm" onClick={()=>onArchive(row)} aria-label="Archive"><Trash2 size={14}/></button>}</div></article>)}{!rows.length&&<p className="service-empty">No records found.</p>}</div> }

function Field({label, value, onChange, type='text', required=false}: {label:string;value:unknown;onChange:(v:string)=>void;type?:string;required?:boolean}) { return <label className="block text-xs font-semibold text-slate-body">{label}<input className="field mt-1 text-sm" type={type} value={String(value??'')} required={required} onChange={e=>onChange(e.target.value)}/></label> }
function ProductForm({draft,categories,onChange,onCancel,onSubmit,busy}: {draft:Row;categories:Row[];onChange:(row:Row)=>void;onCancel:()=>void;onSubmit:()=>void;busy:boolean}) {
 const [images,setImages]=useState<Row[]>([])
 useEffect(()=>{if(!supabase||!draft._saved_id){setImages([]);return}let active=true;supabase.from('product_images').select('*').eq('product_id',draft._saved_id).order('sort_order').then(({data,error})=>{if(active){if(error)alert(error.message);setImages(data||[])}});return()=>{active=false}},[draft._saved_id])
 const update=(key:string,value:unknown)=>onChange({...draft,[key]:value})
 const removeImage=async(image:Row)=>{if(!supabase)return;const result=await supabase.from('product_images').delete().eq('id',image.id);if(result.error)return alert(result.error.message);const removed=await supabase.storage.from('product-images').remove([image.storage_path]);if(removed.error)alert(removed.error.message);setImages(current=>current.filter(value=>value.id!==image.id))}
 const verifyImage=async(image:Row,verified:boolean)=>{if(!supabase)return;const result=await supabase.from('product_images').update({rights_verified:verified}).eq('id',image.id);if(result.error)return alert(result.error.message);setImages(current=>current.map(value=>value.id===image.id?{...value,rights_verified:verified}:value))}
 const upload=async(file?:File)=>{if(!file||!supabase)return;try{if(!draft._saved_id)throw new Error('Save the product once before uploading images.');const id=String(draft._saved_id);if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Image must be JPG, PNG or WebP up to 5 MB.');const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';const path=`${id}/${crypto.randomUUID()}.${ext}`;const {error}=await supabase.storage.from('product-images').upload(path,file,{contentType:file.type});if(error)throw error;const clear=await supabase.from('product_images').update({is_primary:false}).eq('product_id',id);if(clear.error)throw clear.error;const result=await supabase.from('product_images').insert({product_id:id,storage_path:path,alt_text:draft.name,is_primary:true}).select('*').single();if(result.error)throw result.error;setImages(current=>[...current.map(image=>({...image,is_primary:false})),result.data]);alert('Image uploaded to Supabase Storage.')}catch(err){alert(err instanceof Error?err.message:'Upload failed.')}}
 return <section className="card grid gap-3 p-4 sm:grid-cols-2"><Field label="Product name" value={draft.name} required onChange={v=>update('name',v)}/><Field label="SKU" value={draft.sku} required onChange={v=>update('sku',v.toUpperCase())}/><Field label="Brand" value={draft.brand} onChange={v=>update('brand',v)}/><label className="block text-xs">Category<select className="field mt-1" value={draft.category_id||''} onChange={e=>update('category_id',e.target.value)}><option value="">Select main category</option>{categories.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><Field label="Subcategory" value={draft.subcategory} onChange={v=>update('subcategory',v)}/><Field label="Selling price LKR (leave blank for Contact for Price)" type="number" value={draft.selling_price_lkr} onChange={v=>update('selling_price_lkr',v)}/><Field label="Private proposed price LKR" type="number" value={draft.proposed_price_lkr} onChange={v=>update('proposed_price_lkr',v)}/><Field label="Private exact stock quantity" type="number" value={draft.stock_quantity} onChange={v=>update('stock_quantity',v)}/><label className="block text-xs">Availability<select className="field mt-1" value={draft.availability} onChange={e=>update('availability',e.target.value)}>{availabilityOptions.map(x=><option key={x}>{x}</option>)}</select></label><Field label="Warranty" value={draft.warranty} onChange={v=>update('warranty',v)}/><label className="block text-xs sm:col-span-2">Description<textarea className="field mt-1" rows={3} value={draft.description} onChange={e=>update('description',e.target.value)}/></label><label className="block text-xs sm:col-span-2">Specifications JSON<textarea className="field mt-1 font-mono" rows={3} value={draft.specifications} onChange={e=>update('specifications',e.target.value)}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={!!draft.price_approved} onChange={e=>update('price_approved',e.target.checked)}/>Approve listed price</label><label className="flex gap-2 text-sm"><input type="checkbox" checked={!!draft.is_published} onChange={e=>update('is_published',e.target.checked)}/>Publish</label><label className="flex gap-2 text-sm"><input type="checkbox" checked={!!draft.is_featured} onChange={e=>update('is_featured',e.target.checked)}/>Featured</label><label className="flex items-center gap-2 text-sm"><ImagePlus size={15}/>Upload image<input type="file" accept="image/jpeg,image/png,image/webp" className="max-w-52" onChange={e=>void upload(e.target.files?.[0])}/></label>{images.length>0&&<div className="flex flex-wrap gap-2 sm:col-span-2">{images.map(image=><figure key={image.id} className="relative w-28 rounded-lg border p-1"><img src={supabase?.storage.from('product-images').getPublicUrl(image.storage_path).data.publicUrl} alt={image.alt_text||draft.name} className="h-20 w-full object-contain"/><figcaption className="text-[10px]">{image.is_primary?'Primary':'Photo'}</figcaption><label className="flex items-center gap-1 text-[10px]"><input type="checkbox" checked={!!image.rights_verified} onChange={e=>void verifyImage(image,e.target.checked)}/>Rights confirmed</label><button type="button" className="absolute right-1 top-1 rounded bg-white p-1" onClick={()=>void removeImage(image)} aria-label="Remove photo"><Trash2 size={12}/></button></figure>)}</div>}<div className="flex gap-2 sm:col-span-2"><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={onSubmit}><Save size={14}/>Save product</button><button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button></div></section>
}
const editingId=(draft:Row)=>Boolean(draft._saved_id)
function CategoryPanel({rows,onSave}: {rows:Row[];onSave:(payload:Row,id?:string)=>void}) { const [draft,setDraft]=useState<Row>({name:'',slug:'',department:'computer',sort_order:0,is_active:true}); return <><form className="card grid gap-2 p-4 sm:grid-cols-4" onSubmit={e=>{e.preventDefault();onSave(draft,draft.id);setDraft({name:'',slug:'',department:'computer',sort_order:0,is_active:true})}}><Field label="Name" value={draft.name} required onChange={v=>setDraft({...draft,name:v,slug:v.toLowerCase().replace(/[^a-z0-9]+/g,'-')})}/><Field label="Slug" value={draft.slug} required onChange={v=>setDraft({...draft,slug:v})}/><label className="text-xs">Department<select className="field mt-1" value={draft.department} onChange={e=>setDraft({...draft,department:e.target.value})}><option value="computer">Computer</option><option value="mobile">Mobile</option></select></label><button className="btn btn-primary btn-sm self-end"><Plus size={14}/>Add category</button></form><ItemList rows={rows} primary="name" secondary={r=>`${r.slug} · ${r.department} · ${r.is_active?'Active':'Hidden'}`} onEdit={r=>setDraft(r)} onArchive={r=>onSave({is_active:false},r.id)}/></> }
function ServiceForm({kind,row,onCancel,onSubmit,busy}: {kind:'repair'|'software';row:Row;onCancel:()=>void;onSubmit:(e:FormEvent<HTMLFormElement>)=>void;busy:boolean}) {
 const repair=kind==='repair'
 const [values,setValues]=useState<Row>(row)
 useEffect(()=>setValues(row),[row])
 const update=(key:string,value:unknown)=>setValues(current=>({...current,[key]:value}))
 const dateToday=new Date().toISOString().slice(0,10)
 const common=[<label key="public-message" className="block text-xs sm:col-span-2">Public customer update<textarea className="field mt-1" name="public_message" rows={2} placeholder="Visible to the customer"/></label>,<label key="public-enabled" className="flex gap-2 text-sm"><input type="checkbox" name="is_public" defaultChecked={values.is_public!==false}/>Allow secure tracking lookup</label>]
 return <form className="card grid gap-3 p-4 sm:grid-cols-2" onSubmit={onSubmit}>
  {repair?<>
   <Field label="Customer name (private)" value={values.customer_name} required onChange={v=>update('customer_name',v)}/>
   <Field label="Phone (private)" value={values.customer_phone} onChange={v=>update('customer_phone',v)}/>
   <Field label="Email (private)" value={values.customer_email} onChange={v=>update('customer_email',v)}/>
   <Field label="Device type" value={values.device_type} required onChange={v=>update('device_type',v)}/>
   <Field label="Brand" value={values.device_brand} onChange={v=>update('device_brand',v)}/>
   <Field label="Model" value={values.device_model} onChange={v=>update('device_model',v)}/>
   <Field label="Estimated cost LKR" type="number" value={values.estimated_cost_lkr} onChange={v=>update('estimated_cost_lkr',v)}/>
   <Field label="Received date" type="date" value={values.date_received||dateToday} required onChange={v=>update('date_received',v)}/>
   <Field label="Estimated completion" type="date" value={values.estimated_completion} onChange={v=>update('estimated_completion',v)}/>
   <label className="text-xs">Repair status<select className="field mt-1" name="status" value={values.status||repairStatuses[0]} onChange={e=>update('status',e.target.value)}>{repairStatuses.map(s=><option key={s}>{s}</option>)}</select></label>
   <label className="block text-xs sm:col-span-2">Reported issue<textarea className="field mt-1" value={values.reported_issue||''} onChange={e=>update('reported_issue',e.target.value)} required rows={2}/></label>
   <label className="block text-xs sm:col-span-2">Internal technician notes<textarea className="field mt-1" value={values.internal_notes||''} onChange={e=>update('internal_notes',e.target.value)} rows={2}/></label>
   <input type="hidden" name="customer_name" value={values.customer_name||''}/><input type="hidden" name="customer_phone" value={values.customer_phone||''}/><input type="hidden" name="customer_email" value={values.customer_email||''}/><input type="hidden" name="device_type" value={values.device_type||''}/><input type="hidden" name="device_brand" value={values.device_brand||''}/><input type="hidden" name="device_model" value={values.device_model||''}/><input type="hidden" name="estimated_cost_lkr" value={values.estimated_cost_lkr||''}/><input type="hidden" name="date_received" value={values.date_received||dateToday}/><input type="hidden" name="estimated_completion" value={values.estimated_completion||''}/><input type="hidden" name="reported_issue" value={values.reported_issue||''}/><input type="hidden" name="internal_notes" value={values.internal_notes||''}/>
  </>:<>
   <Field label="Project name" value={values.project_name} required onChange={v=>update('project_name',v)}/>
   <Field label="Client name (private)" value={values.client_name} required onChange={v=>update('client_name',v)}/>
   <Field label="Client phone" value={values.client_phone} onChange={v=>update('client_phone',v)}/>
   <Field label="Client email" value={values.client_email} onChange={v=>update('client_email',v)}/>
   <Field label="Project type" value={values.project_type} required onChange={v=>update('project_type',v)}/>
   <Field label="Start date" type="date" value={values.start_date||dateToday} required onChange={v=>update('start_date',v)}/>
   <Field label="Expected completion" type="date" value={values.expected_completion} onChange={v=>update('expected_completion',v)}/>
   <label className="text-xs">Project phase<select className="field mt-1" name="status" value={values.current_phase||projectStatuses[0]} onChange={e=>update('current_phase',e.target.value)}>{projectStatuses.map(s=><option key={s}>{s}</option>)}</select></label>
   <Field label="Progress %" type="number" value={values.progress_percent??0} onChange={v=>update('progress_percent',v)}/>
   <label className="block text-xs sm:col-span-2">Internal developer notes<textarea className="field mt-1" value={values.internal_notes||''} onChange={e=>update('internal_notes',e.target.value)} rows={2}/></label>
   <input type="hidden" name="project_name" value={values.project_name||''}/><input type="hidden" name="client_name" value={values.client_name||''}/><input type="hidden" name="client_phone" value={values.client_phone||''}/><input type="hidden" name="client_email" value={values.client_email||''}/><input type="hidden" name="project_type" value={values.project_type||''}/><input type="hidden" name="start_date" value={values.start_date||dateToday}/><input type="hidden" name="expected_completion" value={values.expected_completion||''}/><input type="hidden" name="progress_percent" value={values.progress_percent??0}/><input type="hidden" name="internal_notes" value={values.internal_notes||''}/>
  </>}
  {common}
  <button disabled={busy} className="btn btn-primary btn-sm"><Save size={14}/>Save {repair?'repair':'project'}</button><button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
 </form>
}
function WarrantyPanel({rows,onSave}:{rows:Row[];onSave:(row:Row,id?:string)=>void}) {
 const blank={product_or_device:'',customer_name:'',purchase_or_repair_date:'',warranty_months:12,warranty_status:'active',public_conditions:'',internal_notes:''}
 const [draft,setDraft]=useState<Row>(blank);const [editing,setEditing]=useState<string|undefined>()
 const edit=(row:Row)=>{setEditing(row.id);setDraft({...row})}
 return <><form className="card grid gap-3 p-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();onSave(draft,editing);setDraft(blank);setEditing(undefined)}}>
  <Field label="Product / repaired device" value={draft.product_or_device} required onChange={v=>setDraft({...draft,product_or_device:v})}/>
  <Field label="Private customer name" value={draft.customer_name} required onChange={v=>setDraft({...draft,customer_name:v})}/>
  <Field label="Purchase / repair date" type="date" value={draft.purchase_or_repair_date} required onChange={v=>setDraft({...draft,purchase_or_repair_date:v})}/>
  <Field label="Warranty period (months)" type="number" value={draft.warranty_months} required onChange={v=>setDraft({...draft,warranty_months:Number(v)})}/>
  <label className="text-xs">Status<select className="field mt-1" value={draft.warranty_status||'active'} onChange={e=>setDraft({...draft,warranty_status:e.target.value})}><option value="active">Active</option><option value="void">Void</option><option value="claim_in_progress">Claim in progress</option></select></label>
  <label className="block text-xs">Public warranty conditions<textarea className="field mt-1" value={draft.public_conditions||''} onChange={e=>setDraft({...draft,public_conditions:e.target.value})}/></label>
  <label className="block text-xs sm:col-span-2">Private notes<textarea className="field mt-1" value={draft.internal_notes||''} onChange={e=>setDraft({...draft,internal_notes:e.target.value})}/></label>
  <div className="flex gap-2"><button className="btn btn-primary btn-sm"><Save size={14}/>{editing?'Update warranty':'Create warranty'}</button>{editing&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>{setEditing(undefined);setDraft(blank)}}>Cancel edit</button>}</div>
 </form><ItemList rows={rows} primary="product_or_device" secondary={r=>`${r.reference_hint} · expires ${r.warranty_expiry} · ${r.warranty_status}`} onEdit={edit} onArchive={r=>onSave({...r,warranty_status:'void'},r.id)}/></>
}
function SettingsPanel({rows,onSave}:{rows:Row[];onSave:(row:Row,id?:string)=>void}) {
 const [draft,setDraft]=useState<Row>({key:'',value:'{}',is_public:false})
 const [editing,setEditing]=useState<string|undefined>()
 const edit=(row:Row)=>{setEditing(row.key);setDraft({...row,value:JSON.stringify(row.value,null,2)})}
 return <><form className="card grid gap-2 p-4 sm:grid-cols-3" onSubmit={e=>{e.preventDefault();let value;try{value=JSON.parse(String(draft.value))}catch{return alert('Value must be valid JSON.')}onSave({key:draft.key,value,is_public:!!draft.is_public},editing);setDraft({key:'',value:'{}',is_public:false});setEditing(undefined)}}>
  <input value={draft.key} readOnly={!!editing} onChange={e=>setDraft({...draft,key:e.target.value})} className="field" placeholder="Setting key" required/>
  <textarea value={draft.value} onChange={e=>setDraft({...draft,value:e.target.value})} className="field font-mono" placeholder="JSON value"/>
  <label className="flex items-center gap-2"><input type="checkbox" checked={!!draft.is_public} onChange={e=>setDraft({...draft,is_public:e.target.checked})}/>Public setting</label>
  <div className="flex gap-2"><button className="btn btn-primary btn-sm">{editing?'Update setting':'Save setting'}</button>{editing&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>{setDraft({key:'',value:'{}',is_public:false});setEditing(undefined)}}>Cancel</button>}</div>
 </form><ItemList rows={rows} primary="key" secondary={r=>`${JSON.stringify(r.value)} · ${r.is_public?'Public':'Private'}`} onEdit={edit}/></>
}
const workCategoryOptions: Record<string, string[]> = {
  software: ['business', 'personal', 'automation'],
  repair: ['hardware', 'diagnostics', 'upgrades'],
}
const showcaseCategoryOptions: Record<string, string[]> = {
  software: ['websites', 'pos', 'invitations', 'cv', 'automation'],
  repair: ['repairs'],
}
const workStatusOptions = ['live', 'demo', 'sample', 'completed']
const emptyWork = (): Row => ({
  title: '', work_type: 'software', category: 'business', showcase_category: 'websites',
  summary: '', description: '', cover_image_url: '', tagsText: '', url: '', link_label: '',
  status_badge: 'live', highlightsText: '', whatsapp_message: '',
  year: String(new Date().getFullYear()), gradient: 'from-emerald-700 to-teal-500', sort_order: 0, is_published: false,
})

function WorkShowcasePanel({ rows, onSave, onArchive }: { rows: Row[]; onSave: (payload: Row, id?: string) => void; onArchive: (row: Row) => void }) {
  const [draft, setDraft] = useState<Row>(emptyWork())
  const [editing, setEditing] = useState<string | undefined>()
  const update = (key: string, value: unknown) => setDraft(current => ({ ...current, [key]: value }))
  const setWorkType = (value: string) => setDraft(current => ({
    ...current, work_type: value,
    category: workCategoryOptions[value][0],
    showcase_category: showcaseCategoryOptions[value][0],
  }))
  const edit = (row: Row) => {
    const type = row.work_type === 'repair' ? 'repair' : 'software'
    setEditing(row.id)
    setDraft({
      ...emptyWork(), ...row,
      work_type: type,
      category: workCategoryOptions[type].includes(row.category) ? row.category : workCategoryOptions[type][0],
      showcase_category: showcaseCategoryOptions[type].includes(row.showcase_category) ? row.showcase_category : showcaseCategoryOptions[type][0],
      cover_image_url: row.cover_image_url || '', url: row.url || '', link_label: row.link_label || '',
      status_badge: workStatusOptions.includes(row.status_badge) ? row.status_badge : 'live',
      whatsapp_message: row.whatsapp_message || '', summary: row.summary || '', description: row.description || '',
      tagsText: (row.tags || []).join(', '),
      highlightsText: (row.highlights || []).join('\n'),
      year: row.year || String(new Date().getFullYear()),
      gradient: row.gradient || 'from-emerald-700 to-teal-500',
      sort_order: row.sort_order ?? 0,
      is_published: Boolean(row.is_published),
    })
  }
  const reset = () => { setDraft(emptyWork()); setEditing(undefined) }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave({
      title: String(draft.title || '').trim(),
      summary: String(draft.summary || ''),
      description: String(draft.description || ''),
      tags: String(draft.tagsText || '').split(',').map(value => value.trim()).filter(Boolean),
      highlights: String(draft.highlightsText || '').split('\n').map(value => value.trim()).filter(Boolean),
      year: String(draft.year || ''),
      url: String(draft.url || '').trim() || null,
      cover_image_url: String(draft.cover_image_url || '').trim() || null,
      link_label: String(draft.link_label || ''),
      status_badge: draft.status_badge || 'live',
      whatsapp_message: String(draft.whatsapp_message || ''),
      work_type: draft.work_type || 'software',
      category: draft.category,
      showcase_category: draft.showcase_category,
      gradient: String(draft.gradient || ''),
      sort_order: Number(draft.sort_order || 0),
      is_published: Boolean(draft.is_published),
    }, editing)
    reset()
  }
  const type = draft.work_type === 'repair' ? 'repair' : 'software'
  const coverPreview = String(draft.cover_image_url || '')
  return <>
    <form className="card grid gap-3 p-4 sm:grid-cols-2" onSubmit={submit}>
      <p className="text-sm font-semibold text-slate-body sm:col-span-2">{editing ? 'Edit work' : 'Add a new work'} — published works appear in the website showcases.</p>
      <Field label="Title" value={draft.title} required onChange={v => update('title', v)} />
      <label className="block text-xs">Type<select className="field mt-1" value={type} onChange={e => setWorkType(e.target.value)}><option value="software">Software</option><option value="repair">Repair</option></select></label>
      <label className="block text-xs">Category<select className="field mt-1" value={draft.category} onChange={e => update('category', e.target.value)}>{workCategoryOptions[type].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      <label className="block text-xs">Showcase Category<select className="field mt-1" value={draft.showcase_category} onChange={e => update('showcase_category', e.target.value)}>{showcaseCategoryOptions[type].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      <label className="block text-xs sm:col-span-2">Short Summary<textarea className="field mt-1" rows={2} value={draft.summary || ''} onChange={e => update('summary', e.target.value)} /></label>
      <label className="block text-xs sm:col-span-2">Full Description / Case Study<textarea className="field mt-1" rows={5} value={draft.description || ''} onChange={e => update('description', e.target.value)} placeholder="Paragraphs separated by a blank line" /></label>
      <Field label="Cover Image / Thumbnail URL" value={draft.cover_image_url} onChange={v => update('cover_image_url', v)} />
      <Field label="Tags / Tech Stack (comma-separated)" value={draft.tagsText} onChange={v => update('tagsText', v)} />
      <Field label="Live Site / Demo URL" value={draft.url} onChange={v => update('url', v)} />
      <Field label="Link Button Label" value={draft.link_label} onChange={v => update('link_label', v)} />
      <label className="block text-xs">Status Badge<select className="field mt-1" value={draft.status_badge || 'live'} onChange={e => update('status_badge', e.target.value)}>{workStatusOptions.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      <Field label="Year" value={draft.year} onChange={v => update('year', v)} />
      <label className="block text-xs sm:col-span-2">Highlights / Key Features (one per line)<textarea className="field mt-1" rows={3} value={draft.highlightsText || ''} onChange={e => update('highlightsText', e.target.value)} /></label>
      <label className="block text-xs sm:col-span-2">WhatsApp Inquiry Message<textarea className="field mt-1" rows={2} value={draft.whatsapp_message || ''} onChange={e => update('whatsapp_message', e.target.value)} placeholder="Leave blank to use the standard message" /></label>
      <Field label="Card Gradient (e.g. from-emerald-700 to-teal-500)" value={draft.gradient} onChange={v => update('gradient', v)} />
      <Field label="Display Order" type="number" value={draft.sort_order} onChange={v => update('sort_order', v)} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(draft.is_published)} onChange={e => update('is_published', e.target.checked)} />Published (visible on the website)</label>
      {/^https?:\/\//i.test(coverPreview) && <img src={coverPreview} alt="" className="h-20 w-full max-w-xs rounded-lg border object-cover sm:col-span-2" />}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-primary btn-sm"><Save size={14} />{editing ? 'Update work' : 'Add work'}</button>
        {editing && <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Cancel edit</button>}
      </div>
    </form>
    <ItemList rows={rows} primary="title" secondary={r => `${r.work_type || 'software'} · ${r.category || '—'} · ${r.showcase_category || '—'} · ${r.status_badge || '—'} · ${r.is_published ? 'Published' : 'Draft'}`} onEdit={edit} onArchive={onArchive} />
  </>
}

function ImportPanel({rows,onFile,onApply,preview,busy}:{rows:Row[];onFile:(file:File)=>void;onApply:(rows:Awaited<ReturnType<typeof previewProductImport>>)=>void;preview:Awaited<ReturnType<typeof previewProductImport>>|null;busy:boolean}) {return <section className="card space-y-4 p-4"><h2 className="font-bold">Cloud product import / export</h2><input type="file" accept=".xlsx,.xls,.csv" ref={undefined} onChange={e=>e.target.files?.[0]&&onFile(e.target.files[0])}/><p className="text-sm text-slate-body">Preview validates the spreadsheet first. Valid rows are written directly to Supabase; blank cells do not clear existing values. New products remain unpublished unless explicitly requested.</p>{preview&&<><p>{preview.filter(r=>r.product).length} valid · {preview.filter(r=>!r.product).length} invalid</p><div className="max-h-72 overflow-auto">{preview.map(r=><p key={`${r.row}:${r.sku}`} className="border-b py-1 text-xs">{r.row} · {r.sku} · {r.issue}</p>)}</div><button disabled={busy} className="btn btn-primary btn-sm" onClick={()=>onApply(preview)}>Import valid rows to Supabase</button></>}</section>}
