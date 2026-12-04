import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'

const KIND_LABEL = { syllabus: 'Syllabus', pyq: 'Past papers', notes: 'Notes' }
const KIND_CHIP = { syllabus: 'blue', pyq: 'violet', notes: 'amber' }
const STATUS_TABS = [
  { key: 'open', label: 'Open' },
  { key: 'done', label: 'Done' },
  { key: 'dismissed', label: 'Dismissed' },
]
const UPLOAD_PATH = { syllabus: '/syllabus', pyq: '/pyqs', notes: '/notes' }

function when(value){
  if (!value) return ''
  return new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

function what(g){
  return [
    g.department_name || 'Unknown department',
    g.semester_number ? `Semester ${g.semester_number}` : 'All semesters',
    g.subject_name,
  ].filter(Boolean).join(' · ')
}

export default function ContentRequestsPage(){
  const [status, setStatus] = useState('open')
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [expanded, setExpanded] = useState('')

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const res = await api.get('/content-requests/', { params: { status_filter: status } })
      setGroups(res.data || [])
    } catch (e) {
      console.error(e)
      setError(e?.response?.status === 404
        ? 'The requests API is not live yet. It arrives with the backend update.'
        : 'Unable to load requests.')
      setGroups([])
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => { load() }, [load])

  const stats = useMemo(() => ({
    groups: groups.length,
    students: groups.reduce((n, g) => n + g.count, 0),
    syllabus: groups.filter((g) => g.kind === 'syllabus').reduce((n, g) => n + g.count, 0),
  }), [groups])

  const keyOf = (g) => [g.kind, g.department_id, g.semester_number ?? '', g.subject_id ?? '', g.status].join('|')

  async function resolve(g, next){
    const k = keyOf(g)
    setBusy(k)
    try {
      await api.post('/content-requests/resolve', {
        kind: g.kind,
        department_id: g.department_id,
        semester_number: g.semester_number,
        subject_id: g.subject_id,
        status: next,
        from_status: g.status,
      })
      await load()
    } catch (e) {
      console.error(e)
      setError('Could not update that request. Try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Requests</h1>
          <p>Students asking for a syllabus or papers that aren't uploaded yet. Upload it, then mark the request done.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-title">{status === 'open' ? 'Open requests' : 'Requests'}</div>
          <div className="stat-card-value">{stats.groups}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">Students asking</div>
          <div className="stat-card-value">{stats.students}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">For a syllabus</div>
          <div className="stat-card-value">{stats.syllabus}</div>
        </div>
      </div>

      <section className="card section-card">
        <div className="section-header">
          <div>
            <h2>What students want</h2>
            <p>Most asked first. Each row is one department and semester.</p>
          </div>
          <div className="filter-chips">
            {STATUS_TABS.map((t) => (
              <button type="button" key={t.key} className={`chip chip-toggle ${status === t.key ? 'blue on' : 'gray'}`} onClick={() => setStatus(t.key)}>{t.label}</button>
            ))}
          </div>
        </div>

        {error && <div className="error">{error}</div>}
        {loading && <p className="muted">Loading requests...</p>}

        {!loading && !error && groups.length === 0 && (
          <div className="empty-state">
            {status === 'open' ? 'No open requests. Students will appear here when they tap Request in the app.' : `No ${status} requests.`}
          </div>
        )}

        {!loading && groups.length > 0 && (
          <div className="recent-list">
            {groups.map((g) => {
              const k = keyOf(g)
              const open = expanded === k
              return (
                <div className="recent-item" key={k} style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <div className="item-title">{what(g)}</div>
                    <div className="item-meta">
                      {g.school_name ? `${g.school_name} · ` : ''}latest {when(g.latest_at)}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                      <span className={`chip ${KIND_CHIP[g.kind] || 'gray'}`}>{KIND_LABEL[g.kind] || g.kind}</span>
                      <button type="button" className="btn btn-ghost sm" onClick={() => setExpanded(open ? '' : k)}>
                        {g.count} {g.count === 1 ? 'student' : 'students'} {open ? '▴' : '▾'}
                      </button>
                    </div>
                    {open && (
                      <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: '.84rem' }}>
                        {g.requesters.map((r, i) => (
                          <li key={i} style={{ marginBottom: 4 }}>
                            <strong>{r.name || 'Student'}</strong> <span className="muted">· {when(r.created_at)}</span>
                            {r.message && <div style={{ whiteSpace: 'pre-wrap' }}>{r.message}</div>}
                          </li>
                        ))}
                        {g.count > g.requesters.length && <li className="muted">and {g.count - g.requesters.length} more</li>}
                      </ul>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {g.status === 'open' ? (
                      <>
                        <Link className="btn btn-outline sm" to={UPLOAD_PATH[g.kind] || '/syllabus'}>Upload</Link>
                        <button type="button" className="btn btn-ghost sm" disabled={busy === k} onClick={() => resolve(g, 'dismissed')}>Dismiss</button>
                        <button type="button" className="btn primary sm" disabled={busy === k} onClick={() => resolve(g, 'done')}>Mark done</button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-outline sm" disabled={busy === k} onClick={() => resolve(g, 'open')}>Reopen</button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
