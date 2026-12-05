import React, { useEffect, useMemo, useState } from 'react'
import api from '../../api/client'
import ConfirmDialog from '../../components/ConfirmDialog'

const EMPTY_PAPER = { branch_key: '', semester_number: '', exam_date: '', course_code: '', subject_name: '', student_count: '' }
const EMPTY_DETAILS = { title: '', reference: '', session: '', exam_time: '', venue: '', notes: '' }

function formatDate(value){
  if(!value) return '—'
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
}

function errorText(e, fallback){
  const detail = e?.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}

export default function ExamTimetablePage(){
  const [timetables, setTimetables] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState(null)
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [branchFilter, setBranchFilter] = useState('')
  const [semesterFilter, setSemesterFilter] = useState('')
  const [search, setSearch] = useState('')

  const [paperModal, setPaperModal] = useState(null) // { id?: string, form }
  const [detailsModal, setDetailsModal] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importText, setImportText] = useState('')
  const [confirm, setConfirm] = useState(null) // { title, message, onConfirm }

  async function loadList(selectId){
    const res = await api.get('/exam-timetables/')
    const rows = res.data || []
    setTimetables(rows)
    const next = selectId || (rows.some(t => t.id === selectedId) ? selectedId : rows[0]?.id || '')
    setSelectedId(next)
    if(!next) setDetail(null)
    return next
  }

  async function loadDetail(id){
    if(!id){ setDetail(null); return }
    const res = await api.get(`/exam-timetables/${id}`)
    setDetail(res.data)
  }

  useEffect(() => {
    async function init(){
      try{
        setLoading(true)
        await loadList()
      }catch(e){
        console.error(e)
        setError(e?.response?.status === 404
          ? 'The exam timetable API is not live yet. It arrives with the backend update.'
          : 'Unable to load exam timetables.')
      }finally{ setLoading(false) }
    }
    async function loadDepartments(){
      try{
        const schools = (await api.get('/schools/')).data || []
        const lists = await Promise.all(schools.map(async (school) => {
          const rows = (await api.get(`/schools/${school.id}/departments`)).data || []
          return rows.map(d => ({ ...d, schoolName: school.name }))
        }))
        setDepartments(lists.flat())
      }catch(e){
        console.error('Failed to load departments', e)
      }
    }
    init()
    loadDepartments()
  }, [])

  useEffect(() => {
    setBranchFilter('')
    setSemesterFilter('')
    loadDetail(selectedId).catch(e => { console.error(e); setError('Unable to load this timetable.') })
  }, [selectedId])

  async function run(action, successMessage, fallbackError){
    setBusy(true); setError(''); setSuccess('')
    try{
      await action()
      if(successMessage) setSuccess(successMessage)
      return true
    }catch(e){
      console.error(e)
      setError(errorText(e, fallbackError))
      return false
    }finally{ setBusy(false) }
  }

  const branches = detail?.branches || []
  const semesters = useMemo(() => [...new Set((detail?.entries || []).map(e => e.semester_number))].sort((a, b) => a - b), [detail])

  const papers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (detail?.entries || []).filter(e =>
      (!branchFilter || e.branch_key === branchFilter) &&
      (!semesterFilter || String(e.semester_number) === semesterFilter) &&
      (!q || (e.subject_name || '').toLowerCase().includes(q) || (e.course_code || '').toLowerCase().includes(q))
    )
  }, [detail, branchFilter, semesterFilter, search])

  const departmentName = (id) => departments.find(d => d.id === id)?.name

  function togglePublish(){
    const next = !detail.is_published
    return run(async () => {
      const res = await api.patch(`/exam-timetables/${detail.id}`, { is_published: next })
      setDetail(res.data)
      await loadList(detail.id)
    }, next ? 'Published. Students can now see this timetable.' : 'Unpublished. Students no longer see this timetable.', 'Unable to change the publish status.')
  }

  function assignBranch(branchKey, departmentId){
    return run(async () => {
      const res = await api.put(`/exam-timetables/${detail.id}/branches/${encodeURIComponent(branchKey)}`, { department_id: departmentId || null })
      setDetail(res.data)
      await loadList(detail.id)
    }, 'Department updated.', 'Unable to update the department.')
  }

  function rematch(){
    return run(async () => {
      const res = await api.post(`/exam-timetables/${detail.id}/rematch`)
      setDetail(res.data)
      await loadList(detail.id)
    }, 'Matched branches to departments again.', 'Unable to match departments.')
  }

  function openAddPaper(){
    setPaperModal({ form: { ...EMPTY_PAPER, branch_key: branchFilter || branches[0]?.branch_key || '', semester_number: semesterFilter || '' } })
  }

  function openEditPaper(entry){
    setPaperModal({
      id: entry.id,
      form: {
        branch_key: entry.branch_key,
        semester_number: String(entry.semester_number),
        exam_date: entry.exam_date,
        course_code: entry.course_code || '',
        subject_name: entry.subject_name,
        student_count: entry.student_count ?? '',
      },
    })
  }

  async function savePaper(event){
    event.preventDefault()
    const { id, form } = paperModal
    const branch = branches.find(b => b.branch_key === form.branch_key)
    const payload = {
      branch_key: form.branch_key,
      branch_name: branch?.branch_name || form.branch_key,
      semester_number: Number(form.semester_number),
      exam_date: form.exam_date,
      course_code: form.course_code.trim() || null,
      subject_name: form.subject_name.trim(),
      student_count: form.student_count === '' ? null : Number(form.student_count),
    }
    if(!id){
      payload.program = detail.entries.find(e => e.branch_key === form.branch_key && e.semester_number === payload.semester_number)?.program || 'B.Tech.'
      if(branch?.department_id) payload.department_id = branch.department_id
    }
    const ok = await run(async () => {
      if(id) await api.patch(`/exam-timetables/${detail.id}/entries/${id}`, payload)
      else await api.post(`/exam-timetables/${detail.id}/entries`, payload)
      await loadDetail(detail.id)
      await loadList(detail.id)
    }, id ? 'Paper updated.' : 'Paper added.', 'Unable to save this paper.')
    if(ok) setPaperModal(null)
  }

  function askDeletePaper(entry){
    setConfirm({
      title: 'Delete paper',
      message: `Delete ${entry.course_code || ''} ${entry.subject_name} on ${formatDate(entry.exam_date)}? Students will no longer see it.`,
      onConfirm: () => run(async () => {
        await api.delete(`/exam-timetables/${detail.id}/entries/${entry.id}`)
        await loadDetail(detail.id)
        await loadList(detail.id)
      }, 'Paper deleted.', 'Unable to delete this paper.'),
    })
  }

  function askDeleteTimetable(){
    setConfirm({
      title: 'Delete timetable',
      message: `Delete "${detail.title}" and all ${detail.entry_count} papers in it? This can't be undone.`,
      onConfirm: () => run(async () => {
        await api.delete(`/exam-timetables/${detail.id}`)
        await loadList('')
      }, 'Timetable deleted.', 'Unable to delete this timetable.'),
    })
  }

  async function saveDetails(event){
    event.preventDefault()
    const ok = await run(async () => {
      const res = await api.patch(`/exam-timetables/${detail.id}`, detailsModal)
      setDetail(res.data)
      await loadList(detail.id)
    }, 'Details saved.', 'Unable to save the details.')
    if(ok) setDetailsModal(null)
  }

  async function handleImportFile(event){
    const file = event.target.files?.[0]
    if(file) setImportText(await file.text())
  }

  async function submitImport(event){
    event.preventDefault()
    let payload
    try{
      payload = JSON.parse(importText)
    }catch{
      setError('The file is not valid JSON.')
      return
    }
    const ok = await run(async () => {
      const res = await api.post('/exam-timetables/import', payload)
      await loadList(res.data.id)
    }, 'Timetable imported as a draft. Check the departments, then publish it.', 'Unable to import this timetable.')
    if(ok){ setImportOpen(false); setImportText('') }
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Exam Timetable</h1>
          <p>Manage end-semester exam dates. Students see only their own department's papers.</p>
        </div>
        <button className="btn primary" type="button" onClick={() => setImportOpen(true)}>Import timetable</button>
      </div>

      {error && <div className="error">{error}</div>}
      {success && <div className="success">{success}</div>}
      {loading && <p className="muted">Loading exam timetables...</p>}

      {!loading && !error && timetables.length === 0 && (
        <div className="empty-state card">No exam timetables yet. Import one to get started.</div>
      )}

      {!loading && detail && (
        <>
          <div className="filter-bar">
            <div>
              <label>Timetable</label>
              <select value={selectedId} onChange={e => setSelectedId(e.target.value)}>
                {timetables.map(t => <option key={t.id} value={t.id}>{t.title}{t.is_published ? '' : ' (draft)'}</option>)}
              </select>
            </div>
          </div>

          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-card-title">Papers</div>
              <div className="stat-card-value">{detail.entry_count}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-title">Departments</div>
              <div className="stat-card-value">{branches.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-title">Exam dates</div>
              <div className="stat-card-value" style={{ fontSize: '1.1rem' }}>{formatDate(detail.first_date)}</div>
              <div className="stat-card-subtitle">to {formatDate(detail.last_date)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-title">Not shown to students</div>
              <div className="stat-card-value">{detail.unmatched_count}</div>
              <div className="stat-card-subtitle">papers with no department</div>
            </div>
          </div>

          <section className="card section-card" style={{ marginBottom: 20 }}>
            <div className="section-header">
              <div>
                <h2>{detail.title}</h2>
                <p>
                  {[detail.reference, detail.session && `Session ${detail.session}`, detail.exam_time, detail.venue].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className={`chip dot ${detail.is_published ? 'green' : 'amber'}`}>{detail.is_published ? 'Published' : 'Draft'}</span>
            </div>
            {detail.notes && <p style={{ marginTop: 0 }}>{detail.notes}</p>}
            <div className="actions-cell">
              <button className="btn primary" type="button" disabled={busy} onClick={togglePublish}>{detail.is_published ? 'Unpublish' : 'Publish'}</button>
              <button className="btn btn-outline" type="button" disabled={busy} onClick={() => setDetailsModal({ ...EMPTY_DETAILS, ...Object.fromEntries(Object.keys(EMPTY_DETAILS).map(k => [k, detail[k] || ''])) })}>Edit details</button>
              <button className="btn danger" type="button" disabled={busy} onClick={askDeleteTimetable}>Delete timetable</button>
            </div>
          </section>

          <section className="card section-card" style={{ marginBottom: 20 }}>
            <div className="section-header">
              <div>
                <h2>Departments</h2>
                <p>Each branch in the timetable is shown to students of the department picked here.</p>
              </div>
              <button className="btn btn-outline" type="button" disabled={busy} onClick={rematch}>Match automatically</button>
            </div>
            <div className="table-wrap">
              <table className="table" style={{ minWidth: 640 }}>
                <thead>
                  <tr>
                    <th>Branch in timetable</th>
                    <th>Semesters</th>
                    <th>Papers</th>
                    <th>Shown to department</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.map(b => (
                    <tr key={b.branch_key}>
                      <td>{b.branch_name}</td>
                      <td>{b.semesters.join(', ')}</td>
                      <td>{b.entry_count}</td>
                      <td>
                        <div className="inline-controls" style={{ alignItems: 'center' }}>
                          <select value={b.department_id || ''} disabled={busy} onChange={e => assignBranch(b.branch_key, e.target.value)} aria-label={`Department for ${b.branch_name}`}>
                            <option value="">{b.department_name === 'Mixed' ? 'Mixed (pick one)' : 'Not shown to anyone'}</option>
                            {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                          </select>
                          {!b.department_id && <span className="chip red">No department</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card section-card">
            <div className="section-header">
              <div>
                <h2>Papers</h2>
                <p>{papers.length} of {detail.entry_count} papers</p>
              </div>
              <button className="btn primary" type="button" disabled={busy} onClick={openAddPaper}>+ Add paper</button>
            </div>

            <div className="filter-bar">
              <div>
                <label>Branch</label>
                <select value={branchFilter} onChange={e => setBranchFilter(e.target.value)}>
                  <option value="">All</option>
                  {branches.map(b => <option key={b.branch_key} value={b.branch_key}>{b.branch_name}</option>)}
                </select>
              </div>
              <div>
                <label>Semester</label>
                <select value={semesterFilter} onChange={e => setSemesterFilter(e.target.value)}>
                  <option value="">All</option>
                  {semesters.map(s => <option key={s} value={String(s)}>Semester {s}</option>)}
                </select>
              </div>
              <div>
                <label>Search</label>
                <input placeholder="Search subject or course code..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
            </div>

            {papers.length === 0 ? (
              <div className="empty-state">No papers match the current filter.</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Semester</th>
                      <th>Branch</th>
                      <th>Course code</th>
                      <th>Subject</th>
                      <th>Students</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {papers.map(e => (
                      <tr key={e.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatDate(e.exam_date)}</td>
                        <td>{e.semester_number}</td>
                        <td>{e.branch_name}{!e.department_id && <span className="chip red" style={{ marginLeft: 6 }}>Hidden</span>}{e.department_id && departmentName(e.department_id) && departmentName(e.department_id) !== e.branch_name && <div className="item-meta">{departmentName(e.department_id)}</div>}</td>
                        <td>{e.course_code || '—'}</td>
                        <td>{e.subject_name}</td>
                        <td>{e.student_count ?? '—'}</td>
                        <td className="actions-cell">
                          <button className="text-button" type="button" disabled={busy} onClick={() => openEditPaper(e)}>Edit</button>
                          <button className="text-button danger" type="button" disabled={busy} onClick={() => askDeletePaper(e)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {paperModal && (
        <div className="modal-backdrop" onClick={() => setPaperModal(null)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{paperModal.id ? 'Edit paper' : 'Add paper'}</h3>
              <button className="text-button" type="button" onClick={() => setPaperModal(null)}>Close</button>
            </div>
            <form className="modal-form" onSubmit={savePaper}>
              <div className="form-grid">
                <label>
                  Branch
                  <select required value={paperModal.form.branch_key} onChange={e => setPaperModal(p => ({ ...p, form: { ...p.form, branch_key: e.target.value } }))}>
                    <option value="" disabled>Select branch</option>
                    {branches.map(b => <option key={b.branch_key} value={b.branch_key}>{b.branch_name}</option>)}
                  </select>
                </label>
                <label>
                  Semester
                  <input type="number" min="1" max="12" required value={paperModal.form.semester_number} onChange={e => setPaperModal(p => ({ ...p, form: { ...p.form, semester_number: e.target.value } }))} />
                </label>
              </div>
              <div className="form-grid">
                <label>
                  Exam date
                  <input type="date" required value={paperModal.form.exam_date} onChange={e => setPaperModal(p => ({ ...p, form: { ...p.form, exam_date: e.target.value } }))} />
                </label>
                <label>
                  Course code
                  <input value={paperModal.form.course_code} onChange={e => setPaperModal(p => ({ ...p, form: { ...p.form, course_code: e.target.value } }))} placeholder="e.g. ITUETT1" />
                </label>
              </div>
              <label>
                Subject
                <input required value={paperModal.form.subject_name} onChange={e => setPaperModal(p => ({ ...p, form: { ...p.form, subject_name: e.target.value } }))} placeholder="e.g. MACHINE LEARNING" />
              </label>
              <label>
                Number of students (optional)
                <input type="number" min="0" value={paperModal.form.student_count} onChange={e => setPaperModal(p => ({ ...p, form: { ...p.form, student_count: e.target.value } }))} />
              </label>
              <div className="modal-actions">
                <button className="btn" type="button" onClick={() => setPaperModal(null)}>Cancel</button>
                <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save paper'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailsModal && (
        <div className="modal-backdrop" onClick={() => setDetailsModal(null)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Edit details</h3>
              <button className="text-button" type="button" onClick={() => setDetailsModal(null)}>Close</button>
            </div>
            <form className="modal-form" onSubmit={saveDetails}>
              <label>
                Title
                <input required value={detailsModal.title} onChange={e => setDetailsModal(d => ({ ...d, title: e.target.value }))} />
              </label>
              <div className="form-grid">
                <label>
                  Reference
                  <input value={detailsModal.reference} onChange={e => setDetailsModal(d => ({ ...d, reference: e.target.value }))} placeholder="e.g. OM No. 516/Exam/2026" />
                </label>
                <label>
                  Session
                  <input value={detailsModal.session} onChange={e => setDetailsModal(d => ({ ...d, session: e.target.value }))} placeholder="e.g. 2026-27" />
                </label>
              </div>
              <div className="form-grid">
                <label>
                  Exam time
                  <input value={detailsModal.exam_time} onChange={e => setDetailsModal(d => ({ ...d, exam_time: e.target.value }))} placeholder="e.g. 10:00 AM - 1:00 PM" />
                </label>
                <label>
                  Venue
                  <input value={detailsModal.venue} onChange={e => setDetailsModal(d => ({ ...d, venue: e.target.value }))} />
                </label>
              </div>
              <label>
                Notes for students
                <textarea rows="4" value={detailsModal.notes} onChange={e => setDetailsModal(d => ({ ...d, notes: e.target.value }))} />
              </label>
              <div className="modal-actions">
                <button className="btn" type="button" onClick={() => setDetailsModal(null)}>Cancel</button>
                <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save details'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="modal-backdrop" onClick={() => setImportOpen(false)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Import timetable</h3>
              <button className="text-button" type="button" onClick={() => setImportOpen(false)}>Close</button>
            </div>
            <form className="modal-form" onSubmit={submitImport}>
              <p>Upload a timetable JSON file (same format as exam_timetable_om516_2026.json). It is saved as a draft until you publish it.</p>
              <label>
                JSON file
                <input type="file" accept=".json,application/json" onChange={handleImportFile} />
              </label>
              <label>
                Or paste the JSON
                <textarea rows="8" value={importText} onChange={e => setImportText(e.target.value)} placeholder='{"timetable": {...}, "entries": [...]}' />
              </label>
              <div className="modal-actions">
                <button className="btn" type="button" onClick={() => setImportOpen(false)}>Cancel</button>
                <button className="btn primary" type="submit" disabled={busy || !importText.trim()}>{busy ? 'Importing...' : 'Import'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => { const c = confirm; setConfirm(null); await c.onConfirm() }}
      />
    </div>
  )
}
