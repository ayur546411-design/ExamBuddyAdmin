import React, { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../api/client'

// Elective Hub lets students add subjects from other departments (for example
// a BCA student taking Commerce or English). It shows in the app only for the
// departments switched on here. Everything starts off.

function groupBySchool(rows){
  const groups = new Map()
  rows.forEach((d) => {
    const key = d.school_name || 'Other'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(d)
  })
  return [...groups.entries()]
}

export default function ElectiveHubPage(){
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const res = await api.get('/elective-hub/admin/departments')
      setRows(res.data || [])
    } catch (e) {
      console.error(e)
      setError(e?.response?.status === 404
        ? 'The Elective Hub API is not live yet. It arrives with the backend update.'
        : 'Unable to load departments.')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function setEnabled(ids, enabled, busyKey){
    if (!ids.length) return
    setBusy(busyKey)
    setError('')
    try {
      await api.put('/elective-hub/admin/departments', { department_ids: ids, enabled })
      setRows((prev) => prev.map((d) => (ids.includes(d.id) ? { ...d, enabled } : d)))
    } catch (e) {
      console.error(e)
      setError('Could not save that change. Try again.')
    } finally {
      setBusy('')
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((d) => {
      if (filter === 'on' && !d.enabled) return false
      if (filter === 'off' && d.enabled) return false
      if (!q) return true
      return [d.name, d.code, d.school_name].some((v) => (v || '').toLowerCase().includes(q))
    })
  }, [rows, query, filter])

  const stats = useMemo(() => ({
    on: rows.filter((d) => d.enabled).length,
    using: rows.reduce((n, d) => n + (d.students_using || 0), 0),
    added: rows.reduce((n, d) => n + (d.subjects_added || 0), 0),
  }), [rows])

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Elective Hub</h1>
          <p>Students of the departments switched on here can add subjects from any other department (electives like Commerce or English for BCA) and study their syllabus and past papers in the app. Departments that are off don't see it.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-title">Departments on</div>
          <div className="stat-card-value">{stats.on} <small className="muted" style={{ fontSize: '.9rem' }}>of {rows.length}</small></div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">Students using it</div>
          <div className="stat-card-value">{stats.using}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">Subjects added</div>
          <div className="stat-card-value">{stats.added}</div>
        </div>
      </div>

      <section className="card section-card">
        <div className="section-header">
          <div>
            <h2>Departments</h2>
            <p>Switch it on for each department, or for a whole school at once.</p>
          </div>
          <div className="filter-chips">
            {[['all', 'All'], ['on', 'On'], ['off', 'Off']].map(([key, label]) => (
              <button type="button" key={key} className={`chip chip-toggle ${filter === key ? 'blue on' : 'gray'}`} onClick={() => setFilter(key)}>{label}</button>
            ))}
          </div>
        </div>

        <div className="audit-search">
          <div className="search-input">
            <input type="search" placeholder="Search department or school" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search departments" />
          </div>
        </div>

        {error && <div className="error">{error}</div>}
        {loading && <p className="muted">Loading departments...</p>}
        {!loading && !error && visible.length === 0 && <div className="empty-state">No departments match.</div>}

        {!loading && groupBySchool(visible).map(([school, depts]) => {
          const ids = depts.map((d) => d.id)
          const allOn = depts.every((d) => d.enabled)
          return (
            <div key={school} style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '8px 0' }}>
                <strong>{school}</strong>
                <button type="button" className="btn btn-outline sm" disabled={busy === school}
                  onClick={() => setEnabled(ids, !allOn, school)}>
                  {allOn ? 'Turn off for all' : 'Turn on for all'}
                </button>
              </div>
              <div className="table-wrap">
                <table className="table" style={{ minWidth: 560 }}>
                  <thead>
                    <tr><th>Department</th><th>Students</th><th>Using it</th><th>Subjects added</th><th style={{ textAlign: 'right' }}>Elective Hub</th></tr>
                  </thead>
                  <tbody>
                    {depts.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <div className="item-title">{d.name}</div>
                          <div className="item-meta">{d.code}{d.is_active === false ? ' · inactive' : ''}</div>
                        </td>
                        <td>{d.students}</td>
                        <td>{d.students_using}</td>
                        <td>{d.subjects_added}</td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <span className={`chip ${d.enabled ? 'green' : 'gray'}`}>{d.enabled ? 'On' : 'Off'}</span>
                            <button type="button" role="switch" aria-checked={d.enabled} aria-label={`Elective Hub for ${d.name}`}
                              className={`dr-switch${d.enabled ? ' on' : ''}`} disabled={busy === d.id}
                              onClick={() => setEnabled([d.id], !d.enabled, d.id)}>
                              <span />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}
