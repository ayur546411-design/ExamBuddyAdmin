import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api from '../../api/client'
import { getDocument, reprocessDocument, publishDocument, unpublishDocument, updateDocument, getProcessingStatus } from '../../api/documentsApi'
import ConfirmDialog from '../../components/ConfirmDialog'
import Icon from '../../components/Icon'
import usePolling from '../../hooks/usePolling'
import { timeAgo } from '../../utils/format'

const statusOptions = ['active', 'draft', 'published', 'processing', 'incomplete', 'failed']
const editableFields = ['title', 'description', 'academic_year', 'keywords', 'status', 'document_type', 'youtube_url', 'video_title']
const LIVE = ['active', 'published']

function snapshot(doc, json){
  if(!doc) return ''
  return JSON.stringify([editableFields.map((f) => doc[f] ?? ''), json])
}

function statusChip(status){
  const s = (status || 'draft').toLowerCase()
  if(LIVE.includes(s)) return { cls: 'green', label: 'Live · visible in app' }
  if(s === 'processing') return { cls: 'blue', label: 'Processing' }
  if(s === 'failed') return { cls: 'red', label: 'Failed' }
  if(s === 'incomplete') return { cls: 'amber', label: 'Incomplete · hidden from app' }
  return { cls: 'amber', label: 'Draft · hidden from app' }
}

function youtubeId(url = ''){
  const m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/)
  return m ? m[1] : null
}

export default function DocumentDetailPage(){
  const { id } = useParams()
  const navigate = useNavigate()
  const [doc, setDoc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [extractJson, setExtractJson] = useState('')
  const [contentData, setContentData] = useState(null)
  const [previewMode, setPreviewMode] = useState('edit')
  const [saving, setSaving] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishLoading, setPublishLoading] = useState(false)
  const [tab, setTab] = useState('details')
  const [baseline, setBaseline] = useState('')
  const [notice, setNotice] = useState(null)
  const [keywordDraft, setKeywordDraft] = useState('')
  const [placement, setPlacement] = useState({})
  const [copied, setCopied] = useState(false)

  function applyDoc(data){
    const parsed = data?.structured_json || {}
    const json = JSON.stringify(parsed, null, 2)
    setDoc(data)
    setContentData(parsed)
    setExtractJson(json)
    setBaseline(snapshot(data, json))
  }

  async function reload(){
    const r = await getDocument(id)
    applyDoc(r.data)
    return r.data
  }

  useEffect(()=>{
    let alive = true
    async function load(){
      setLoading(true)
      setError(null)
      try{
        const res = await getDocument(id)
        if(alive) applyDoc(res.data)
      }catch(e){
        console.error(e)
        if(alive) setError(e?.response?.data?.detail || e?.message || 'Failed to load document')
      }finally{ if(alive) setLoading(false) }
    }
    load()
    return () => { alive = false }
  },[id])

  // Resolve placement ids to readable names without blocking the page.
  useEffect(()=>{
    if(!doc) return
    let alive = true
    const { school_id, department_id, semester_id, subject_id } = doc
    const safe = (p) => p.then((r) => r.data).catch(() => null)
    Promise.all([
      school_id ? safe(api.get('/schools/')) : null,
      school_id ? safe(api.get(`/schools/${school_id}/departments`)) : null,
      department_id ? safe(api.get('/semesters/', { params: { department_id } })) : null,
      subject_id ? safe(api.get(`/subjects/${subject_id}`)) : null,
    ]).then(([schools, departments, semesters, subject]) => {
      if(!alive) return
      const find = (list, key) => (Array.isArray(list) ? list.find((x) => String(x.id) === String(key)) : null)
      const sem = find(semesters, semester_id)
      setPlacement({
        school: find(schools, school_id)?.name,
        department: find(departments, department_id)?.name,
        semester: sem ? (sem.name || ((sem.semester_number ?? sem.number) ? `Semester ${sem.semester_number ?? sem.number}` : null)) : null,
        subject: subject?.name,
      })
    })
    return () => { alive = false }
  }, [doc?.school_id, doc?.department_id, doc?.semester_id, doc?.subject_id])

  const polling = usePolling(()=> getProcessingStatus(id).then(r=> r.data), 3000, false)

  useEffect(()=>{
    if(polling.data){
      const status = polling.data.status
      if(status === 'completed' || status === 'failed'){
        polling.stop()
        reload().then(() => setNotice({ type: status === 'failed' ? 'error' : 'success', text: status === 'failed' ? 'Re-processing failed. Check the source PDF and try again.' : 'Re-processing finished. Review the extracted content.' })).catch(()=>{})
      }
    }
  }, [polling.data, id])

  useEffect(()=>{
    if(!notice || notice.type === 'error') return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  const units = Array.isArray(contentData?.Units) ? contentData.Units : []
  const subjects = Array.isArray(contentData?.Subjects) ? contentData.Subjects : null

  const expected = useMemo(()=> subjects ? subjects.length : null, [subjects])
  const extracted = useMemo(()=> subjects ? subjects.filter(s => s['Subject Name'] || s.name).length : 0, [subjects])
  const coverage = expected === null ? 'Unknown' : Math.round((extracted / Math.max(expected, 1)) * 100)

  const unitCount = units.length
  const topicCount = units.reduce((n, u) => n + (Array.isArray(u.Topics) ? u.Topics.length : 0), 0)
  const extractedTotal = unitCount + extracted
  const isLive = LIVE.includes((doc?.status || '').toLowerCase())
  const dirty = !!doc && snapshot(doc, extractJson) !== baseline
  const healthPct = expected !== null ? coverage : (unitCount > 0 ? 100 : 0)

  useEffect(()=>{
    if(!dirty) return
    const handler = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  function updateMetadata(field, value){
    setDoc(prev => ({ ...prev, [field]: value }))
  }

  function mutateContent(fn){
    setContentData(prev => {
      const next = JSON.parse(JSON.stringify(prev || {}))
      fn(next)
      setExtractJson(JSON.stringify(next, null, 2))
      return next
    })
  }

  function handleSubjectChange(index, field, value){
    mutateContent(next => { if(Array.isArray(next.Subjects) && next.Subjects[index]) next.Subjects[index][field] = value })
  }

  function addUnit(){
    setTab('content')
    mutateContent(next => {
      if(!Array.isArray(next.Units)) next.Units = []
      const n = next.Units.length + 1
      next.Units.push({ 'Unit Name': `Unit ${n}`, Number: n, Topics: [] })
    })
  }

  function removeUnit(index){
    mutateContent(next => { if(Array.isArray(next.Units)) next.Units.splice(index, 1) })
  }

  function updateUnitField(index, field, value){
    mutateContent(next => { if(Array.isArray(next.Units) && next.Units[index]) next.Units[index][field] = value })
  }

  function addTopic(unitIndex){
    mutateContent(next => {
      const u = next.Units?.[unitIndex]
      if(!u) return
      if(!Array.isArray(u.Topics)) u.Topics = []
      u.Topics.push('')
    })
  }

  function updateTopic(unitIndex, topicIndex, value){
    mutateContent(next => {
      const t = next.Units?.[unitIndex]?.Topics
      if(Array.isArray(t) && t[topicIndex] !== undefined){
        const cur = t[topicIndex]
        if(cur && typeof cur === 'object') cur[('name' in cur || !('title' in cur)) ? 'name' : 'title'] = value
        else t[topicIndex] = value
      }
    })
  }

  function removeTopic(unitIndex, topicIndex){
    mutateContent(next => {
      const t = next.Units?.[unitIndex]?.Topics
      if(Array.isArray(t)) t.splice(topicIndex, 1)
    })
  }

  const keywords = String(doc?.keywords || '').split(',').map(k => k.trim()).filter(Boolean)
  function setKeywords(list){ updateMetadata('keywords', list.join(', ')) }
  function addKeyword(){
    const k = keywordDraft.trim().replace(/,$/, '')
    if(k && !keywords.includes(k)) setKeywords([...keywords, k])
    setKeywordDraft('')
  }

  function renderPreviewValue(value){
    if(value === null || value === undefined) return <span className="dr-muted">—</span>
    if(Array.isArray(value)) return <ul className="dr-plist">{value.map((item, i) => <li key={i}>{renderPreviewValue(item)}</li>)}</ul>
    if(typeof value === 'object'){
      return <div>{Object.entries(value).map(([k, v]) => <div key={k}><strong>{k}</strong>: {renderPreviewValue(v)}</div>)}</div>
    }
    return <span>{String(value)}</span>
  }

  async function handleReprocess(){
    try{
      await reprocessDocument(id)
      setNotice({ type: 'info', text: 'Re-processing started. This page updates when it finishes.' })
      polling.start()
    }catch(e){
      console.error(e)
      setNotice({ type: 'error', text: 'Could not start re-processing.' })
    }
  }

  async function handlePublish(force=false){
    setPublishLoading(true)
    try{
      await publishDocument(id, force ? { force_publish_incomplete: true } : {})
      await reload()
      setPublishOpen(false)
      setNotice({ type: 'success', text: 'Published. Students can now see this document in the app.' })
    }catch(e){
      console.error(e)
      setNotice({ type: 'error', text: e?.response?.data?.detail ? `Publish failed: ${e.response.data.detail}` : 'Publish failed.' })
    }finally{ setPublishLoading(false) }
  }

  async function handleUnpublish(){
    try{
      await unpublishDocument(id)
      await reload()
      setNotice({ type: 'success', text: 'Unpublished. The document is hidden from the app.' })
    }catch(e){
      console.error(e)
      setNotice({ type: 'error', text: 'Unpublish failed.' })
    }
  }

  async function handleSaveExtraction(){
    let parsed
    try{ parsed = JSON.parse(extractJson) }catch{
      setTab('content'); setPreviewMode('json')
      setNotice({ type: 'error', text: 'The JSON is not valid. Fix it before saving.' })
      return
    }
    setSaving(true)
    try{
      await updateDocument(id, {
        title: doc.title,
        description: doc.description,
        academic_year: doc.academic_year,
        keywords: doc.keywords,
        status: doc.status,
        semester_id: doc.semester_id,
        subject_id: doc.subject_id,
        youtube_url: doc.youtube_url || '',
        video_title: doc.video_title || '',
        structured_json: parsed
      })
      await reload()
      setNotice({ type: 'success', text: 'Changes saved.' })
    }catch(err){
      console.error(err)
      setNotice({ type: 'error', text: 'Save failed. Please try again.' })
    }finally{ setSaving(false) }
  }

  async function discardChanges(){
    try{ await reload(); setNotice(null) }catch{ /* keep current state */ }
  }

  function copyId(){
    navigator.clipboard?.writeText(String(doc.id)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }).catch(()=>{})
  }

  function goBack(){
    if(dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return
    navigate('/documents')
  }

  if(loading) return <div className="page"><div className="card dr-loading">Loading document…</div></div>
  if(error) return <div className="page"><div className="card"><h2>Unable to open this document</h2><p>{error === 'Document not found' ? 'This document may have been removed or the upload did not save a document.' : error}</p><div className="modal-actions"><button className="btn" type="button" onClick={() => navigate('/documents')}>Back to documents</button><button className="btn primary" type="button" onClick={() => navigate('/documents/upload')}>Upload syllabus</button></div></div></div>
  if(!doc) return <div className="page"><div className="card"><h2>No document available</h2><p>Upload a syllabus and select its subject to create a document.</p><div className="modal-actions"><button className="btn primary" type="button" onClick={() => navigate('/documents/upload')}>Upload syllabus</button></div></div></div>

  const chip = statusChip(doc.status)
  const typeLabel = doc.document_type ? String(doc.document_type).replace(/_/g, ' ') : 'Document'
  const contextParts = [placement.department, placement.semester, placement.subject].filter(Boolean)
  const processing = polling.running || (doc.status || '').toLowerCase() === 'processing'
  const nothingExtracted = !processing && extractedTotal === 0
  const ytId = youtubeId(doc.youtube_url)

  const steps = [
    { label: 'Uploaded', sub: doc.created_at ? timeAgo(doc.created_at) : 'Source PDF saved', state: 'done' },
    processing
      ? { label: 'Extracting', sub: polling.data ? `${polling.data.progress ?? 0}% done` : 'In progress', state: 'active' }
      : { label: 'Extracted', sub: nothingExtracted ? '0 units found' : `${unitCount ? `${unitCount} units · ${topicCount} topics` : `${extracted} subjects`}`, state: nothingExtracted || (doc.status || '').toLowerCase() === 'failed' ? 'warn' : 'done' },
    { label: 'Reviewed', sub: isLive ? 'Approved' : (dirty ? 'Unsaved edits' : 'Check content and details'), state: isLive ? 'done' : 'active' },
    { label: 'Published', sub: isLive ? 'Visible in app' : 'Hidden from app', state: isLive ? 'done' : 'todo' },
  ]

  return (
    <div className={`page dr-page${dirty ? ' has-bar' : ''}`}>
      <nav className="dr-crumbs">
        <Link to="/documents">Documents</Link><Icon name="chevronRight" size={14} />
        <span className="dr-cap">{typeLabel}</span><Icon name="chevronRight" size={14} />
        <strong>{doc.title || 'Untitled'}</strong>
      </nav>

      <header className="dr-head">
        <div>
          <div className="dr-title"><h1>{doc.title || 'Untitled document'}</h1><span className={`chip dot ${chip.cls}`}>{chip.label}</span></div>
          <p className="dr-context">
            {contextParts.length ? contextParts.join(' › ') : 'Placement not set'}
            {doc.created_at && <> · uploaded {timeAgo(doc.created_at)}</>}
          </p>
        </div>
        <div className="dr-actions">
          <button className="btn btn-outline" type="button" onClick={goBack}><Icon name="arrowLeft" size={15} /> Back</button>
          <button className="btn btn-outline" type="button" onClick={handleReprocess} disabled={polling.running}><Icon name="activity" size={15} /> {polling.running ? 'Re-processing…' : 'Re-process'}</button>
          {doc.cloudinary_url && <a className="btn btn-outline" href={doc.cloudinary_url} target="_blank" rel="noreferrer"><Icon name="eye" size={15} /> Preview</a>}
          {isLive
            ? <button className="btn btn-outline" type="button" onClick={handleUnpublish}><Icon name="eyeOff" size={15} /> Unpublish</button>
            : <button className="btn primary" type="button" onClick={() => setPublishOpen(true)}><Icon name="send" size={15} /> Publish to app</button>}
        </div>
      </header>

      {notice && (
        <div className={`dr-notice ${notice.type}`} role="status">
          <Icon name={notice.type === 'error' ? 'alert' : notice.type === 'success' ? 'check' : 'info'} size={16} />
          <span>{notice.text}</span>
          <button type="button" className="dr-x" onClick={() => setNotice(null)} aria-label="Dismiss"><Icon name="x" size={14} /></button>
        </div>
      )}

      <section className="card dr-pipeline">
        {steps.map((s, i) => (
          <div key={s.label} className={`dr-step ${s.state}`}>
            <span className="dr-dot">{s.state === 'done' ? <Icon name="check" size={14} /> : s.state === 'warn' ? '!' : i + 1}</span>
            <div><strong>{s.label}</strong><small>{s.sub}</small></div>
            {i < steps.length - 1 && <span className="dr-line" />}
          </div>
        ))}
      </section>

      {nothingExtracted && (
        <div className="dr-banner">
          <Icon name="alert" size={18} />
          <div>
            <strong>Nothing was extracted from this PDF</strong>
            <p>The AI couldn't find units or topics. Re-process it, or add the units yourself before you publish.</p>
          </div>
          <div className="dr-banner-actions">
            <button className="btn btn-outline sm" type="button" onClick={handleReprocess} disabled={polling.running}>Re-process</button>
            <button className="btn primary sm" type="button" onClick={addUnit}><Icon name="plus" size={14} /> Add units manually</button>
          </div>
        </div>
      )}

      <div className="dr-layout">
        <div className="dr-main">
          <div className="dr-tabs" role="tablist">
            {[
              ['details', 'Details'],
              ['content', `Extracted content (${extractedTotal})`],
              ['video', 'Video solution'],
              ['activity', 'Activity'],
            ].map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
            ))}
          </div>

          {tab === 'details' && (
            <>
              <section className="card dr-card">
                <div className="dr-card-head"><h3>Basics</h3><p>What students see in the app.</p></div>
                <label className="dr-field"><span>Title</span><input value={doc.title || ''} onChange={e=>updateMetadata('title', e.target.value)} /></label>
                <label className="dr-field"><span>Description</span><textarea rows={3} value={doc.description || ''} onChange={e=>updateMetadata('description', e.target.value)} placeholder="A short summary of what this document covers" /><small>Shown under the title in the student app.</small></label>
                <div className="dr-row">
                  <label className="dr-field"><span>Academic year</span><input value={doc.academic_year || ''} onChange={e=>updateMetadata('academic_year', e.target.value)} placeholder="2025–26" /><small>Format: YYYY–YY</small></label>
                  <label className="dr-field"><span>Status</span><select value={doc.status || 'draft'} onChange={e=>updateMetadata('status', e.target.value)}>
                    {statusOptions.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
                  </select><small>Type: <span className="dr-cap">{typeLabel}</span></small></label>
                </div>
                <div className="dr-field">
                  <span>Keywords</span>
                  <div className="dr-chips" onClick={e => e.currentTarget.querySelector('input')?.focus()}>
                    {keywords.map(k => (
                      <span key={k} className="dr-kw">{k}<button type="button" aria-label={`Remove ${k}`} onClick={() => setKeywords(keywords.filter(x => x !== k))}><Icon name="x" size={12} /></button></span>
                    ))}
                    <input value={keywordDraft} onChange={e => setKeywordDraft(e.target.value)} onBlur={addKeyword}
                      onKeyDown={e => { if(e.key === 'Enter' || e.key === ','){ e.preventDefault(); addKeyword() } else if(e.key === 'Backspace' && !keywordDraft && keywords.length){ setKeywords(keywords.slice(0, -1)) } }}
                      placeholder={keywords.length ? 'Add keyword' : 'Type a keyword and press Enter'} />
                  </div>
                  <small>Helps students find this document in search.</small>
                </div>
              </section>
              <VideoCard doc={doc} ytId={ytId} updateMetadata={updateMetadata} />
            </>
          )}

          {tab === 'video' && <VideoCard doc={doc} ytId={ytId} updateMetadata={updateMetadata} />}

          {tab === 'content' && (
            <>
              <section className="card dr-card">
                <div className="dr-card-head dr-split">
                  <div><h3>Units & topics</h3><p>{unitCount} units · {topicCount} topics. This is what the app's syllabus screen shows.</p></div>
                  <div className="dr-seg">
                    <button type="button" className={previewMode === 'edit' ? 'active' : ''} onClick={() => setPreviewMode('edit')}>Edit</button>
                    <button type="button" className={previewMode === 'json' ? 'active' : ''} onClick={() => setPreviewMode('json')}>JSON</button>
                  </div>
                </div>

                {previewMode === 'json' ? (
                  <>
                    <textarea className="dr-json" value={extractJson} onChange={e=>setExtractJson(e.target.value)} rows={20} spellCheck={false} />
                    <small className="dr-muted">Edit the raw payload saved for this document. Save applies it.</small>
                  </>
                ) : (
                  <>
                    {units.length > 0 ? (
                      <div className="dr-units">
                        {units.map((unit, index) => (
                          <div className="dr-unit" key={index}>
                            <div className="dr-unit-head">
                              <span className="dr-unit-no">{unit.Number ?? unit.number ?? index + 1}</span>
                              <input className="dr-unit-name" value={unit['Unit Name'] || unit.unitName || unit.Title || unit.title || ''} onChange={e=>updateUnitField(index, 'Unit Name', e.target.value)} placeholder="Unit name" />
                              <input className="dr-unit-num" value={unit.Number ?? unit.number ?? ''} onChange={e=>updateUnitField(index, 'Number', e.target.value)} placeholder={String(index + 1)} aria-label="Unit number" />
                              <button className="icon-btn danger" type="button" onClick={() => removeUnit(index)} aria-label="Remove unit"><Icon name="trash" size={14} /></button>
                            </div>
                            <div className="dr-topics">
                              {(Array.isArray(unit.Topics) ? unit.Topics : []).map((topic, ti) => (
                                <div className="dr-topic" key={ti}>
                                  <span>{ti + 1}.</span>
                                  <input value={typeof topic === 'string' ? topic : (topic?.name || topic?.title || '')} onChange={e=>updateTopic(index, ti, e.target.value)} placeholder="Topic" />
                                  <button type="button" className="dr-x" onClick={() => removeTopic(index, ti)} aria-label="Remove topic"><Icon name="x" size={14} /></button>
                                </div>
                              ))}
                              <button className="dr-add" type="button" onClick={() => addTopic(index)}><Icon name="plus" size={14} /> Add topic</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="dr-empty"><Icon name="layers" size={22} /><strong>No units yet</strong><p>Add a unit and its topics. The app shows them as soon as you save.</p></div>
                    )}
                    <button className="btn btn-outline dr-addunit" type="button" onClick={addUnit}><Icon name="plus" size={15} /> Add unit</button>
                  </>
                )}
              </section>

              {subjects && previewMode === 'edit' && (
                <section className="card dr-card">
                  <div className="dr-card-head"><h3>Extracted subjects</h3><p>{extracted} of {subjects.length} have a name.</p></div>
                  <div className="dr-table-wrap">
                    <table className="table dr-table">
                      <thead><tr><th>#</th><th>Name</th><th>Code</th><th>Semester</th><th>Credits</th></tr></thead>
                      <tbody>
                        {subjects.map((subject, index) => (
                          <tr key={index}>
                            <td>{index + 1}</td>
                            <td><input value={subject['Subject Name'] || subject.name || ''} onChange={e=>handleSubjectChange(index, 'Subject Name', e.target.value)} /></td>
                            <td><input value={subject['Subject Code'] || subject.code || ''} onChange={e=>handleSubjectChange(index, 'Subject Code', e.target.value)} /></td>
                            <td><input value={subject.Semester || ''} onChange={e=>handleSubjectChange(index, 'Semester', e.target.value)} /></td>
                            <td><input value={subject.Credits ?? subject.credits ?? ''} onChange={e=>handleSubjectChange(index, 'Credits', e.target.value)} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {previewMode === 'edit' && contentData && Object.keys(contentData).some(k => k !== 'Units' && k !== 'Subjects') && (
                <section className="card dr-card">
                  <div className="dr-card-head"><h3>Other extracted fields</h3><p>Read-only. Switch to JSON to edit.</p></div>
                  <div className="dr-other">
                    {Object.entries(contentData).filter(([k]) => k !== 'Units' && k !== 'Subjects').map(([k, v]) => (
                      <div key={k}><strong>{k}</strong>{renderPreviewValue(v)}</div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {tab === 'activity' && (
            <section className="card dr-card">
              <div className="dr-card-head"><h3>Activity</h3><p>Key events for this document.</p></div>
              <ul className="dr-timeline">
                {isLive && <li><span className="dr-tdot green" /><div><strong>Published to the app</strong><small>{doc.published_at ? timeAgo(doc.published_at) : 'Visible to students'}</small></div></li>}
                {doc.updated_at && <li><span className="dr-tdot blue" /><div><strong>Last updated</strong><small>{timeAgo(doc.updated_at)}</small></div></li>}
                {doc.processed_at && <li><span className="dr-tdot violet" /><div><strong>Processed by AI</strong><small>{timeAgo(doc.processed_at)}</small></div></li>}
                <li><span className="dr-tdot" /><div><strong>Uploaded</strong><small>{doc.created_at ? timeAgo(doc.created_at) : 'Unknown time'}</small></div></li>
              </ul>
            </section>
          )}
        </div>

        <aside className="dr-side">
          <section className="card dr-card">
            <div className="dr-card-head"><h3>Source PDF</h3></div>
            <div className="dr-pdf">
              <div className="dr-pdf-thumb"><Icon name="file" size={26} /><span>PDF</span></div>
              <div className="dr-pdf-meta">
                <strong title={doc.file_name || doc.title}>{doc.file_name || `${doc.title || 'document'}.pdf`}</strong>
                <small>{doc.file_size ? `${(doc.file_size / 1048576).toFixed(1)} MB · ` : ''}{doc.created_at ? `uploaded ${timeAgo(doc.created_at)}` : 'Uploaded'}</small>
              </div>
            </div>
            <div className="dr-pdf-actions">
              {doc.cloudinary_url
                ? <a className="btn btn-outline sm" href={doc.cloudinary_url} target="_blank" rel="noreferrer"><Icon name="eye" size={14} /> Open PDF</a>
                : <span className="dr-muted">No file attached</span>}
              <Link className="btn btn-outline sm" to="/documents/upload"><Icon name="upload" size={14} /> Replace file</Link>
            </div>
          </section>

          <section className="card dr-card">
            <div className="dr-card-head"><h3>Placement</h3></div>
            <dl className="dr-dl">
              <div><dt>School</dt><dd>{placement.school || (doc.school_id ? '…' : '—')}</dd></div>
              <div><dt>Department</dt><dd>{placement.department || (doc.department_id ? '…' : '—')}</dd></div>
              <div><dt>Semester</dt><dd>{placement.semester || (doc.semester_id ? '…' : '—')}</dd></div>
              <div><dt>Subject</dt><dd>{placement.subject || (doc.subject_id ? '…' : '—')}</dd></div>
              <div><dt>Document ID</dt><dd className="dr-id"><code>{String(doc.id).slice(0, 8)}…</code><button type="button" className="dr-x" onClick={copyId} title="Copy ID">{copied ? <Icon name="check" size={14} /> : <Icon name="copy" size={14} />}</button></dd></div>
            </dl>
          </section>

          <section className="card dr-card">
            <div className="dr-card-head"><h3>Extraction health</h3></div>
            <div className="dr-stats">
              <div><small>Expected</small><strong>{expected ?? '—'}</strong></div>
              <div><small>Extracted</small><strong>{unitCount || extracted}</strong></div>
              <div><small>Coverage</small><strong>{coverage === 'Unknown' ? (unitCount ? '—' : '0%') : `${coverage}%`}</strong></div>
            </div>
            <div className={`dr-bar ${healthPct >= 90 ? 'good' : healthPct > 0 ? 'mid' : 'low'}`}><span style={{ width: `${Math.min(100, healthPct)}%` }} /></div>
            <small className="dr-muted">{unitCount ? `${unitCount} units and ${topicCount} topics ready for review.` : 'No units yet. Re-process or add them manually.'}</small>
          </section>

          <section className="card dr-card">
            <div className="dr-card-head"><h3>Visibility</h3></div>
            <div className="dr-vis">
              <div><strong>Visible in student app</strong><small>{isLive ? 'Students can open this document.' : 'Hidden until you publish.'}</small></div>
              <button type="button" role="switch" aria-checked={isLive} className={`dr-switch${isLive ? ' on' : ''}`} disabled={publishLoading}
                onClick={() => (isLive ? handleUnpublish() : setPublishOpen(true))}><span /></button>
            </div>
          </section>
        </aside>
      </div>

      {dirty && (
        <div className="dr-savebar">
          <span><Icon name="info" size={16} /> You have unsaved changes to this document.</span>
          <div>
            <button className="btn dr-ghost" type="button" onClick={discardChanges} disabled={saving}>Discard</button>
            <button className="btn primary" type="button" onClick={handleSaveExtraction} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={publishOpen}
        title="Publish to the student app"
        danger={expected === null || extracted < expected}
        message={
          expected === null
            ? (unitCount ? `${unitCount} units and ${topicCount} topics will be visible to students.` : 'No units were extracted yet. Publishing will show an empty syllabus to students.') + (dirty ? ' Unsaved edits are not included; save first.' : '')
            : (extracted < expected ? `Only ${extracted} of ${expected} subjects were extracted (${coverage}%). Publishing may expose incomplete content.` : 'All extracted content is present. Ready to publish.')
        }
        confirmLabel={publishLoading ? 'Publishing…' : (expected === null || extracted < expected ? 'Publish anyway' : 'Publish')}
        onCancel={()=>setPublishOpen(false)}
        onConfirm={() => handlePublish(expected === null || extracted < expected)}
      />
    </div>
  )
}

function VideoCard({ doc, ytId, updateMetadata }){
  return (
    <section className="card dr-card">
      <div className="dr-card-head"><h3>Video solution</h3><p>Optional. Shown with this document in the app.</p></div>
      <div className="dr-row">
        <label className="dr-field"><span>YouTube URL</span><input value={doc.youtube_url || ''} onChange={e=>updateMetadata('youtube_url', e.target.value)} placeholder="https://www.youtube.com/watch?v=…" /></label>
        <label className="dr-field"><span>Video title</span><input value={doc.video_title || ''} onChange={e=>updateMetadata('video_title', e.target.value)} placeholder="e.g. PYQ solutions, Unit 1" /></label>
      </div>
      <div className="dr-video">
        {ytId
          ? <img src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`} alt={doc.video_title || 'Video thumbnail'} />
          : <div className="dr-video-empty"><Icon name="video" size={22} /><span>{doc.youtube_url ? 'That link doesn’t look like a YouTube video.' : 'Paste a YouTube link to preview it here.'}</span></div>}
      </div>
    </section>
  )
}
