import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import { getDocuments, reprocessDocument, publishDocument } from '../../api/documentsApi'
import StatusBadge from '../../components/StatusBadge'
import Icon from '../../components/Icon'

const statusOptions = ['', 'published', 'draft', 'processing', 'incomplete', 'failed']
const typeOptions = ['', 'syllabus', 'pyq', 'academic_calendar', 'note', 'other']

export default function DocumentsPage(){
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState(() => sessionStorage.getItem('doc_filter_status') || '')
  const [typeFilter, setTypeFilter] = useState(() => sessionStorage.getItem('doc_filter_type') || '')
  const [search, setSearch] = useState(() => sessionStorage.getItem('doc_filter_search') || '')
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState(() => sessionStorage.getItem('doc_filter_school') || '')
  const [departments, setDepartments] = useState([])
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(() => sessionStorage.getItem('doc_filter_dept') || '')
  const [semesters, setSemesters] = useState([])
  const [selectedSemesterId, setSelectedSemesterId] = useState(() => sessionStorage.getItem('doc_filter_sem') || '')
  const [pageSize, setPageSize] = useState(() => sessionStorage.getItem('doc_filter_pagesize') || '25')

  useEffect(() => {
    sessionStorage.setItem('doc_filter_status', statusFilter)
    sessionStorage.setItem('doc_filter_type', typeFilter)
    sessionStorage.setItem('doc_filter_search', search)
    sessionStorage.setItem('doc_filter_dept', selectedDepartmentId)
    sessionStorage.setItem('doc_filter_sem', selectedSemesterId)
    sessionStorage.setItem('doc_filter_pagesize', pageSize)
    sessionStorage.setItem('doc_filter_school', selectedSchoolId)
  }, [statusFilter, typeFilter, search, selectedDepartmentId, selectedSemesterId, pageSize, selectedSchoolId])

  useEffect(()=>{
    async function load(){
      setLoading(true)
      try{
        const params = {
          document_type: typeFilter || undefined,
          page: 1,
          page_size: pageSize === 'all' ? 0 : Number(pageSize || 25),
          department_id: selectedDepartmentId || undefined,
          semester_id: selectedSemesterId || undefined
        }
        const res = await getDocuments(params)
        setDocs(res.data || [])
      }catch(e){
        console.error(e)
      }finally{ setLoading(false) }
    }
    load()
  }, [typeFilter, pageSize, selectedDepartmentId, selectedSemesterId])

  useEffect(() => {
    async function loadDepartments(){
      try{
        const schoolsRes = await api.get('/schools/')
        const schools = schoolsRes.data || []
        setSchools(schools)

        const schoolDepartments = await Promise.all(
          schools.map(async (school) => {
            const departmentsRes = await api.get(`/schools/${school.id}/departments/`)
            const departmentsForSchool = departmentsRes.data || []
            return departmentsForSchool.map((d) => ({ ...d, schoolName: school.name, school_id: d.school_id || school.id }))
          })
        )

        const deptRows = schoolDepartments.flat()
        setDepartments(deptRows)
        if(deptRows.length){
          setSelectedDepartmentId((cur) => cur || deptRows[0].id)
        }
      }catch(e){
        console.error('Failed to load departments for filters', e)
      }
    }
    loadDepartments()
  }, [])

  useEffect(() => {
    async function loadSemesters(){
      if(!selectedDepartmentId) { setSemesters([]); setSelectedSemesterId(''); return }
      try{
        const res = await api.get('/semesters/', { params: { department_id: selectedDepartmentId } })
        const sems = res.data || []
        setSemesters(sems)
        setSelectedSemesterId((cur) => cur || (sems[0]?.id || ''))
      }catch(e){
        console.error('Failed to load semesters for department', e)
      }
    }
    loadSemesters()
  }, [selectedDepartmentId])

  const visibleDepartments = useMemo(() => selectedSchoolId ? departments.filter((d) => d.school_id === selectedSchoolId) : departments, [departments, selectedSchoolId])
  const departmentById = useMemo(() => Object.fromEntries(departments.map((d) => [d.id, d])), [departments])
  const semesterById = useMemo(() => Object.fromEntries(semesters.map((sem) => [sem.id, sem])), [semesters])

  function changeSchool(schoolId){
    setSelectedSchoolId(schoolId)
    const firstDept = departments.find((d) => !schoolId || d.school_id === schoolId)
    setSelectedDepartmentId(schoolId ? (firstDept?.id || '') : '')
    setSelectedSemesterId('')
  }

  const filteredDocs = useMemo(()=>{
    return docs.filter(doc => {
      const matchesStatus = statusFilter ? doc.status === statusFilter : true
      const matchesSearch = search ? (doc.title || '').toLowerCase().includes(search.toLowerCase()) : true
      return matchesStatus && matchesSearch
    })
  }, [docs, statusFilter, search])

  async function handleReprocess(id){
    try{
      await reprocessDocument(id)
      alert('Reprocess request sent')
    }catch(e){
      console.error(e)
      alert('Unable to reprocess document')
    }
  }

  async function handlePublish(id){
    try{
      await publishDocument(id)
      alert('Publish requested')
    }catch(e){
      console.error(e)
      alert('Unable to publish document')
    }
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Documents</h1>
          <p>Review and manage uploaded syllabus and academic documents.</p>
        </div>
        <div className="page-actions">
          <Link to="/syllabus" className="btn primary"><Icon name="folder" size={16} /> Manage SYLLABUS</Link>
          <Link to="/pyqs" className="btn primary"><Icon name="folder" size={16} /> Manage PYQs</Link>
          <Link to="/notes" className="btn primary"><Icon name="folder" size={16} /> Manage NOTES</Link>
        </div>
      </div>

      <div className="card filter-card">
        <label className="field c-5">School
          <select value={selectedSchoolId} onChange={e=>changeSchool(e.target.value)}>
            <option value="">All</option>
            {schools.map(sc=> <option key={sc.id} value={sc.id}>{sc.name}</option>)}
          </select>
        </label>
        <label className="field c-5">Department
          <select value={selectedDepartmentId} onChange={e=>{ setSelectedDepartmentId(e.target.value); setSelectedSemesterId('') }}>
            <option value="">All</option>
            {visibleDepartments.map(d=> <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="field c-2">Semester
          <select value={selectedSemesterId} onChange={e=>setSelectedSemesterId(e.target.value)}>
            <option value="">All</option>
            {semesters.map(sem=> <option key={sem.id} value={sem.id}>{`Semester ${sem.semester_number} ${sem.academic_year || ''}`}</option>)}
          </select>
        </label>
        <label className="field c-6">Search
          <span className="search-input"><Icon name="search" size={15} /><input placeholder="Search title..." value={search} onChange={e=>setSearch(e.target.value)} /></span>
        </label>
        <label className="field c-3">Status
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
            {statusOptions.map(option => <option key={option} value={option}>{option || 'All'}</option>)}
          </select>
        </label>
        <label className="field c-3">Type
          <select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}>
            {typeOptions.map(option => <option key={option} value={option}>{option || 'All'}</option>)}
          </select>
        </label>
      </div>

      <div className="table-toolbar">
        <label>Show
          <select value={pageSize} onChange={e=>setPageSize(e.target.value)} aria-label="Rows per page">
            <option value="25">25</option>
            <option value="100">100</option>
            <option value="all">All</option>
          </select>
          entries
        </label>
        <span>{loading ? 'Loading…' : `${filteredDocs.length} document${filteredDocs.length === 1 ? '' : 's'}`}</span>
      </div>

      {loading && <div className="card empty-state">Loading documents...</div>}
      {!loading && filteredDocs.length===0 && <div className="card empty-state">No documents found for the current filter.</div>}
      {!loading && filteredDocs.length>0 && (
        <div className="card table-card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Department</th>
                <th>Semester</th>
                <th>Status</th>
                <th>Expected</th>
                <th>Extracted</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDocs.map((d, i)=> {
                const expected = d.structured_json?.Subjects?.length ?? '—'
                const extracted = Array.isArray(d.structured_json?.Subjects) ? d.structured_json.Subjects.filter(s=>s['Subject Name'] || s['name']).length : '—'
                const dept = departmentById[d.department_id]
                const sem = semesterById[d.semester_id]
                return (
                  <tr key={d.id}>
                    <td><span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="row-num">{i + 1}</span><Link to={`/documents/${d.id}`} className="cell-title" style={{ color: 'var(--eb-primary)' }}>{d.title || 'Untitled'}</Link></span></td>
                    <td>{d.document_type}</td>
                    <td title={dept?.name}>{dept?.code || d.department_id?.slice(0,8)}</td>
                    <td>{sem ? `Sem ${sem.semester_number}` : d.semester_id?.slice(0,8)}</td>
                    <td><StatusBadge status={d.status} /></td>
                    <td>{expected}</td>
                    <td>{extracted}</td>
                    <td className="actions-cell">
                      <Link to={`/documents/${d.id}`} className="text-link">View</Link>
                      {(d.status === 'failed' || d.status === 'incomplete') && <button className="text-button" onClick={()=>handleReprocess(d.id)}>Reprocess</button>}
                      {d.status === 'draft' && <button className="text-button" onClick={()=>handlePublish(d.id)}>Publish</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
