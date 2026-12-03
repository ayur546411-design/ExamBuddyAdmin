import React, { useMemo, useState } from 'react'
import Icon from '../../components/Icon'
import DropZone from '../../components/DropZone'
import MaterialRow, { QueueList } from '../../components/MaterialRow'
import { useDirectory, Breadcrumbs, DirectoryLevel } from '../../components/Directory'
import useMaterials from '../../hooks/useMaterials'
import { isPublished } from '../../api/materials'

const ALL_PYQ = { id: 'all_pyq', name: 'ALL PYQ (Combined Semester Bundle)', code: 'BUNDLE' }

const SECTIONS = [
  { key: 'ct1', title: 'CT1 / Class Test 1', drop: 'Drag & drop CT1 paper here, or browse' },
  { key: 'ct2', title: 'CT2 / Class Test 2', drop: 'Drag & drop CT2 paper here, or browse' },
  { key: 'end_semester', title: 'End Semester Paper', drop: 'Drag & drop End Sem paper here, or browse' },
  { key: 'other', title: 'Other Papers / Resources', drop: 'Drag & drop resources here, or browse', empty: 'No PDF uploaded for this section yet.', emptyHint: 'Add practice sheets or reference material.' },
]

function examTypeOf(doc){
  const t = (doc.exam_type || doc.metadata_json?.exam_type || '').toLowerCase()
  if(['ct1', 'ct2', 'end_semester'].includes(t)) return t
  if(t === 'end_sem' || t === 'endsem') return 'end_semester'
  return 'other'
}

const emptyForm = { title: '', academic_year: '', exam_type: 'end_semester', youtube_url: '', video_title: '', pdf_url: '', description: '', keyword: 'subject_pyq', status: 'published' }

function AddPaperModal({ mode, isBundle, onClose, onSave }){
  const [form, setForm] = useState({ ...emptyForm, keyword: isBundle ? 'all_pyq' : 'subject_pyq' })
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const videoOnly = mode === 'video'

  async function submit(e){
    e.preventDefault()
    if(videoOnly && !form.youtube_url){ setError('Add the YouTube link for the solution.'); return }
    if(!videoOnly && !file && !form.pdf_url && !form.youtube_url){ setError('Attach a PDF/image, a direct PDF link, or a YouTube solution.'); return }
    setSaving(true); setError('')
    try{
      await onSave({
        file,
        title: form.title || form.video_title || undefined,
        status: form.status,
        keywords: form.keyword,
        extra: { academic_year: form.academic_year, exam_type: form.exam_type, youtube_url: form.youtube_url, video_title: form.video_title, pdf_url: form.pdf_url, description: form.description },
      })
      onClose()
    }catch(err){
      setError(err?.response?.data?.detail || err.message || 'Could not save.')
    }finally{ setSaving(false) }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={videoOnly ? 'Add video solution' : 'Add PYQ paper'}>
        <div className="modal-header"><h3>{videoOnly ? 'Add Video Solution' : 'Add PYQ Paper'}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button></div>
        <form className="modal-form" onSubmit={submit}>
          {error && <div className="error">{error}</div>}
          <div className="two-col">
            <label className="field">{videoOnly ? 'Video label / title' : 'Document title (optional)'}<input value={videoOnly ? form.video_title : form.title} onChange={set(videoOnly ? 'video_title' : 'title')} placeholder={videoOnly ? 'e.g. Full solution lecture' : 'e.g. Maths CT1 2024'} /></label>
            <label className="field">Academic year<input value={form.academic_year} onChange={set('academic_year')} placeholder="e.g. 2024-2025" /></label>
          </div>
          <div className="two-col">
            <label className="field">Exam type<select value={form.exam_type} onChange={set('exam_type')}><option value="ct1">CT1</option><option value="ct2">CT2</option><option value="end_semester">End Semester</option><option value="other">Other / Resource</option></select></label>
            <label className="field">YouTube solution URL{videoOnly ? '' : ' (optional)'}<input value={form.youtube_url} onChange={set('youtube_url')} placeholder="https://youtube.com/..." /></label>
          </div>
          {!videoOnly && <>
            <div className="two-col">
              <label className="field">Video label (optional)<input value={form.video_title} onChange={set('video_title')} placeholder="e.g. Full solution lecture" /></label>
              <label className="field">Direct PDF URL (optional)<input value={form.pdf_url} onChange={set('pdf_url')} placeholder="https://..." /></label>
            </div>
            <label className="field">Description (optional)<textarea rows="3" value={form.description} onChange={set('description')} /></label>
            <label className="field">PDF / image file<input type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ height: 'auto', padding: 8 }} /></label>
            <div className="field">Keyword tag
              <div className="filter-chips">
                {[['subject_pyq', 'Single subject paper', 'blue'], ['all_pyq', 'Semester bundle (ALL PYQ)', 'amber'], ['ct_bundle', 'Class test bundle', 'violet']].map(([id, label, tone]) => (
                  <button type="button" key={id} className={`chip ${tone}${form.keyword === id ? ' on' : ''}`} onClick={() => setForm((f) => ({ ...f, keyword: id }))}>{label}</button>
                ))}
              </div>
            </div>
          </>}
          <div className="field">Status
            <div className="filter-chips">
              <button type="button" className={`chip green${form.status === 'published' ? ' on' : ''}`} onClick={() => setForm((f) => ({ ...f, status: 'published' }))}>Published</button>
              <button type="button" className={`chip amber${form.status === 'draft' ? ' on' : ''}`} onClick={() => setForm((f) => ({ ...f, status: 'draft' }))}>Draft</button>
            </div>
          </div>
          <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>Cancel</button><button className="btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></div>
        </form>
      </div>
    </div>
  )
}

export default function PyqManagerPage(){
  const dir = useDirectory('eb_dir_pyq', 4)
  const subject = dir.path.subject
  const isBundle = subject?.id === 'all_pyq'
  const params = useMemo(() => {
    if(!subject) return {}
    return isBundle ? { keywords: 'all_pyq', semester_id: dir.path.semester?.id } : { subject_id: subject.id }
  }, [subject, isBundle, dir.path.semester])
  const m = useMaterials({ documentType: 'pyq', path: dir.path, params, enabled: dir.complete })
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(null)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? m.items.filter((d) => (d.title || '').toLowerCase().includes(q)) : m.items
  }, [m.items, query])
  const bySection = useMemo(() => {
    const out = { ct1: [], ct2: [], end_semester: [], other: [] }
    visible.forEach((d) => { if(d.cloudinary_url || d.pdf_url || !d.youtube_url) out[examTypeOf(d)].push(d) })
    return out
  }, [visible])
  const videos = visible.filter((d) => d.youtube_url)
  const published = m.items.filter(isPublished).length
  const allIds = visible.map((d) => d.id)
  const allSelected = allIds.length > 0 && allIds.every((id) => m.selected.has(id))

  function uploadTo(section, files){
    return m.uploadFiles(section, files, { extra: { exam_type: section }, keywords: isBundle ? 'all_pyq' : 'subject_pyq' })
  }

  function renderSection(s){
    const docs = bySection[s.key]
    return (
      <section className="paper-section" key={s.key}>
        <div className="paper-section-head"><span className="tone tone-0"><Icon name="file" size={15} /></span>{s.title}<span className="count">{docs.length}</span></div>
        <DropZone label={s.drop} onFiles={(files) => uploadTo(s.key, files)} busy={(m.queue[s.key] || []).some((r) => r.state === 'uploading' || r.state === 'waiting')} />
        <QueueList rows={m.queue[s.key]} />
        {docs.map((d) => <MaterialRow key={d.id} doc={d} m={m} />)}
        {!docs.length && <div className="section-empty">{s.empty || 'No papers uploaded yet.'}{s.emptyHint && <><br /><small>{s.emptyHint}</small></>}</div>}
      </section>
    )
  }

  return (
    <div className="page">
      <div className="page-heading"><div><h1>PYQ Manager</h1><p>Create, manage, and audit Previous Year Question Papers directly connected to student apps.</p></div></div>
      <Breadcrumbs root="PYQs" dir={dir} finalLabel="Manage Papers" />

      {!dir.complete ? (
        <DirectoryLevel dir={dir} extraCards={
          <button type="button" className="dir-card" onClick={() => dir.choose('subject', ALL_PYQ)}>
            <span className="tone tone-6"><Icon name="layers" size={20} /></span>
            <span><strong>ALL PYQ bundle</strong><small>Combined semester papers shown in the app's ALL PYQ section</small></span>
            <Icon name="chevronRight" className="chev" />
          </button>
        } />
      ) : (
        <>
          <div className="dir-head">
            <div className="dir-head-title">
              <button type="button" className="back-btn" onClick={dir.back} aria-label="Back to subjects"><Icon name="arrowLeft" size={16} /></button>
              <div><h2>{subject.name}</h2><p>Previous Year Questions &amp; Upload Manager</p></div>
            </div>
            <div className="page-actions">
              <button className="btn primary" onClick={() => setModal('paper')}><Icon name="plus" size={16} /> Add New paper</button>
            </div>
          </div>

          <div className="subject-bar">
            <div className="left">
              <span className="tone tone-0"><Icon name="book" size={18} /></span>
              <div><strong>{subject.name}</strong>{subject.code && <span className="code-tag">{subject.code}</span>}<div className="cell-sub">Direct PDF papers and embedded video solutions</div></div>
            </div>
            <span className="muted" style={{ fontSize: '.8rem' }}>{m.items.length} papers · {published} published · {m.items.length - published} drafts</span>
          </div>

          {m.error && <div className="error" style={{ marginBottom: 14 }}>{m.error}</div>}
          {m.notice && <div className="success-banner">{m.notice}</div>}

          <div className="uploaded-head">
            <h2>Uploaded Papers</h2>
            <div className="bulk-actions">
              <div className="search-input" style={{ width: 240 }}><Icon name="search" size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search uploaded papers..." aria-label="Search uploaded papers" /></div>
              <label><input type="checkbox" checked={allSelected} onChange={(e) => m.selectAll(allIds, e.target.checked)} /> Select all</label>
              <button className="text-button" onClick={m.bulkPublish} disabled={!m.selected.size}>Publish</button>
              <button className="text-button danger" onClick={m.bulkDelete} disabled={!m.selected.size}>Delete</button>
            </div>
          </div>

          {m.loading ? <div className="card empty-state">Loading papers...</div> : (
            <>
              <div className="paper-grid" style={{ marginBottom: 16 }}>
                {renderSection(SECTIONS[0])}
                {renderSection(SECTIONS[1])}
              </div>
              <div className="paper-grid three">
                {renderSection(SECTIONS[2])}
                {renderSection(SECTIONS[3])}
                <section className="paper-section">
                  <div className="paper-section-head"><span className="tone tone-5"><Icon name="video" size={15} /></span>Video Solutions<span className="count">{videos.length}</span></div>
                  {videos.map((d) => (
                    <div className="file-row" key={d.id}>
                      <Icon name="video" size={16} className="doc" />
                      <div className="name"><a href={d.youtube_url} target="_blank" rel="noreferrer">{d.video_title || d.title}</a><small>{d.title}</small></div>
                      <div className="row-actions"><button type="button" className="icon-btn danger" onClick={() => m.remove(d)} aria-label="Delete"><Icon name="trash" size={15} /></button></div>
                    </div>
                  ))}
                  {!videos.length && <div className="video-empty"><Icon name="video" size={22} />No videos linked yet.</div>}
                  <div style={{ display: 'grid', justifyItems: 'center', marginTop: 8 }}><button className="btn btn-outline sm" onClick={() => setModal('video')}><Icon name="plus" size={14} /> Add video link</button></div>
                </section>
              </div>
            </>
          )}
        </>
      )}

      {modal && <AddPaperModal mode={modal} isBundle={isBundle} onClose={() => setModal(null)} onSave={m.addOne} />}
    </div>
  )
}
