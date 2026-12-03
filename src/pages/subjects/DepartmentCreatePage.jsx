import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../../api/client'
import Icon from '../../components/Icon'

const PAGE_SIZE = 4

const initialForm = { school_id: '', name: '', code: '', description: '', duration_years: '', total_semesters: '' }

export default function DepartmentCreatePage(){
  const navigate = useNavigate()
  const [schools, setSchools] = useState([])
  const [departments, setDepartments] = useState([])
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [saved, setSaved] = useState('')

  useEffect(() => {
    async function loadSchools(){
      try {
        const response = await api.get('/schools/')
        const schoolList = response.data || []
        setSchools(schoolList)
        if (schoolList.length) setForm((current) => ({ ...current, school_id: schoolList[0].id }))

        const departmentResults = await Promise.allSettled(schoolList.map(async (school) => {
          const departmentResponse = await api.get(`/schools/${school.id}/departments`)
          return (departmentResponse.data || []).map((department) => ({ ...department, school, semesters: [], subjects: [] }))
        }))
        const departmentRows = departmentResults
          .filter((result) => result.status === 'fulfilled')
          .flatMap((result) => result.value)
        setDepartments(departmentRows)

        const failedDepartmentLoads = departmentResults.some((result) => result.status === 'rejected')
        if (failedDepartmentLoads) setWarning('Some departments could not be loaded. Refresh to try again.')

        const counts = await Promise.allSettled(departmentRows.map(async (department) => {
          const [semesterResponse, subjectResponse] = await Promise.all([
            api.get('/semesters/', { params: { department_id: department.id }, skipAuthRedirect: true }),
            api.get('/subjects/', { params: { department_id: department.id }, skipAuthRedirect: true })
          ])
          return { id: department.id, semesters: semesterResponse.data || [], subjects: subjectResponse.data || [] }
        }))
        const countById = new Map(counts.filter((result) => result.status === 'fulfilled').map((result) => [result.value.id, result.value]))
        setDepartments((current) => current.map((department) => ({ ...department, ...(countById.get(department.id) || {}) })))
        if (counts.some((result) => result.status === 'rejected')) setWarning('Department content counts need an authenticated session. You can still select a department or create one.')
      } catch (err) {
        setError(err?.response?.data?.detail || 'Failed to load schools.')
      } finally { setLoading(false) }
    }
    loadSchools()
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? departments.filter((d) => `${d.name} ${d.code} ${d.school?.name || ''}`.toLowerCase().includes(q)) : departments
  }, [departments, query])
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function startEdit(department){
    setEditingId(department.id)
    setSaved('')
    setError('')
    setForm({
      school_id: department.school_id || department.school?.id || '',
      name: department.name || '',
      code: department.code || '',
      description: department.description || '',
      duration_years: department.duration_years ?? '',
      total_semesters: department.total_semesters ?? '',
    })
  }

  function resetForm(){
    setEditingId(null)
    setForm((current) => ({ ...initialForm, school_id: current.school_id || schools[0]?.id || '' }))
  }

  function updateField(field, value){
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function saveDepartment(event){
    event.preventDefault()
    setError('')
    if (!form.school_id || !form.name.trim() || !form.code.trim()) {
      setError('School, department name, and department code are required.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        ...form,
        school_id: form.school_id,
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        duration_years: form.duration_years ? Number(form.duration_years) : null,
        total_semesters: form.total_semesters ? Number(form.total_semesters) : null,
      }
      if (editingId) {
        const response = await api.put(`/schools/${form.school_id}/departments/${editingId}`, payload)
        const school = schools.find((s) => s.id === form.school_id)
        setDepartments((current) => current.map((d) => d.id === editingId ? { ...d, ...response.data, school } : d))
        setSaved(`Saved changes to ${payload.name}.`)
        resetForm()
      } else {
        const response = await api.post(`/schools/${form.school_id}/departments`, payload)
        navigate(`/subjects/departments/${response.data.id}`)
      }
    } catch (err) {
      setError(err?.response?.data?.detail || (editingId ? 'Failed to save department.' : 'Failed to create department.'))
    } finally { setSaving(false) }
  }

  return <div className="page">
    <Link className="text-button" to="/subjects" style={{ marginBottom: 14 }}><Icon name="arrowLeft" size={15} /> Back to Departments</Link>
    <div className="page-heading">
      <div><span className="eyebrow">Department Setup</span><h1>Name Department <span className="chip gray" style={{ verticalAlign: 'middle' }}>{departments.length} available</span></h1><p>Create the academic home for semesters, subjects, and content.</p></div>
      <button className="btn primary" type="button" onClick={resetForm}><Icon name="plus" size={16} /> Add New Department</button>
    </div>
    {warning && <div className="notice-banner" role="status"><Icon name="info" size={16} /> {warning}</div>}
    {loading ? <div className="card empty-state">Loading schools and departments...</div> : <div className="dept-layout">
      <section>
        <div className="dept-list-head"><h2>Existing Departments</h2><span className="muted" style={{ fontSize: '.78rem' }}>Showing {pageRows.length} of {filtered.length}</span></div>
        <div className="search-input" style={{ marginBottom: 14 }}><Icon name="search" size={15} /><input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }} placeholder="Search departments..." aria-label="Search departments" /></div>
        {pageRows.map((department) => <article className="dept-card" key={department.id} style={editingId === department.id ? { borderColor: '#93c5fd', boxShadow: '0 0 0 3px rgba(37,99,235,.1)' } : undefined}>
          <span className="eyebrow">{department.school?.name || 'School'}</span>
          <h3>{department.name}</h3>
          <div className="dept-meta">
            <span><Icon name="tag" size={13} /> Code: {department.code}</span>
            {department.duration_years ? <span><Icon name="calendar" size={13} /> Duration: {department.duration_years} years</span> : null}
            <span><Icon name="layers" size={13} /> Semesters: {department.semesters.length || department.total_semesters || 0}</span>
            <span><Icon name="book" size={13} /> Subjects: {department.subjects.length}</span>
          </div>
          <div className="dept-card-foot">
            <span className="muted" style={{ fontSize: '.74rem' }}>Department workspace</span>
            <div className="actions-cell" style={{ gap: 8 }}>
              <Link className="btn btn-outline sm" to={`/subjects/departments/${department.id}`}>Open workspace</Link>
              <Link className="btn primary sm" to={`/subjects?department=${department.id}`}>Manage Content</Link>
              <button type="button" className="icon-btn primary" onClick={() => startEdit(department)} aria-label={`Edit ${department.name}`} title="Edit"><Icon name="edit" size={15} /></button>
            </div>
          </div>
        </article>)}
        {!filtered.length && <div className="card empty-state">{departments.length ? 'No departments match that search.' : 'No departments yet. Create the first one with the form.'}</div>}
        <div className="pager">
          <span>{departments.length} departments across all schools</span>
          <div className="pager-buttons">
            <button type="button" className="btn btn-outline sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
            <span className="current">{currentPage}</span>
            <button type="button" className="btn btn-outline sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
          </div>
        </div>
      </section>

      <form className="card dept-form" onSubmit={saveDepartment}>
        <div className="dept-form-head"><div><h2>{editingId ? 'Edit Department Details' : 'Add/Edit Department Details'}</h2><p>Set up a department and its academic structure.</p></div><Icon name="info" size={18} className="muted" /></div>
        <div className="dept-form-body">
          {error && <div className="error" role="alert">{error}</div>}
          {saved && <div className="success-banner" style={{ margin: 0 }}>{saved}</div>}
          <label className="field">School<select value={form.school_id} onChange={(event) => updateField('school_id', event.target.value)} disabled={!schools.length || Boolean(editingId)} required><option value="">Select a school</option>{schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}</select></label>
          <label className="field">Department name<input value={form.name} onChange={(event) => updateField('name', event.target.value)} placeholder="e.g., Computer Science" required /></label>
          <label className="field">Department code<input value={form.code} onChange={(event) => updateField('code', event.target.value.toUpperCase())} placeholder="e.g., CSE" maxLength="20" required /><small>Short, unique identifier used by the app.</small></label>
          <div className="two-col">
            <label className="field">Duration (years)<input type="number" min="1" max="10" value={form.duration_years} onChange={(event) => updateField('duration_years', event.target.value)} placeholder="4" /></label>
            <label className="field">Total semesters<input type="number" min="1" max="20" value={form.total_semesters} onChange={(event) => updateField('total_semesters', event.target.value)} placeholder="8" /></label>
          </div>
          <label className="field">Description <small style={{ float: 'right' }}>Optional</small><textarea rows="4" value={form.description} onChange={(event) => updateField('description', event.target.value)} placeholder="What does this department cover?" /></label>
          {!schools.length && <div className="empty-state">No active schools are available. Add a school before creating a department.</div>}
        </div>
        <div className="dept-form-foot"><button type="button" className="btn btn-outline" onClick={resetForm}>Cancel</button><button className="btn primary" disabled={saving || !schools.length}>{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save Department'}</button></div>
      </form>
    </div>}
  </div>
}
