import React, { useEffect, useMemo, useState } from 'react'
import api from '../api/client'
import Icon from './Icon'

// Folder-style navigation used by the PYQ, Syllabus, Notes, Notice and Calendar pages:
// School -> Department -> Semester -> Subject. The chosen path is kept per page in
// sessionStorage, so an admin picks each level once and keeps working inside it.

const LEVELS = ['school', 'department', 'semester', 'subject']
const LABELS = { school: 'School', department: 'Department', semester: 'Semester', subject: 'Subject' }

function readStored(key){
  try { return JSON.parse(sessionStorage.getItem(key)) || {} } catch { return {} }
}

export function shortName(name = ''){
  return name.replace(/^School of Studies of /i, '').replace(/^School of /i, '').replace(/^Department of /i, '')
}

export function semesterLabel(sem){
  return sem ? `Sem ${sem.semester_number}` : ''
}

export function useDirectory(storageKey, depth = 4){
  const levels = LEVELS.slice(0, depth)
  const [path, setPath] = useState(() => readStored(storageKey))

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(path))
  }, [storageKey, path])

  const level = levels.find((l) => !path[l]) || null // next level to choose; null = complete

  function choose(levelName, item){
    const idx = LEVELS.indexOf(levelName)
    const next = {}
    LEVELS.slice(0, idx).forEach((l) => { if(path[l]) next[l] = path[l] })
    next[levelName] = item
    setPath(next)
  }

  function goTo(levelName){
    // Go back to choosing `levelName` (clears it and everything below).
    const idx = LEVELS.indexOf(levelName)
    const next = {}
    LEVELS.slice(0, idx).forEach((l) => { if(path[l]) next[l] = path[l] })
    setPath(next)
  }

  function back(){
    const chosen = levels.filter((l) => path[l])
    if(chosen.length) goTo(chosen[chosen.length - 1])
  }

  return { path, level, levels, choose, goTo, back, complete: level === null }
}

export function Breadcrumbs({ root, dir, finalLabel }){
  const chosen = dir.levels.filter((l) => dir.path[l])
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <Icon name="home" size={14} />
      <button type="button" onClick={() => dir.goTo('school')}>{root}</button>
      {chosen.map((l) => (
        <React.Fragment key={l}>
          <Icon name="chevronRight" size={14} />
          <button type="button" onClick={() => dir.goTo(LEVELS[LEVELS.indexOf(l) + 1] || l)}>
            {l === 'semester' ? semesterLabel(dir.path[l]) : shortName(dir.path[l].name || dir.path[l].code)}
          </button>
        </React.Fragment>
      ))}
      <Icon name="chevronRight" size={14} />
      <span className="current">{dir.level ? `Select ${LABELS[dir.level]}` : finalLabel}</span>
    </nav>
  )
}

function useLevelItems(level, path){
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const parentId = level === 'department' ? path.school?.id : level === 'semester' ? path.department?.id : level === 'subject' ? path.semester?.id : 'root'

  useEffect(() => {
    if(!level) return
    let cancelled = false
    async function load(){
      setLoading(true); setError(''); setItems([])
      try{
        let rows = []
        if(level === 'school'){
          rows = (await api.get('/schools/')).data || []
          // Department counts for the cards (one request per school, in parallel).
          const counts = await Promise.allSettled(rows.map((s) => api.get(`/schools/${s.id}/departments`)))
          rows = rows.map((s, i) => ({ ...s, _departments: counts[i].status === 'fulfilled' ? (counts[i].value.data || []).length : null }))
        } else if(level === 'department'){
          rows = (await api.get(`/schools/${path.school.id}/departments`)).data || []
        } else if(level === 'semester'){
          rows = ((await api.get('/semesters/', { params: { department_id: path.department.id } })).data || [])
            .sort((a, b) => Number(a.semester_number) - Number(b.semester_number))
        } else if(level === 'subject'){
          rows = (await api.get('/subjects/', { params: { semester_id: path.semester.id } })).data || []
        }
        if(!cancelled) setItems(rows)
      }catch(e){
        if(!cancelled) setError(e?.response?.data?.detail || `Could not load ${LABELS[level].toLowerCase()}s.`)
      }finally{ if(!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [level, parentId])

  return { items, loading, error }
}

function cardText(level, item){
  if(level === 'school') return { title: item.name, sub: item._departments != null ? `${item._departments} Department${item._departments === 1 ? '' : 's'}` : item.code }
  if(level === 'department') return { title: item.name, sub: [item.code, item.total_semesters ? `${item.total_semesters} semesters` : null, item.duration_years ? `${item.duration_years} years` : null].filter(Boolean).join(' • ') }
  if(level === 'semester') return { title: `Semester ${item.semester_number}`, sub: item.academic_year || '' }
  return { title: item.name || item.code, sub: [item.code, item.credits ? `${item.credits} credits` : null].filter(Boolean).join(' • ') }
}

export function DirectoryLevel({ dir, extraCards = null }){
  const { items, loading, error } = useLevelItems(dir.level, dir.path)
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const level = dir.level
  useEffect(() => { setQuery(''); setShowAll(false) }, [level])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? items.filter((i) => `${i.name || ''} ${i.code || ''} ${i.semester_number || ''}`.toLowerCase().includes(q)) : items
  }, [items, query])
  const LIMIT = 8
  const visible = showAll || query ? filtered : filtered.slice(0, LIMIT)

  if(!level) return null
  const label = LABELS[level]
  return (
    <section>
      <div className="dir-head">
        <div className="dir-head-title">
          {level !== 'school' && <button type="button" className="back-btn" onClick={dir.back} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>}
          <div><h2>Select {label}</h2><p>Choose your {label.toLowerCase()} to continue</p></div>
        </div>
        {items.length > 6 && (
          <div style={{ display: 'grid', justifyItems: 'end', gap: 6 }}>
            <div className="search-input" style={{ width: 260 }}>
              <Icon name="search" size={15} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${label.toLowerCase()}...`} aria-label={`Search ${label.toLowerCase()}`} />
            </div>
            {filtered.length > LIMIT && !query && (
              <button type="button" className="text-button" onClick={() => setShowAll((s) => !s)}>
                {showAll ? 'Show less' : `View All (${filtered.length} available)`} <Icon name="chevronDown" size={14} />
              </button>
            )}
          </div>
        )}
      </div>
      {error && <div className="error">{error}</div>}
      {loading ? <div className="card empty-state">Loading {label.toLowerCase()}s...</div> : (
        <div className="dir-grid">
          {level === 'subject' && extraCards}
          {visible.map((item, i) => {
            const t = cardText(level, item)
            return (
              <button type="button" className="dir-card" key={item.id} onClick={() => dir.choose(level, item)}>
                <span className={`tone tone-${i % 8}`}><Icon name="book" size={20} /></span>
                <span style={{ minWidth: 0 }}><strong>{t.title}</strong>{t.sub && <small>{t.sub}</small>}</span>
                <Icon name="chevronRight" className="chev" />
              </button>
            )
          })}
          {!visible.length && !error && <div className="card empty-state" style={{ gridColumn: '1 / -1' }}>No {label.toLowerCase()}s found{query ? ' for that search' : ''}.</div>}
        </div>
      )}
    </section>
  )
}
