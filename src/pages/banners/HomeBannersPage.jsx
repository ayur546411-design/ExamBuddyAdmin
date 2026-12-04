import React, { useEffect, useMemo, useState } from 'react'
import api from '../../api/client'
import Icon from '../../components/Icon'
import DropZone from '../../components/DropZone'
import { shortName } from '../../components/Directory'
import { listBanners, createBanner, updateBanner, reorderBanners, deleteBanner } from '../../api/bannersApi'

// Banners shown in the Home slider of the student app. The app reads the live ones from
// GET /banners/active, so whatever is saved here reaches students without an app update.

const MAX_LIVE = 5
const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp'
const IMAGE_MAX_MB = 2
const DEFAULT_COLOR = '#2563EB'
const TAG_PRESETS = ['Important', 'Live', 'Event', 'Info']

const STATUS = {
  live: { label: 'Live', chip: 'green' },
  scheduled: { label: 'Scheduled', chip: 'blue' },
  expired: { label: 'Expired', chip: 'gray' },
  off: { label: 'Off', chip: 'amber' },
}

const LINKS = {
  none: { label: 'Nothing (just show the banner)', placeholder: '' },
  url: { label: 'A web page', placeholder: 'https://...' },
  document: { label: 'A document in the app', placeholder: 'Document ID' },
  screen: { label: 'A screen in the app', placeholder: 'e.g. Planner' },
}

const blankBanner = () => ({
  id: null, title: '', subtitle: '', tag: '', bg_color: DEFAULT_COLOR, cta_label: '',
  link_type: 'none', link_value: '', department_id: '', semester_id: '',
  starts_at: '', ends_at: '', is_active: true, image_url: '',
})

// datetime-local works in local time; the API stores UTC.
function toLocalInput(value){
  if(!value) return ''
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatWhen(value){
  return value ? new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
}

function BannerPreview({ form, imageSrc }){
  return (
    <div className="bn-preview" aria-label="Preview in the app">
      <div className="bn-slide" style={{ '--bn-bg': form.bg_color || DEFAULT_COLOR }}>
        {imageSrc && <img src={imageSrc} alt="" />}
        {/* The app draws text only on banners without an image; an image banner shows the image alone. */}
        {!imageSrc && (form.tag || form.title || form.subtitle || form.cta_label) && (
          <div className="bn-slide-text">
            {form.tag && <span className="bn-slide-tag">{form.tag}</span>}
            {form.title && <strong>{form.title}</strong>}
            {form.subtitle && <small>{form.subtitle}</small>}
            {form.cta_label && <span className="bn-slide-cta">{form.cta_label} <Icon name="chevronRight" size={12} /></span>}
          </div>
        )}
        {!imageSrc && !form.title && <div className="bn-slide-empty"><Icon name="image" size={22} /> Add an image or a title</div>}
      </div>
      <div className="bn-dots"><i className="on" /><i /><i /></div>
    </div>
  )
}

export default function HomeBannersPage(){
  const [banners, setBanners] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(blankBanner)
  const [image, setImage] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [departments, setDepartments] = useState([])
  const [semesters, setSemesters] = useState([])

  async function load(){
    setLoading(true)
    try{
      const res = await listBanners()
      setBanners(res.data || [])
    }catch(err){
      setError(err?.response?.data?.detail || 'Could not load banners.')
    }finally{ setLoading(false) }
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try{
        const schools = (await api.get('/schools/')).data || []
        const lists = await Promise.allSettled(schools.map((s) => api.get(`/schools/${s.id}/departments`)))
        const rows = lists.flatMap((r, i) => r.status === 'fulfilled' ? (r.value.data || []).map((d) => ({ ...d, school: shortName(schools[i].name) })) : [])
        if(alive) setDepartments(rows)
      }catch(err){ console.warn('[banners] departments failed', err) }
    })()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if(!form.department_id){ setSemesters([]); return }
    let alive = true
    api.get('/semesters/', { params: { department_id: form.department_id } })
      .then((res) => { if(alive) setSemesters(res.data || []) })
      .catch(() => { if(alive) setSemesters([]) })
    return () => { alive = false }
  }, [form.department_id])

  useEffect(() => () => { if(imagePreview) URL.revokeObjectURL(imagePreview) }, [imagePreview])

  const liveCount = banners.filter((b) => b.status === 'live').length
  const deptName = useMemo(() => Object.fromEntries(departments.map((d) => [d.id, d.code || shortName(d.name)])), [departments])
  const shownImage = imagePreview || (!removeImage && form.image_url) || ''

  function reset(){
    setForm(blankBanner())
    setImage(null); setImagePreview(''); setRemoveImage(false)
  }

  function edit(b){
    setForm({
      ...blankBanner(), ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v ?? ''])),
      bg_color: b.bg_color || DEFAULT_COLOR, link_type: b.link_type || 'none', is_active: b.is_active,
      starts_at: toLocalInput(b.starts_at), ends_at: toLocalInput(b.ends_at),
    })
    setImage(null); setImagePreview(''); setRemoveImage(false)
    setError(''); setNotice('')
  }

  function pickImage(files){
    const file = files[0]
    if(!file) return
    setImage(file)
    setImagePreview(URL.createObjectURL(file))
    setRemoveImage(false)
  }

  async function save(e, publish = true){
    e.preventDefault()
    setError(''); setNotice('')
    if(!shownImage && !form.title.trim()){ setError('Add a banner image or a title.'); return }
    if(form.link_type !== 'none' && !form.link_value.trim()){ setError('Say what the banner opens, or choose "Nothing".'); return }
    if(form.link_type === 'url' && !/^https?:\/\//.test(form.link_value.trim())){ setError('Web links must start with https://'); return }
    if(form.starts_at && form.ends_at && form.ends_at <= form.starts_at){ setError('The end time is before the start time.'); return }

    const fd = new FormData()
    ;['title', 'subtitle', 'tag', 'bg_color', 'cta_label', 'link_type', 'department_id', 'semester_id'].forEach((k) => fd.append(k, (form[k] || '').trim()))
    fd.append('link_value', form.link_type === 'none' ? '' : form.link_value.trim())
    fd.append('starts_at', form.starts_at ? new Date(form.starts_at).toISOString() : '')
    fd.append('ends_at', form.ends_at ? new Date(form.ends_at).toISOString() : '')
    fd.append('is_active', publish ? 'true' : 'false')
    if(image) fd.append('image', image)
    if(form.id && removeImage && !image) fd.append('remove_image', 'true')

    setSaving(true)
    try{
      if(form.id) await updateBanner(form.id, fd)
      else await createBanner(fd)
      setNotice(!publish ? 'Saved as a draft. Students won\'t see it until you publish it.' : form.id ? 'Banner published. The app shows the change on its next refresh.' : 'Banner published to the app Home slider.')
      reset()
      await load()
    }catch(err){
      setError(err?.response?.data?.detail || 'Could not save the banner.')
    }finally{ setSaving(false) }
  }

  async function toggle(b){
    setError(''); setNotice('')
    const fd = new FormData()
    fd.append('is_active', b.is_active ? 'false' : 'true')
    try{
      await updateBanner(b.id, fd)
      await load()
    }catch(err){
      setError(err?.response?.data?.detail || 'Could not change the banner.')
    }
  }

  async function move(index, step){
    const next = [...banners]
    const target = index + step
    if(target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setBanners(next)
    try{
      const res = await reorderBanners(next.map((b) => b.id))
      setBanners(res.data || next)
    }catch(err){
      setError(err?.response?.data?.detail || 'Could not reorder banners.')
      load()
    }
  }

  async function remove(b){
    if(!window.confirm(`Delete "${b.title || 'this banner'}"? Students will stop seeing it.`)) return
    setError(''); setNotice('')
    try{
      await deleteBanner(b.id)
      if(form.id === b.id) reset()
      setNotice('Banner deleted.')
      await load()
    }catch(err){
      setError(err?.response?.data?.detail || 'Could not delete the banner.')
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  return (
    <div className="page">
      <div className="page-heading">
        <div><h1>Home Banners <span className="chip gray" style={{ verticalAlign: 'middle' }}>{liveCount} of {MAX_LIVE} live</span></h1><p>Upload banners for the slider at the top of the student app's Home screen.</p></div>
        <div className="page-actions">
          <button className="btn primary" onClick={() => { reset(); setError(''); setNotice('') }}><Icon name="plus" size={16} /> Add New Banner</button>
        </div>
      </div>

      <div className="bn-layout">
        <section>
          <div className="section-header"><div><h2>Slider order</h2><p>Students see live banners in this order. Use the arrows to move one.</p></div></div>
          <div className="bn-list">
            {loading ? <div className="card empty-state">Loading banners...</div> : banners.map((b, i) => {
              const st = STATUS[b.status] || STATUS.off
              return (
                <article className={`bn-card${form.id === b.id ? ' editing' : ''}`} key={b.id}>
                  <div className="bn-order">
                    <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${b.title || 'banner'} up`}><Icon name="chevronUp" size={14} /></button>
                    <b>{i + 1}</b>
                    <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === banners.length - 1} aria-label={`Move ${b.title || 'banner'} down`}><Icon name="chevronDown" size={14} /></button>
                  </div>
                  <div className="bn-thumb" style={{ '--bn-bg': b.bg_color || DEFAULT_COLOR }}>
                    {b.image_url ? <img src={b.image_url} alt="" /> : <span>{b.title}</span>}
                  </div>
                  <div className="event-body">
                    <strong>{b.title || 'Image banner'}</strong>
                    {b.subtitle && <small>{b.subtitle}</small>}
                    <small>
                      {b.department_id ? (deptName[b.department_id] || 'One department') : 'All students'}
                      {b.semester_id ? ' · one semester' : ''}
                      {b.starts_at ? ` · from ${formatWhen(b.starts_at)}` : ''}
                      {b.ends_at ? ` · until ${formatWhen(b.ends_at)}` : ''}
                    </small>
                  </div>
                  <div className="event-side">
                    <button type="button" className={`chip chip-toggle ${st.chip}`} onClick={() => toggle(b)} title={b.is_active ? 'Click to turn this banner off' : 'Click to turn this banner on'}>{st.label}</button>
                    <div className="row">
                      <button className="icon-btn primary" onClick={() => edit(b)} aria-label={`Edit ${b.title || 'banner'}`}><Icon name="edit" size={14} /></button>
                      <button className="icon-btn danger" onClick={() => remove(b)} aria-label={`Delete ${b.title || 'banner'}`}><Icon name="trash" size={14} /></button>
                    </div>
                  </div>
                </article>
              )
            })}
            {!loading && !banners.length && <div className="card empty-state">No banners yet. Add one with the form and it appears on the app's Home screen.</div>}
          </div>
          <p className="muted" style={{ fontSize: '.74rem', display: 'flex', gap: 6 }}><Icon name="info" size={14} /> Up to {MAX_LIVE} banners can be live at once. Turn one off to make room.</p>
        </section>

        <form className="card dept-form bn-form" onSubmit={(e) => save(e, true)}>
          <div className="dept-form-head"><div><h2>{form.id ? 'Edit Banner' : 'Add Banner'}</h2><p>Image, text and where it leads in the app.</p></div>{form.id && <button type="button" className="icon-btn" onClick={reset} aria-label="Cancel edit"><Icon name="x" size={15} /></button>}</div>
          <div className="dept-form-body">
            {error && <div className="error">{error}</div>}
            {notice && <div className="success-banner" style={{ margin: 0 }}>{notice}</div>}

            <BannerPreview form={form} imageSrc={shownImage} />

            <div className="field">Banner image <small>Best at 1600 × 900 (16:9). The app shows an image banner as the image alone, so put any text in the image. JPG, PNG or WebP up to {IMAGE_MAX_MB} MB.</small>
              <DropZone label={shownImage ? 'Replace image' : 'Upload banner image'} hint={`Drop an image or browse · up to ${IMAGE_MAX_MB} MB`} accept={IMAGE_ACCEPT} maxMb={IMAGE_MAX_MB} onFiles={pickImage} busy={saving} />
              {shownImage && <button type="button" className="field-hint link" style={{ float: 'none', justifySelf: 'start' }} onClick={() => { setImage(null); setImagePreview(''); setRemoveImage(true) }}>Remove image</button>}
            </div>

            <label className="field">Title <small>{shownImage ? 'Only shown here in the admin list. The app shows just the image.' : 'Shown on the banner in the app.'}</small><input value={form.title} onChange={set('title')} placeholder="e.g., Mid-sem exams start 22 Dec" maxLength={120} /></label>
            <label className="field">Subtitle<input value={form.subtitle} onChange={set('subtitle')} placeholder="One short line under the title" maxLength={200} /></label>
            <div className="field">Tag
              <input value={form.tag} onChange={set('tag')} placeholder="e.g., Important" maxLength={30} aria-label="Tag" />
              <div className="filter-chips">{TAG_PRESETS.map((t) => <button type="button" key={t} className={`chip ${form.tag === t ? 'blue on' : 'gray'}`} onClick={() => setForm((f) => ({ ...f, tag: f.tag === t ? '' : t }))}>{t}</button>)}</div>
            </div>
            <label className="field">Background colour
              <span className="bn-color"><input type="color" value={form.bg_color || DEFAULT_COLOR} onChange={(e) => setForm((f) => ({ ...f, bg_color: e.target.value.toUpperCase() }))} aria-label="Background colour" /><code>{form.bg_color}</code></span>
            </label>
            <label className="field">When a student taps it, open
              <select value={form.link_type} onChange={set('link_type')}>{Object.entries(LINKS).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}</select>
            </label>
            {form.link_type !== 'none' && (
              <div className="two-col">
                <label className="field">{form.link_type === 'url' ? 'Link' : form.link_type === 'document' ? 'Document' : 'Screen'}<input value={form.link_value} onChange={set('link_value')} placeholder={LINKS[form.link_type].placeholder} /></label>
                <label className="field">Button text<input value={form.cta_label} onChange={set('cta_label')} placeholder="e.g., View timetable" maxLength={40} /></label>
              </div>
            )}

            <div className="two-col">
              <label className="field">Department
                <select value={form.department_id} onChange={(e) => setForm((f) => ({ ...f, department_id: e.target.value, semester_id: '' }))}>
                  <option value="">All students</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.code ? `${d.code} · ` : ''}{shortName(d.name)} ({d.school})</option>)}
                </select>
              </label>
              <label className="field">Semester
                <select value={form.semester_id} onChange={set('semester_id')} disabled={!form.department_id}>
                  <option value="">All semesters</option>
                  {semesters.map((s) => <option key={s.id} value={s.id}>Sem {s.semester_number}</option>)}
                </select>
              </label>
            </div>
            <div className="two-col">
              <label className="field">Show from <small>Empty means now</small><input type="datetime-local" value={form.starts_at} onChange={set('starts_at')} /></label>
              <label className="field">Show until <small>Empty means no end</small><input type="datetime-local" value={form.ends_at} onChange={set('ends_at')} /></label>
            </div>
          </div>
          <div className="dept-form-foot"><button type="button" className="btn btn-outline" onClick={reset}>Cancel</button><button type="button" className="btn btn-outline" disabled={saving} onClick={(e) => save(e, false)}>Save draft</button><button className="btn primary" disabled={saving}><Icon name="send" size={15} /> {saving ? 'Saving...' : 'Publish now'}</button></div>
        </form>
      </div>
    </div>
  )
}
