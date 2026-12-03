import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import Icon from '../../components/Icon'
import DropZone from '../../components/DropZone'
import { QueueList, StatusToggle } from '../../components/MaterialRow'
import { useDirectory, Breadcrumbs, DirectoryLevel, shortName } from '../../components/Directory'
import useMaterials from '../../hooks/useMaterials'
import { isPublished } from '../../api/materials'

const CONFIG = {
  syllabus: {
    documentType: 'syllabus',
    title: 'Syllabus Manager',
    subtitle: 'Upload, update, and manage course syllabi directly connected to student apps.',
    root: 'Syllabus',
    depth: 3,
    listTitle: 'Active Syllabi',
    formTitle: 'Add / Edit Syllabus Details',
    dropLabel: 'Drag and drop syllabus PDFs here, or click to browse',
    noun: 'syllabus',
    notifyTitle: 'Syllabus updated',
  },
  note: {
    documentType: 'note',
    title: 'Notes Manager',
    subtitle: 'Upload and manage study notes for each subject in the student app.',
    root: 'Notes',
    depth: 4,
    listTitle: 'Uploaded Notes',
    formTitle: 'Upload Notes',
    dropLabel: 'Drag and drop notes here, or click to browse',
    noun: 'notes',
    notifyTitle: 'New notes added',
  },
}

export default function MaterialManagerPage({ kind }){
  const cfg = CONFIG[kind]
  const dir = useDirectory(`eb_dir_${kind}`, cfg.depth)
  const { path } = dir
  const params = useMemo(() => {
    if(!dir.complete) return {}
    return path.subject ? { subject_id: path.subject.id } : { semester_id: path.semester?.id, department_id: path.department?.id }
  }, [dir.complete, path])
  const m = useMaterials({ documentType: cfg.documentType, path, params, enabled: dir.complete })

  const [subjects, setSubjects] = useState([])
  const [form, setForm] = useState({ subject_id: '', academic_year: '', status: 'published', notify: false })
  const [query, setQuery] = useState('')

  useEffect(() => {
    // Syllabus works at semester level, so let the admin tag the subject (optional).
    if(cfg.depth !== 3 || !dir.complete || !path.semester) { setSubjects([]); return }
    api.get('/subjects/', { params: { semester_id: path.semester.id } }).then((r) => setSubjects(r.data || [])).catch(() => setSubjects([]))
  }, [cfg.depth, dir.complete, path.semester])

  const subjectsById = useMemo(() => Object.fromEntries(subjects.map((s) => [s.id, s])), [subjects])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if(!q) return m.items
    return m.items.filter((d) => `${d.title} ${subjectsById[d.subject_id]?.code || ''} ${subjectsById[d.subject_id]?.name || ''}`.toLowerCase().includes(q))
  }, [m.items, query, subjectsById])
  const allIds = visible.map((d) => d.id)
  const allSelected = allIds.length > 0 && allIds.every((id) => m.selected.has(id))
  const busy = (m.queue.main || []).some((r) => r.state === 'uploading' || r.state === 'waiting')

  async function handleFiles(files){
    await m.uploadFiles('main', files, {
      extra: { academic_year: form.academic_year, subject_id: form.subject_id || undefined },
      status: form.status,
    })
    if(form.notify && form.status === 'published'){
      const where = [shortName(path.department?.name), path.semester ? `Semester ${path.semester.semester_number}` : null, path.subject?.name].filter(Boolean).join(' · ')
      try{
        await api.post('/notifications/broadcast', { title: cfg.notifyTitle, body: `${files.length} new ${cfg.noun} file${files.length > 1 ? 's' : ''} published for ${where}.` })
      }catch(e){
        m.setError('Files uploaded, but the student notification could not be sent.')
      }
    }
  }

  function metaLine(d){
    const subj = subjectsById[d.subject_id]
    return [subj?.code, path.department?.code || shortName(path.department?.name), path.semester ? `Semester ${path.semester.semester_number}` : null, d.academic_year ? `Session ${d.academic_year}` : null].filter(Boolean).join(' • ')
  }

  return (
    <div className="page">
      <div className="page-heading"><div><h1>{cfg.title}</h1><p>{cfg.subtitle}</p></div></div>
      <Breadcrumbs root={cfg.root} dir={dir} finalLabel={`Manage ${cfg.root}`} />

      {!dir.complete ? <DirectoryLevel dir={dir} /> : (
        <>
          <div className="notice-banner"><Icon name="alert" size={16} /> Changes made here reflect in the student app once published.</div>
          {m.error && <div className="error" style={{ marginBottom: 14 }}>{m.error}</div>}
          {m.notice && <div className="success-banner">{m.notice}</div>}
          <div className="manager-split">
            <section>
              <div className="uploaded-head">
                <div className="dir-head-title">
                  <button type="button" className="back-btn" onClick={dir.back} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
                  <h2>{cfg.listTitle}</h2>
                </div>
                <div className="search-input" style={{ width: 280 }}><Icon name="search" size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search subject, code, or title..." aria-label="Search" /></div>
              </div>
              <div className="bulk-actions" style={{ justifyContent: 'flex-end', marginBottom: 12 }}>
                <label><input type="checkbox" checked={allSelected} onChange={(e) => m.selectAll(allIds, e.target.checked)} /> Bulk actions</label>
                <button className="text-button" onClick={m.bulkPublish} disabled={!m.selected.size}>Publish</button>
                <button className="text-button danger" onClick={m.bulkDelete} disabled={!m.selected.size}>Delete</button>
              </div>
              {m.loading ? <div className="card empty-state">Loading...</div> : (
                <div className="material-list">
                  {visible.map((d) => (
                    <article className="material-item" key={d.id}>
                      <input type="checkbox" checked={m.selected.has(d.id)} onChange={() => m.toggleSelect(d.id)} aria-label={`Select ${d.title}`} />
                      <span className="pdf"><Icon name="file" size={20} /></span>
                      <div className="body">
                        {d.cloudinary_url ? <a className="cell-title" href={d.cloudinary_url} target="_blank" rel="noreferrer"><strong>{d.title}</strong></a> : <strong>{d.title}</strong>}
                        <small>{metaLine(d)}</small>
                      </div>
                      <div className="side">
                        <StatusToggle doc={d} onToggle={m.toggleStatus} />
                        <Link className="icon-btn primary" to={`/documents/${d.id}`} aria-label="Edit details" title="Edit details"><Icon name="edit" size={15} /></Link>
                        <button className="icon-btn danger" onClick={() => m.remove(d)} aria-label="Delete" title="Delete"><Icon name="trash" size={15} /></button>
                      </div>
                    </article>
                  ))}
                  {!visible.length && <div className="card empty-state">No {cfg.noun} uploaded here yet. Drop files on the right to add some.</div>}
                </div>
              )}
              <p className="muted" style={{ fontSize: '.76rem', marginTop: 10 }}>{m.items.length} total · {m.items.filter(isPublished).length} published</p>
            </section>

            <aside className="card dept-form">
              <div className="dept-form-head"><div><h2>{cfg.formTitle}</h2><p>Bulk upload &amp; drag-drop zone</p></div></div>
              <div className="dept-form-body">
                <DropZone large label={cfg.dropLabel} hint="PDF up to 20 MB each. You can drop several files at once." onFiles={handleFiles} busy={busy} />
                <QueueList rows={m.queue.main} />
                {cfg.depth === 3 && (
                  <label className="field">Subject (optional)
                    <select value={form.subject_id} onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))}>
                      <option value="">Whole semester</option>
                      {subjects.map((s) => <option key={s.id} value={s.id}>{s.code ? `${s.code} · ` : ''}{s.name}</option>)}
                    </select>
                  </label>
                )}
                <div className="two-col">
                  <label className="field">Academic session<input value={form.academic_year} onChange={(e) => setForm((f) => ({ ...f, academic_year: e.target.value }))} placeholder="2026-27" /></label>
                  <label className="field">Upload as<select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}><option value="published">Published</option><option value="draft">Draft</option></select></label>
                </div>
                <label className="checkbox-row"><input type="checkbox" checked={form.notify} onChange={(e) => setForm((f) => ({ ...f, notify: e.target.checked }))} disabled={form.status !== 'published'} /> Send an app notification to students after upload</label>
                <p className="muted" style={{ margin: 0, fontSize: '.74rem' }}>Uploading to: <strong style={{ color: 'var(--eb-text)' }}>{[shortName(path.school?.name), shortName(path.department?.name), path.semester && `Semester ${path.semester.semester_number}`, path.subject?.name].filter(Boolean).join(' › ')}</strong></p>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
