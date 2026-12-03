import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import StatCard from '../../components/StatCard'
import Icon from '../../components/Icon'
import { timeAgo, initials } from '../../utils/format'

const ACTION = {
  published: { label: 'Published', tone: 'green' },
  active: { label: 'Published', tone: 'green' },
  draft: { label: 'Moved to Draft', tone: 'amber' },
  processing: { label: 'Processing', tone: 'blue' },
  incomplete: { label: 'Incomplete', tone: 'red' },
  failed: { label: 'Failed', tone: 'red' },
  deleted: { label: 'Deleted', tone: 'red' },
}
const AUDIT_TONE = { upload: 'green', create: 'green', edit: 'amber', update: 'amber', publish: 'blue', delete: 'red', login: 'blue', logout: 'gray' }

function lastAction(doc){
  if(doc.updated_at && doc.created_at && Math.abs(new Date(doc.updated_at) - new Date(doc.created_at)) < 60000) return { label: 'Newly Uploaded', tone: 'blue' }
  if(!doc.updated_at) return { label: 'Newly Uploaded', tone: 'blue' }
  return ACTION[doc.status] || { label: doc.status || 'Updated', tone: 'gray' }
}

function AdminActivityAudit(){
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState([])
  const [state, setState] = useState('loading') // loading | ready | unavailable | error

  async function load(adminId){
    setState('loading')
    try{
      const res = await api.get('/audit', { params: { admin_id: adminId || undefined, days: 7 }, skipAuthRedirect: true })
      const items = res.data?.items || (Array.isArray(res.data) ? res.data : [])
      setRows(items)
      setState('ready')
    }catch(e){
      setRows([])
      setState(e?.response?.status === 404 || e?.response?.status === 405 ? 'unavailable' : 'error')
    }
  }
  useEffect(() => { load('') }, [])

  const first = rows[0]
  return (
    <section className="card section-card">
      <div className="section-header"><div><h2>Admin Activity Audit</h2><p>Displaying action logs for the last 7 days</p></div><Link to="/audit" className="btn btn-outline sm">Open audit log</Link></div>
      <form className="audit-search" onSubmit={(e) => { e.preventDefault(); load(query.trim()) }}>
        <div className="search-input"><Icon name="search" size={15} /><input value={query} onChange={(e) => setQuery(e.target.value.toUpperCase())} placeholder="Search Admin ID (e.g., EB-26-001)..." aria-label="Search admin ID" /></div>
        <button className="btn primary">Search</button>
      </form>
      {state === 'loading' && <div className="empty-state">Loading activity...</div>}
      {state === 'unavailable' && <div className="empty-state">Activity logging is not on the server yet. Once the backend serves <code>/audit</code>, admin actions will show here.</div>}
      {state === 'error' && <div className="empty-state">Could not load admin activity.</div>}
      {state === 'ready' && !rows.length && <div className="empty-state">No admin activity{query ? ` for ${query}` : ''} in the last 7 days.</div>}
      {state === 'ready' && rows.length > 0 && <>
        {query && first && (
          <div className="audit-identity">
            <div><strong>ID: {first.admin_id || query}</strong>{first.admin_role && <span className="chip blue">Role: {first.admin_role}</span>}</div>
            <div className="sessions">{first.last_login && <span className="login">Latest Login: {new Date(first.last_login).toLocaleString()}</span>}{first.last_logout && <span>Latest Logout: {new Date(first.last_logout).toLocaleString()}</span>}</div>
          </div>
        )}
        <div className="table-wrap card table-card" style={{ boxShadow: 'none' }}>
          <table className="table">
            <thead><tr><th>S.No</th><th>Admin</th><th>Action type</th><th>Target detail</th><th>Timestamp</th></tr></thead>
            <tbody>{rows.slice(0, 10).map((r, i) => {
              const a = String(r.action || '').toLowerCase()
              return <tr key={r.id || i}><td>{i + 1}</td><td>{r.admin_name || r.admin_id || '—'}</td><td><span className={`chip ${AUDIT_TONE[a] || 'gray'}`}>{r.action}</span></td><td>{r.document_title || r.details || r.document_id || '—'}</td><td>{timeAgo(r.timestamp || r.created_at)}</td></tr>
            })}</tbody>
          </table>
        </div>
      </>}
    </section>
  )
}

export default function DashboardPage(){
  const [stats, setStats] = useState(null)
  const [recent, setRecent] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    async function load(){
      try{
        const res = await api.get('/documents/stats')
        const data = res?.data || {}
        setStats(data)
        const base = data.recent || []
        setRecent(base)
        // The stats endpoint returns only id/title/type/status; fetch the rest for the table.
        const details = await Promise.allSettled(base.map((d) => api.get(`/documents/${d.id}`)))
        setRecent(base.map((d, i) => details[i].status === 'fulfilled' ? { ...d, ...details[i].value.data } : d))
      }catch(e){
        console.error('[Dashboard] Failed to load stats:', e)
        setError('Could not load dashboard stats.')
        setStats({ total: 0, published: 0, draft: 0, processing: 0, incomplete: 0, failed: 0, recent: [] })
      }
    }
    load()
  }, [])

  return (
    <div className="page">
      <div className="page-heading"><div><h1>Admin Dashboard</h1><p>Monitor uploads, extraction health, and publication status.</p></div></div>
      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
      {!stats ? <div className="card empty-state">Loading dashboard...</div> : (
        <>
          <div className="stats-grid">
            <StatCard title="Total Documents" value={stats.total} />
            <StatCard title="Published" value={stats.published} />
            <StatCard title="Draft" value={stats.draft} />
            <StatCard title="Processing" value={stats.processing} />
            <StatCard title="Incomplete" value={stats.incomplete} />
            <StatCard title="Failed" value={stats.failed} />
            <StatCard title="Active Admins" value={stats.active_admins != null ? `${stats.active_admins}${stats.total_admins ? ` of ${stats.total_admins}` : ''}` : '—'} subtitle={stats.active_admins != null ? null : 'Not reported by server yet'} accent="highlight" />
          </div>

          <section className="card section-card table-card">
            <div className="section-header" style={{ padding: '18px 20px 0' }}>
              <div><h2>Recent Uploads</h2><p>Quick access to latest document processing and review</p></div>
              <Link to="/documents" className="btn btn-outline sm">View all documents</Link>
            </div>
            {recent.length === 0 ? <div className="empty-state">No recent uploads yet.</div> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Document title &amp; type</th><th>Last action</th><th>Modified by</th><th>Timestamp</th><th style={{ textAlign: 'right' }}>Method</th></tr></thead>
                  <tbody>
                    {recent.map((d) => {
                      const act = lastAction(d)
                      const who = d.uploaded_by_admin ? (d.uploaded_by_admin_name || `Admin ${String(d.uploaded_by_admin).replace(/^admin-/i, '').slice(0, 8).toUpperCase()}`) : 'System'
                      return (
                        <tr key={d.id}>
                          <td><Link to={`/documents/${d.id}`} className="cell-title">{d.title || 'Untitled document'}</Link><div className="cell-sub">{d.document_type} · {d.status}</div></td>
                          <td><span className={`chip dot ${act.tone}`}>{act.label}</span></td>
                          <td><span className="person">{d.uploaded_by_admin ? <span className="avatar">{initials(who.replace(/^Admin /, ''))}</span> : <span className="avatar" style={{ background: '#f1f5f9', color: '#64748b' }}><Icon name="cpu" size={13} /></span>}{who}</span></td>
                          <td className="muted">{timeAgo(d.updated_at || d.created_at)}</td>
                          <td style={{ textAlign: 'right' }}><span className={`chip ${d.uploaded_by_admin ? 'gray' : 'green'}`}>{d.uploaded_by_admin ? 'Manual' : 'Auto'}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <AdminActivityAudit />
        </>
      )}
    </div>
  )
}
