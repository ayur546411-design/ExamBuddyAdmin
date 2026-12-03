import React, { useState } from 'react'
import api from '../../api/client'
import Icon from '../../components/Icon'
import { useDirectory, Breadcrumbs, DirectoryLevel, shortName } from '../../components/Directory'

const HISTORY_KEY = 'eb_broadcast_history'

function readHistory(){
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [] } catch { return [] }
}

export default function NoticeBroadcastPage(){
  const dir = useDirectory('eb_dir_notice', 3)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [history, setHistory] = useState(readHistory)
  const { path } = dir
  const audience = [shortName(path.department?.name), path.semester ? `Sem ${path.semester.semester_number}` : null].filter(Boolean).join(' ')

  async function send(e){
    e.preventDefault()
    setError(''); setNotice('')
    if(!title.trim() || !message.trim()){ setError('Add a title and a message.'); return }
    if(!window.confirm(`Send "${title.trim()}" to students in the app now?`)) return
    setSending(true)
    try{
      const body = `${message.trim()}\n\nFor: ${[shortName(path.school?.name), audience].filter(Boolean).join(' · ')}`
      const res = await api.post('/notifications/broadcast', { title: title.trim(), body })
      const count = Array.isArray(res.data) ? res.data.length : null
      const entry = { title: title.trim(), message: message.trim(), audience, sentAt: new Date().toISOString(), count }
      const next = [entry, ...history].slice(0, 30)
      setHistory(next)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
      setNotice(`Notice sent${count != null ? ` to ${count} app users` : ''}.`)
      setTitle(''); setMessage('')
    }catch(err){
      setError(err?.response?.data?.detail || 'Could not send the notice.')
    }finally{ setSending(false) }
  }

  return (
    <div className="page">
      <div className="page-heading"><div><h1>Notice Broadcast</h1><p>Publish a notice to the mobile app without hardcoding anything in the app UI.</p></div></div>
      <Breadcrumbs root="Notice" dir={dir} finalLabel="Broadcast" />

      {!dir.complete ? <DirectoryLevel dir={dir} /> : (
        <div className="notice-layout">
          <form className="notice-form" onSubmit={send}>
            <div className="dir-head-title" style={{ marginBottom: 6 }}>
              <button type="button" className="back-btn" onClick={dir.back} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
              <h2 style={{ margin: 0, fontSize: '1.3rem' }}>Send Notice</h2>
            </div>
            {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
            {notice && <div className="success-banner" style={{ marginTop: 12 }}>{notice}</div>}
            <h3>Title</h3>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add Title" maxLength={120} aria-label="Title" />
            <h3>Message</h3>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Enter message to broadcast on app" aria-label="Message" />
            <div className="notice-send">
              <div><small>Sending to:</small><strong>{audience || 'Selected group'}</strong></div>
              <button className="btn primary" disabled={sending} style={{ minWidth: 120 }}>{sending ? 'Sending...' : <>Send <Icon name="send" size={15} /></>}</button>
            </div>
            <p className="muted" style={{ fontSize: '.74rem', marginTop: 12 }}>Note: the backend currently delivers broadcasts to every active app user. The group you picked is added to the end of the message.</p>
          </form>

          <section className="past-broadcasts">
            <h3>Past Broadcasts:</h3>
            <p>Click to preview a message in the send section</p>
            {history.length ? history.map((h, i) => (
              <div key={i} style={{ marginBottom: 4 }}>
                <button type="button" onClick={() => { setTitle(h.title); setMessage(h.message) }}>{h.title}</button>
                <small>{h.audience ? `${h.audience} · ` : ''}{new Date(h.sentAt).toLocaleString()}</small>
              </div>
            )) : <p className="muted" style={{ fontWeight: 400 }}>No broadcasts sent from this browser yet.</p>}
          </section>
        </div>
      )}
    </div>
  )
}
