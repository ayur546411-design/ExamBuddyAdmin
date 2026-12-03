import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api from '../../api/client'
import Icon from '../../components/Icon'

const tabs = ['Syllabus / Units', 'Overview', 'PYQs', 'Notes', 'Preview']
const STATUS = [['draft', 'Draft (hidden from app)'], ['active', 'Active (visible in app)'], ['published', 'Published'], ['incomplete', 'Incomplete']]
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

function syllabusData(document){
  const data = document?.structured_json
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {}
}
const topicsOf = (unit) => unit?.Topics || unit?.topics || []
const topicLabel = (topic) => typeof topic === 'string' ? topic : topic?.Topic || topic?.name || ''
const withTopics = (unit, topics) => ({ ...unit, Topics: topics, topics: undefined })

export default function SubjectEditorPage(){
  const { id } = useParams()
  const navigate = useNavigate()
  const [subject, setSubject] = useState(null)
  const [documents, setDocuments] = useState([])
  const [form, setForm] = useState({ name: '', code: '', credits: 0, description: '', subject_type: 'theory' })
  const [units, setUnits] = useState([])
  const [status, setStatus] = useState('draft')
  const [dirty, setDirty] = useState(false)
  const [context, setContext] = useState({ department: null, semester: null })
  const [tab, setTab] = useState('Syllabus / Units')
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState({})
  const [reorder, setReorder] = useState(false)
  const [drag, setDrag] = useState(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [aiOpen, setAiOpen] = useState(false)
  const [aiText, setAiText] = useState('')
  const [aiFile, setAiFile] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const [copyDestinations, setCopyDestinations] = useState([])
  const [copyOptions, setCopyOptions] = useState({ copy_topics: true, copy_description: true, copy_credits: true, copy_pdf: false, copy_notes: false, copy_pyqs: false, copy_youtube: false })

  async function load(){
    try {
      const [subjectRes, documentsRes] = await Promise.all([api.get(`/subjects/${id}`), api.get('/documents/', { params: { subject_id: id, page_size: 0 } })])
      const nextSubject = subjectRes.data
      const docs = Array.isArray(documentsRes.data) ? documentsRes.data : []
      const syllabusDoc = docs.find((document) => document.document_type === 'syllabus')
      setSubject(nextSubject)
      setDocuments(docs)
      setForm({ name: nextSubject.name || '', code: nextSubject.code || '', credits: nextSubject.credits || 0, description: nextSubject.description || '', subject_type: nextSubject.subject_type || 'theory' })
      const data = syllabusData(syllabusDoc)
      setUnits(Array.isArray(data.Units) ? data.Units : [])
      setStatus(syllabusDoc?.status || 'draft')
      setDirty(false)
      loadContext(nextSubject)
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to load subject.') }
  }
  async function loadContext(nextSubject){
    try {
      const [departments, semesters] = await Promise.all([
        nextSubject.school_id ? api.get(`/schools/${nextSubject.school_id}/departments`).then((res) => res.data || []) : Promise.resolve([]),
        api.get('/semesters/', { params: { department_id: nextSubject.department_id } }).then((res) => res.data || []),
      ])
      setContext({ department: departments.find((item) => item.id === nextSubject.department_id) || null, semester: semesters.find((item) => item.id === nextSubject.semester_id) || null })
    } catch { /* breadcrumb falls back to generic labels */ }
  }
  useEffect(() => { load() }, [id])
  useEffect(() => {
    if (!dirty) return undefined
    const warn = (event) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const syllabus = useMemo(() => documents.find((document) => document.document_type === 'syllabus'), [documents])
  const related = (type) => documents.filter((document) => document.document_type === type)
  const totalTopics = units.reduce((total, unit) => total + topicsOf(unit).length, 0)
  const q = query.trim().toLowerCase()
  const matches = (unit) => !q || `${unit['Unit Name'] || unit.name || ''}`.toLowerCase().includes(q) || topicsOf(unit).some((topic) => topicLabel(topic).toLowerCase().includes(q))
  const departmentLabel = context.department?.name?.replace(/^Department of\s+/i, '') || 'Department'

  function change(next){ setUnits(next); setDirty(true) }
  function updateUnit(index, patch){ change(units.map((unit, i) => i === index ? { ...unit, ...patch } : unit)) }
  function setTopics(index, topics){ change(units.map((unit, i) => i === index ? withTopics(unit, topics) : unit)) }
  function updateTopic(index, topicIndex, value){
    setTopics(index, topicsOf(units[index]).map((topic, i) => i !== topicIndex ? topic : typeof topic === 'string' ? value : { ...(topic || {}), name: value }))
  }
  function addTopic(index){ setTopics(index, [...topicsOf(units[index]), { name: '', subtopics: [] }]); setCollapsed((current) => ({ ...current, [index]: false })) }
  function deleteTopic(index, topicIndex){ setTopics(index, topicsOf(units[index]).filter((_, i) => i !== topicIndex)) }
  function addUnit(){ change([...units, { 'Unit Name': `Unit ${ROMAN[units.length] || units.length + 1}`, Topics: [] }]) }
  function deleteUnit(index){ if (window.confirm(`Delete Unit ${ROMAN[index] || index + 1} and its ${topicsOf(units[index]).length} topics?`)) change(units.filter((_, i) => i !== index)) }
  function moveUnit(index, direction){
    const target = index + direction
    if (target < 0 || target >= units.length) return
    const next = [...units]; [next[index], next[target]] = [next[target], next[index]]; change(next)
  }
  function dropTopic(index, targetIndex){
    if (!drag || drag.unit !== index || drag.topic === targetIndex) { setDrag(null); return }
    const topics = [...topicsOf(units[index])]
    const [moved] = topics.splice(drag.topic, 1)
    topics.splice(targetIndex, 0, moved)
    setTopics(index, topics); setDrag(null)
  }

  async function saveAll(){
    setSaving(true); setError(''); setMessage('')
    try {
      const subjectRes = await api.put(`/subjects/${id}`, { ...form, credits: Number(form.credits) })
      setSubject(subjectRes.data)
      const cleaned = units.map((unit) => withTopics(unit, topicsOf(unit).filter((topic) => topicLabel(topic).trim())))
      const structured = { ...syllabusData(syllabus), Units: cleaned }
      if (syllabus?.id) await api.put(`/documents/${syllabus.id}`, { structured_json: structured, status })
      else if (cleaned.length) await api.post('/documents/workspace-syllabus', { subject_id: id, structured_json: { ...structured, 'Subject Name': form.name, 'Subject Code': form.code }, status })
      setMessage(status === 'draft' ? 'Saved as draft. Students will not see it until you set the status to Active.' : 'Saved. Changes are now visible in the student app.')
      await load()
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to save changes.') } finally { setSaving(false) }
  }

  async function runAi(){
    if (!aiText.trim() && !aiFile) { setError('Upload a syllabus file or paste its text first.'); return }
    setAiLoading(true); setError('')
    try {
      const formData = new FormData()
      if (aiFile) formData.append('file', aiFile)
      if (aiText.trim()) formData.append('text', aiText)
      const response = await api.post('/subjects/ai/extract-syllabus', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      const extracted = response.data?.structured_json?.Units || []
      if (!extracted.length) throw new Error('No units were found in that content. Try a clearer file or paste the text.')
      if (units.length && !window.confirm(`Replace the current ${units.length} units with ${extracted.length} extracted units?`)) return
      change(extracted.map((unit, index) => withTopics({ 'Unit Name': unit['Unit Name'] || unit.name || `Unit ${index + 1}` }, topicsOf(unit))))
      setAiOpen(false); setAiText(''); setAiFile(null)
      setMessage(`Imported ${extracted.length} units. Review them, then press Save Changes.`)
    } catch (err) { setError(err?.response?.data?.detail || err?.message || 'AI extraction failed.') } finally { setAiLoading(false) }
  }

  async function deleteSubject(){
    if (!window.confirm(`Delete ${subject.name}? Its syllabus and linked documents may also be deleted.`)) return
    setSaving(true); setError('')
    try {
      const preview = await api.delete(`/subjects/${id}`, { params: { confirm: false } })
      if (preview.data?.status === 'warning' && !window.confirm(`${preview.data.message} Continue deleting it?`)) return
      await api.delete(`/subjects/${id}`, { params: { confirm: true } })
      navigate(`/subjects/departments/${subject.department_id}`)
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to delete subject.') } finally { setSaving(false) }
  }

  async function openCopy(){
    try {
      const schools = (await api.get('/schools/')).data || []
      const rows = []
      for (const school of schools) {
        const departments = (await api.get(`/schools/${school.id}/departments`)).data || []
        for (const department of departments) {
          const semesters = (await api.get('/semesters/', { params: { department_id: department.id } })).data || []
          if (department.id !== subject?.department_id) rows.push({ department, semesters, semesterId: semesters[0]?.id || '', selected: false })
        }
      }
      setCopyDestinations(rows)
      setCopyOpen(true)
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to load copy destinations.') }
  }

  async function copySubject(event){
    event.preventDefault()
    const destinations = copyDestinations.filter((item) => item.selected && item.semesterId).map((item) => ({ department_id: item.department.id, semester_id: item.semesterId }))
    if (!destinations.length) { setError('Select at least one destination department and semester.'); return }
    setSaving(true); setError('')
    try {
      const response = await api.post('/subjects/bulk-copy', { source_subject_ids: [subject.id], destinations, ...copyOptions })
      setCopyOpen(false)
      setMessage(`Saved successfully. ${response.data?.length || 0} subject copy is now available to the app.`)
    } catch (err) { setError(err?.response?.data?.detail || 'Copy failed. No changes were made.') } finally { setSaving(false) }
  }

  if (!subject) return <div className="page"><div className="card">{error || 'Loading subject...'}</div></div>
  return <div className="page syllabus-editor-page">
    <div className="se-top">
      <Link className="se-back" to={`/subjects/departments/${subject.department_id}`}><Icon name="arrowLeft" size={15} /> Back to Content Workspace</Link>
      <label className="se-status"><span>Syllabus Status:</span><select className={`se-status-${status}`} value={status} onChange={(event) => { setStatus(event.target.value); setDirty(true) }}>{STATUS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    <div className="se-heading">
      <div><h1>Deep Syllabus &amp; Unit Editor</h1><p>Edit unit content, PYQs, notes, and verify formatting.</p></div>
      <div className="se-heading-actions">{dirty && <span className="chip amber dot">Unsaved changes</span>}<button className="btn btn-outline" type="button" onClick={openCopy}><Icon name="file" size={16} /> Copy Subject</button><button className="btn primary" type="button" onClick={saveAll} disabled={saving}><Icon name="check" size={16} /> {saving ? 'Saving...' : 'Save Changes'}</button></div>
    </div>
    <nav className="se-crumbs" aria-label="Breadcrumb"><Icon name="home" size={15} /><Link to="/subjects">Subjects</Link><Icon name="chevronRight" size={14} /><Link to={`/subjects/departments/${subject.department_id}`}>{departmentLabel}</Link><Icon name="chevronRight" size={14} /><span>Sem {context.semester?.semester_number || '—'}</span><Icon name="chevronRight" size={14} /><strong>{subject.name}</strong></nav>
    <section className="se-subject">
      <span className="se-subject-icon"><Icon name="book" size={20} /></span>
      <div><h2>{form.name || subject.name}</h2><div className="se-meta"><span>Code: {form.code || '—'}</span><span>{form.subject_type}</span><span>{Number(form.credits) || 0} Credits</span><span>{units.length} Units</span><span>{totalTopics} Topics</span></div></div>
    </section>
    {error && <div className="error">{error}</div>}{message && <div className="success">✓ {message}</div>}

    <div className="se-layout">
      <aside className="se-tools">
        <span className="se-label">Content tools</span>
        <label className="cw-search"><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search units or topics..." /></label>
        <button className="btn primary" type="button" onClick={() => { setTab('Syllabus / Units'); addUnit() }}><Icon name="plus" size={16} /> Add Unit</button>
        <button className="btn cw-ai" type="button" onClick={() => setAiOpen(true)}><Icon name="cpu" size={16} /> AI Syllabus Extractor</button>
        <nav className="se-tabs">{tabs.map((item) => <button type="button" key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}{item === 'PYQs' && <small>{related('pyq').length}</small>}{item === 'Notes' && <small>{related('note').length}</small>}</button>)}</nav>
        <button className="btn se-danger" type="button" onClick={deleteSubject} disabled={saving}><Icon name="trash" size={16} /> Delete Subject</button>
      </aside>

      <main className="se-main">
        {tab === 'Syllabus / Units' && <>
          <div className="se-main-head"><h2>Syllabus / Content</h2><span className="se-hint">⠿ Drag topics to reorder within a unit.</span><span className="se-hint">{units.length} units · {totalTopics} topics in this syllabus</span><button className={`btn btn-outline ${reorder ? 'active' : ''}`} type="button" onClick={() => { setReorder((value) => !value); setCollapsed(reorder ? {} : Object.fromEntries(units.map((_, i) => [i, true]))) }}><Icon name="layers" size={15} /> {reorder ? 'Done Reordering' : 'Reorder Units'}</button></div>
          {units.map((unit, index) => {
            if (!matches(unit)) return null
            const isCollapsed = q ? false : collapsed[index] ?? index > 1
            const topics = topicsOf(unit)
            return <article className={`se-unit ${isCollapsed ? '' : 'open'}`} key={index}>
              <header className="se-unit-head">
                <span className="se-unit-num">{index + 1}</span>
                <input className="se-unit-name" value={unit['Unit Name'] || unit.name || ''} placeholder={`Unit ${ROMAN[index] || index + 1}`} onChange={(event) => updateUnit(index, { 'Unit Name': event.target.value })} />
                <span className="se-unit-count">{topics.length} {topics.length === 1 ? 'topic' : 'topics'}</span>
                <button className="cw-icon-btn" type="button" title="Move up" disabled={index === 0} onClick={() => moveUnit(index, -1)}>↑</button>
                <button className="cw-icon-btn" type="button" title="Move down" disabled={index === units.length - 1} onClick={() => moveUnit(index, 1)}>↓</button>
                <button className="se-delete" type="button" onClick={() => deleteUnit(index)}><Icon name="trash" size={14} /> Delete</button>
                <button className="cw-icon-btn" type="button" onClick={() => setCollapsed((current) => ({ ...current, [index]: !isCollapsed }))} aria-label={isCollapsed ? 'Expand unit' : 'Collapse unit'}><Icon name="chevronDown" size={16} className={isCollapsed ? '' : 'flip'} /></button>
              </header>
              {!isCollapsed && <div className="se-unit-body">
                <button className="se-add-topic" type="button" onClick={() => addTopic(index)}><Icon name="plus" size={14} /> Add Topic</button>
                {topics.map((topic, topicIndex) => {
                  const hit = q && topicLabel(topic).toLowerCase().includes(q)
                  return <div className={`se-topic ${hit ? 'hit' : ''} ${drag?.unit === index && drag?.topic === topicIndex ? 'dragging' : ''}`} key={topicIndex} draggable onDragStart={() => setDrag({ unit: index, topic: topicIndex })} onDragOver={(event) => event.preventDefault()} onDrop={() => dropTopic(index, topicIndex)} onDragEnd={() => setDrag(null)}>
                    <span className="se-grip">⠿</span>
                    <input value={topicLabel(topic)} placeholder="Topic name" autoFocus={!topicLabel(topic)} onChange={(event) => updateTopic(index, topicIndex, event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addTopic(index) } }} />
                    <button className="cw-icon-btn" type="button" title="Remove topic" onClick={() => deleteTopic(index, topicIndex)}><Icon name="x" size={14} /></button>
                  </div>
                })}
                {!topics.length && <div className="se-empty">No topics yet. Press Add Topic, type a name, and press Enter to add the next one.</div>}
              </div>}
            </article>
          })}
          {!units.length && <div className="se-unit se-empty-card"><strong>No syllabus yet</strong><p>Add your first unit, or import the syllabus from a PDF with the AI Syllabus Extractor.</p><div><button className="btn primary" type="button" onClick={addUnit}><Icon name="plus" size={15} /> Add first unit</button><button className="btn cw-ai" type="button" onClick={() => setAiOpen(true)}><Icon name="cpu" size={15} /> Import with AI</button></div></div>}
          {q && units.length > 0 && !units.some(matches) && <div className="se-empty">No units or topics match “{query}”.</div>}
        </>}

        {tab === 'Overview' && <div className="se-card"><div className="cw-details"><label>Subject name<input value={form.name} onChange={(event) => { setForm({ ...form, name: event.target.value }); setDirty(true) }} /></label><label>Code<input value={form.code} onChange={(event) => { setForm({ ...form, code: event.target.value }); setDirty(true) }} /></label><label>Credits<input type="number" min="0" value={form.credits} onChange={(event) => { setForm({ ...form, credits: event.target.value }); setDirty(true) }} /></label><label>Type<select value={form.subject_type} onChange={(event) => { setForm({ ...form, subject_type: event.target.value }); setDirty(true) }}><option value="theory">Theory</option><option value="lab">Lab</option></select></label><label className="wide">Description<textarea rows="5" value={form.description} onChange={(event) => { setForm({ ...form, description: event.target.value }); setDirty(true) }} /></label></div><p className="se-hint">Press Save Changes at the top to save these details.</p></div>}

        {['PYQs', 'Notes'].includes(tab) && <div className="se-card"><div className="se-main-head"><h2>{tab}</h2><Link className="btn btn-outline sm" to={tab === 'PYQs' ? '/pyqs' : '/notes'}><Icon name="upload" size={14} /> Upload {tab}</Link></div>{related(tab === 'PYQs' ? 'pyq' : 'note').map((document) => <div className="se-doc" key={document.id}><Icon name="file" size={16} /><div><strong>{document.title}</strong><small>{document.academic_year || '—'} · {document.status || 'active'}</small></div>{document.cloudinary_url && <a className="text-link" href={document.cloudinary_url} target="_blank" rel="noreferrer">Open</a>}</div>)}{!related(tab === 'PYQs' ? 'pyq' : 'note').length && <div className="se-empty">No {tab.toLowerCase()} linked to this subject yet.</div>}</div>}

        {tab === 'Preview' && <Preview subject={{ ...subject, ...form }} syllabus={{ Units: units }} documents={documents} />}
      </main>
    </div>

    {aiOpen && <div className="modal-backdrop" onClick={() => setAiOpen(false)}><div className="modal-card ai-modal-card" onClick={(event) => event.stopPropagation()}><div className="modal-header"><h3>AI Syllabus Extractor</h3><button className="text-button" type="button" onClick={() => setAiOpen(false)}>Close</button></div><div className="modal-form"><label className="file-input-label">Upload PDF or image<input type="file" accept=".pdf,image/*" onChange={(event) => setAiFile(event.target.files?.[0] || null)} /></label><label>Or paste the syllabus text<textarea rows="8" value={aiText} onChange={(event) => setAiText(event.target.value)} placeholder="Paste the full syllabus or unit list here..." /></label><p className="modal-hint">Extracted units appear in the editor for review. Nothing is saved until you press Save Changes.</p><div className="modal-actions"><button className="btn" type="button" onClick={() => setAiOpen(false)}>Cancel</button><button className="btn primary" type="button" onClick={runAi} disabled={aiLoading}>{aiLoading ? 'Extracting...' : 'Extract units'}</button></div></div></div></div>}
    {copyOpen && <div className="modal-backdrop" onClick={() => setCopyOpen(false)}><div className="modal-card" onClick={(event) => event.stopPropagation()}><div className="modal-header"><h3>Copy Subject</h3><button className="text-button" type="button" onClick={() => setCopyOpen(false)}>Close</button></div><form className="modal-form" onSubmit={copySubject}><div className="copy-source-list"><strong>{subject.name}</strong><span>{subject.code} · Semester {subject.semester_id?.slice(0, 8)}...</span></div><fieldset className="copy-destination-list"><legend>Copy to</legend>{copyDestinations.map((item, index) => <label className="copy-destination-row" key={item.department.id}><span><input type="checkbox" checked={item.selected} onChange={(event) => setCopyDestinations((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, selected: event.target.checked } : row))} /> {item.department.name}</span><select value={item.semesterId} disabled={!item.selected} onChange={(event) => setCopyDestinations((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, semesterId: event.target.value } : row))}>{item.semesters.map((semester) => <option key={semester.id} value={semester.id}>Semester {semester.semester_number}</option>)}</select></label>)}</fieldset><div className="copy-options">{Object.entries(copyOptions).map(([key, value]) => <label key={key}><input type="checkbox" checked={value} onChange={(event) => setCopyOptions({ ...copyOptions, [key]: event.target.checked })} /> {key.replace('copy_', '').replace('_', ' ')}</label>)}</div><p className="modal-hint">Copies use the live API. Existing content is never changed.</p><div className="modal-actions"><button className="btn" type="button" onClick={() => setCopyOpen(false)}>Cancel</button><button className="btn primary" disabled={saving}>{saving ? 'Copying...' : 'Copy Subject'}</button></div></form></div></div>}
  </div>
}

function Preview({ subject, syllabus, documents }){
  const units = Array.isArray(syllabus.Units) ? syllabus.Units : []
  return <div className="preview-wrap"><div className="phone-preview"><div className="phone-status">9:41 <span>ExamBuddy</span></div><div className="phone-header">← <strong>Subject Details</strong></div><h2>{subject.name}</h2><p>{subject.code} · Credits: {subject.credits || 0}</p><span className="phone-chip">Semester</span><div className="phone-tabs">Syllabus　 PYQs　 Notes　 Videos</div>{units.map((unit, index) => <section className="phone-unit" key={index}><strong>Unit {index + 1}: {unit['Unit Name'] || unit.name || ''}</strong>{(unit.Topics || unit.topics || []).map((topic, topicIndex) => <div key={topicIndex}>• {typeof topic === 'string' ? topic : topic?.Topic || topic?.name || ''}</div>)}</section>)}<footer>{documents.filter((document) => ['pyq', 'note'].includes(document.document_type)).length} content resources</footer></div></div>
}
