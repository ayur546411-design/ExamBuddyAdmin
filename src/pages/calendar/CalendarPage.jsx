import React, { useEffect, useMemo, useState } from 'react'
import Icon from '../../components/Icon'
import { useDirectory, Breadcrumbs, DirectoryLevel } from '../../components/Directory'

// The backend has no calendar API yet, so events are kept in this browser (per department)
// until one exists. The page is built so swapping storage for API calls is a small change.

const CATEGORIES = {
  official: { label: 'Official Holiday', chip: 'blue', color: '#2563eb', bg: '#eff6ff' },
  restricted: { label: 'Restricted Holiday', chip: 'amber', color: '#d97706', bg: '#fffbeb' },
  academic: { label: 'Academic Plan', chip: 'violet', color: '#7c3aed', bg: '#f5f3ff' },
  exam: { label: 'Examination', chip: 'red', color: '#dc2626', bg: '#fef2f2' },
}
const AUDIENCES = ['All students', '1st Year', '2nd Year', '3rd Year', '4th Year', 'Faculty']
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
function sessionFor(date){ const y = date.getFullYear(); return date.getMonth() >= 6 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}` }

const blankEvent = () => ({ id: null, title: '', category: 'official', audience: ['All students'], start: iso(new Date()), end: iso(new Date()), session: sessionFor(new Date()), description: '' })

function storageKey(deptId){ return `eb_calendar_${deptId}` }

export default function CalendarPage(){
  const dir = useDirectory('eb_dir_calendar', 2)
  const deptId = dir.path.department?.id
  const [events, setEvents] = useState([])
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [selectedDay, setSelectedDay] = useState(null)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [form, setForm] = useState(blankEvent)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if(!deptId) return
    try { setEvents(JSON.parse(localStorage.getItem(storageKey(deptId))) || []) } catch { setEvents([]) }
  }, [deptId])

  function persist(next){
    setEvents(next)
    localStorage.setItem(storageKey(deptId), JSON.stringify(next))
  }

  const days = useMemo(() => {
    const first = new Date(month)
    const start = new Date(first); start.setDate(1 - first.getDay())
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  }, [month])

  const eventsOn = (key) => events.filter((e) => e.start <= key && key <= (e.end || e.start))
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return events
      .filter((e) => filter === 'all' || e.category === filter)
      .filter((e) => !selectedDay || (e.start <= selectedDay && selectedDay <= (e.end || e.start)))
      .filter((e) => !q || `${e.title} ${e.description}`.toLowerCase().includes(q))
      .sort((a, b) => a.start.localeCompare(b.start))
  }, [events, filter, selectedDay, query])

  function save(e){
    e.preventDefault()
    setError(''); setNotice('')
    if(!form.title.trim()){ setError('Add an event title.'); return }
    if(form.end && form.end < form.start){ setError('End date is before the start date.'); return }
    const item = { ...form, title: form.title.trim(), id: form.id || `ev_${Date.now()}` }
    persist(form.id ? events.map((x) => x.id === form.id ? item : x) : [...events, item])
    setNotice(form.id ? 'Event updated.' : 'Event added.')
    setForm(blankEvent())
  }

  function remove(ev){
    if(!window.confirm(`Delete "${ev.title}"?`)) return
    persist(events.filter((x) => x.id !== ev.id))
    if(form.id === ev.id) setForm(blankEvent())
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const toggleAudience = (a) => setForm((f) => ({ ...f, audience: f.audience.includes(a) ? f.audience.filter((x) => x !== a) : [...f.audience, a] }))
  const todayKey = iso(new Date())

  return (
    <div className="page">
      <div className="page-heading">
        <div><h1>Academic Calendar Manager <span className="chip gray" style={{ verticalAlign: 'middle' }}>Year {month.getFullYear()}</span></h1><p>Create, manage, and schedule academic events, holidays, and deadlines for the student app.</p></div>
        {dir.complete && <div className="page-actions">
          <div className="search-input" style={{ width: 220 }}><Icon name="search" size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events..." aria-label="Search events" /></div>
          <button className="btn primary" onClick={() => { setForm(blankEvent()); setNotice('') }}><Icon name="plus" size={16} /> Add New Event</button>
        </div>}
      </div>
      <div className="notice-banner"><Icon name="alert" size={16} /> The backend has no calendar API yet, so events are saved in this browser only and do not reach the app. <span className="banner-tag">Preview</span></div>
      <Breadcrumbs root="Calendar" dir={dir} finalLabel="Events" />

      {!dir.complete ? <DirectoryLevel dir={dir} /> : (
        <div className="calendar-layout">
          <div style={{ display: 'grid', gap: 14 }}>
            <div className="card mini-cal">
              <div className="mini-cal-head">
                <button className="icon-btn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><Icon name="chevronLeft" size={16} /></button>
                <span>{MONTHS[month.getMonth()]} {month.getFullYear()}</span>
                <button className="icon-btn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><Icon name="chevronRight" size={16} /></button>
              </div>
              <div className="mini-cal-grid">
                {DOW.map((d) => <span className="dow" key={d}>{d}</span>)}
                {days.map((d) => {
                  const key = iso(d)
                  const evs = eventsOn(key)
                  const cls = [d.getMonth() !== month.getMonth() ? 'out' : '', selectedDay === key ? 'selected' : ''].join(' ')
                  return (
                    <button key={key} className={cls} onClick={() => setSelectedDay(selectedDay === key ? null : key)} aria-label={`${d.toDateString()}${evs.length ? `, ${evs.length} events` : ''}`} style={key === todayKey && selectedDay !== key ? { fontWeight: 800, color: 'var(--eb-primary)' } : undefined}>
                      {d.getDate()}
                      {evs.length > 0 && <span className="dots">{evs.slice(0, 3).map((e) => <i key={e.id} className={`cat-${e.category}`} />)}</span>}
                    </button>
                  )
                })}
              </div>
              <div className="legend">{Object.entries(CATEGORIES).map(([k, c]) => <span key={k}><i className={`cat-${k}`} />{c.label.split(' ')[0]}</span>)}</div>
            </div>
            <div className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontWeight: 700, fontSize: '.85rem' }}>Filter by category <Icon name="filter" size={15} /></div>
              <div className="filter-chips">
                <button className={`chip blue${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>All</button>
                {Object.entries(CATEGORIES).map(([k, c]) => <button key={k} className={`chip ${c.chip}${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{c.label}</button>)}
              </div>
            </div>
            <p className="muted" style={{ fontSize: '.74rem', margin: 0, display: 'flex', gap: 6 }}><Icon name="info" size={14} /> Select a date to view its events. Dates use your local time.</p>
          </div>

          <section>
            <div className="section-header"><h2>All Events &amp; Academic Schedule{selectedDay ? ` · ${parse(selectedDay).toDateString()}` : ''}</h2><span className="muted" style={{ fontSize: '.75rem' }}>{dir.path.department?.code || ''}</span></div>
            <div className="event-list">
              {shown.map((ev) => {
                const c = CATEGORIES[ev.category] || CATEGORIES.official
                const d = parse(ev.start)
                return (
                  <article className="event-card" key={ev.id} style={{ '--accent': c.color, '--accent-bg': c.bg }}>
                    <div className="event-date"><b>{String(d.getDate()).padStart(2, '0')}</b><small>{MONTHS[d.getMonth()].slice(0, 3)}</small></div>
                    <div className="event-body">
                      <strong>{ev.title}</strong>
                      <small>{d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}{ev.end && ev.end !== ev.start ? ` – ${parse(ev.end).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}` : ''} · {DOW[d.getDay()]}</small>
                      <small>{ev.audience.join(', ')}{ev.session ? ` · Session ${ev.session}` : ''}</small>
                    </div>
                    <div className="event-side">
                      <span className={`chip ${c.chip}`}>{c.label}</span>
                      <div className="row">
                        <button className="icon-btn primary" onClick={() => { setForm({ ...ev }); setNotice('') }} aria-label="Edit"><Icon name="edit" size={14} /></button>
                        <button className="icon-btn danger" onClick={() => remove(ev)} aria-label="Delete"><Icon name="trash" size={14} /></button>
                      </div>
                    </div>
                  </article>
                )
              })}
              {!shown.length && <div className="card empty-state">No events{selectedDay ? ' on this date' : ''} yet. Add one with the form.</div>}
            </div>
            <p className="muted" style={{ fontSize: '.74rem' }}>Showing {shown.length} of {events.length} events</p>
          </section>

          <form className="card dept-form cal-form" onSubmit={save}>
            <div className="dept-form-head"><div><h2>{form.id ? 'Edit Event' : 'Add/Edit Event Details'}</h2><p>Create an event for your academic calendar.</p></div>{form.id && <button type="button" className="icon-btn" onClick={() => setForm(blankEvent())} aria-label="Cancel edit"><Icon name="x" size={15} /></button>}</div>
            <div className="dept-form-body">
              {error && <div className="error">{error}</div>}
              {notice && <div className="success-banner" style={{ margin: 0 }}>{notice}</div>}
              <label className="field">Event title<input value={form.title} onChange={set('title')} placeholder="e.g., Mahatma Gandhi Birthday" /></label>
              <label className="field">Event category<select value={form.category} onChange={set('category')}>{Object.entries(CATEGORIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</select></label>
              <div className="field">Target audience
                <div className="filter-chips">{AUDIENCES.map((a) => <button type="button" key={a} className={`chip ${form.audience.includes(a) ? 'blue on' : 'gray'}`} onClick={() => toggleAudience(a)}>{a}</button>)}</div>
              </div>
              <div className="two-col">
                <label className="field">Start date<input type="date" value={form.start} onChange={set('start')} /></label>
                <label className="field">End date<input type="date" value={form.end} onChange={set('end')} /></label>
              </div>
              <label className="field">Session year<input value={form.session} onChange={set('session')} placeholder="2026-27" /></label>
              <label className="field">Description<textarea rows="3" value={form.description} onChange={set('description')} placeholder="Briefly describe this holiday, exam, or event for the app view..." /></label>
            </div>
            <div className="dept-form-foot"><button type="button" className="btn btn-outline" onClick={() => setForm(blankEvent())}>Cancel</button><button className="btn primary"><Icon name="check" size={15} /> {form.id ? 'Save Changes' : 'Save Event'}</button></div>
          </form>
        </div>
      )}
    </div>
  )
}
