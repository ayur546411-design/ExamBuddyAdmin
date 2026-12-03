import React, { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../../api/client'
import Icon from '../../components/Icon'
import { timeAgo } from '../../utils/format'

function toRoman(value){
  const map = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let rest = value, out = ''
  for (const [n, r] of map) while (rest >= n) { out += r; rest -= n }
  return out
}

export default function DepartmentWorkspacePage(){
  const { departmentId } = useParams()
  const [department, setDepartment] = useState(null)
  const [semesters, setSemesters] = useState([])
  const [open, setOpen] = useState({})
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editForm, setEditForm] = useState({ name: '', code: '', description: '', duration_years: '', total_semesters: '' })
  const [selectedSubjectId, setSelectedSubjectId] = useState(null)
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([])
  const [subject, setSubject] = useState(null)
  const [syllabusDocument, setSyllabusDocument] = useState(null)
  const [editorTab, setEditorTab] = useState('Syllabus / Units')
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', credits: 0, description: '' })
  const [syllabusStatus, setSyllabusStatus] = useState('draft')
  const [editorSaving, setEditorSaving] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const [copyDestinations, setCopyDestinations] = useState([])
  const [addSubjectOpen, setAddSubjectOpen] = useState(false)
  const [newSubject, setNewSubject] = useState({ name: '', code: '', description: '' })
  const [addSemesterOpen, setAddSemesterOpen] = useState(false)
  const [newSemesterNumber, setNewSemesterNumber] = useState('')
  const [aiExtractorOpen, setAiExtractorOpen] = useState(false)
  const [aiBulkOpen, setAiBulkOpen] = useState(false)
  const [aiExtractorText, setAiExtractorText] = useState('')
  const [aiExtractorFile, setAiExtractorFile] = useState(null)
  const [aiExtractorLoading, setAiExtractorLoading] = useState(false)
  const [aiExtractedSyllabus, setAiExtractedSyllabus] = useState({ Units: [] })
  const [aiBulkText, setAiBulkText] = useState('')
  const [aiBulkFile, setAiBulkFile] = useState(null)
  const [aiBulkLoading, setAiBulkLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [menuFor, setMenuFor] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [collapsedUnits, setCollapsedUnits] = useState({})
  const [lastSavedAt, setLastSavedAt] = useState(null)

  function normalizeTopicEntry(topic, fallbackIndex = 1){
    if (typeof topic === 'string') return { name: topic.trim() || `Topic ${fallbackIndex}`, subtopics: [] }
    if (topic && typeof topic === 'object') {
      const name = topic.name || topic['Topic Name'] || topic.title || topic['topic'] || `Topic ${fallbackIndex}`
      const subtopics = Array.isArray(topic.subtopics)
        ? topic.subtopics
        : Array.isArray(topic['Subtopics'])
          ? topic['Subtopics']
          : []
      return { name: String(name).trim() || `Topic ${fallbackIndex}`, subtopics: subtopics.map((item) => String(item).trim()).filter(Boolean) }
    }
    return { name: `Topic ${fallbackIndex}`, subtopics: [] }
  }

  function normalizeSyllabusPayload(payload){
    const rawUnits = Array.isArray(payload?.Units) ? payload.Units : []
    return {
      ...(payload || {}),
      Units: rawUnits.map((unit, index) => ({
        'Unit Name': unit?.['Unit Name'] || unit?.unit_name || unit?.name || `Unit ${index + 1}`,
        Topics: (Array.isArray(unit?.Topics) ? unit.Topics : Array.isArray(unit?.topics) ? unit.topics : []).map((topic, topicIndex) => normalizeTopicEntry(topic, topicIndex + 1)),
      })),
    }
  }

  useEffect(() => {
    async function load(){
      if (!departmentId) {
        setDepartment(null)
        setSemesters([])
        setError('Department not found.')
        return
      }

      try {
        const tolerate = (request) => request.catch((loadError) => {
          if (loadError?.response?.status === 404 || loadError?.response?.status === 403) return { data: [] }
          throw loadError
        })
        // Semesters and subjects only need the department id, so start them right away.
        const listsPromise = Promise.all([
          tolerate(api.get('/semesters/', { params: { department_id: departmentId } })),
          tolerate(api.get('/subjects/', { params: { department_id: departmentId } })),
        ])

        async function findInSchool(school){
          try {
            const rows = (await api.get(`/schools/${school.id}/departments`)).data || []
            const match = rows.find((row) => row.id === departmentId)
            return match ? { ...match, school } : null
          } catch (departmentError) {
            console.warn(`Could not load departments for school ${school.id}`, departmentError)
            return null
          }
        }

        const [schools, [semesterRes, subjectRes]] = await Promise.all([api.get('/schools/').then((res) => res.data || []), listsPromise])
        const subjects = subjectRes.data || []
        const grouped = (semesterRes.data || []).sort((a, b) => a.semester_number - b.semester_number).map((semester) => ({ ...semester, subjects: subjects.filter((subject) => subject.semester_id === semester.id) }))
        // Show semesters and subjects now; the department name follows.
        setSemesters(grouped)
        setOpen(Object.fromEntries(grouped.map((semester) => [semester.id, true])))
        // A subject already names its school, which saves checking every school.
        const knownSchoolId = (subjectRes.data || []).find((item) => item.school_id)?.school_id
        const knownSchool = schools.find((school) => school.id === knownSchoolId)
        let found = knownSchool ? await findInSchool(knownSchool) : null
        if (!found) found = (await Promise.all(schools.filter((school) => school !== knownSchool).map(findInSchool))).find(Boolean) || null

        if (!found) {
          setDepartment(null)
          setSemesters([])
          setOpen({})
          setError('Department not found or access is restricted.')
          return
        }

        setDepartment(found)
        if (found) setEditForm({ name: found.name || '', code: found.code || '', description: found.description || '', duration_years: found.duration_years || '', total_semesters: found.total_semesters || '' })
      } catch (err) {
        console.error('Failed to load department workspace.', err)
        setError(err?.response?.data?.detail || 'Failed to load department workspace.')
      }
    }
    load()
  }, [departmentId])

  const subjectCount = semesters.reduce((total, semester) => total + semester.subjects.length, 0)
  const departmentName = department?.name?.replace(/^Department of\s+/i, '') || '...'
  const selectedSemester = semesters.find((semester) => open[semester.id]) || semesters[0]
  const allSubjects = useMemo(() => semesters.flatMap((semester) => semester.subjects), [semesters])
  const syllabus = useMemo(() => {
    const data = syllabusDocument?.structured_json
    return data && typeof data === 'object' && !Array.isArray(data) ? data : { Units: [] }
  }, [syllabusDocument])
  const units = Array.isArray(syllabus.Units) ? syllabus.Units : []

  useEffect(() => {
    // null means "not chosen yet": open the first subject. '' means the admin collapsed it.
    if (selectedSubjectId === null && allSubjects.length) setSelectedSubjectId((selectedSemester?.subjects[0] || allSubjects[0]).id)
    if (selectedSubjectId && !allSubjects.some((item) => item.id === selectedSubjectId)) setSelectedSubjectId('')
  }, [allSubjects, selectedSubjectId])

  useEffect(() => {
    async function loadSubject(){
      if (!selectedSubjectId) return
      setError('')
      try {
        const subjectResponse = await api.get(`/subjects/${selectedSubjectId}`)
        let documentResponse = { data: [] }
        try {
          documentResponse = await api.get('/documents/', { params: { subject_id: selectedSubjectId, document_type: 'syllabus', page_size: 0 } })
        } catch (documentError) {
          if (documentError?.response?.status !== 404) throw documentError
        }
        const nextSubject = subjectResponse.data
        setSubject(nextSubject)
        setSubjectForm({ name: nextSubject.name || '', code: nextSubject.code || '', credits: nextSubject.credits || 0, description: nextSubject.description || '' })
        const documents = Array.isArray(documentResponse.data) ? documentResponse.data : []
        const loadedSyllabus = documents.find((document) => document.document_type === 'syllabus' && (document.id || document.document_id)) || null
        setSyllabusDocument(loadedSyllabus)
        setSyllabusStatus(loadedSyllabus?.status || 'draft')
      } catch (err) {
        const detail = err?.response?.data?.detail
        if (detail === 'Document not found' || err?.response?.status === 404) {
          setSyllabusDocument(null)
          setError('')
          return
        }
        setError(detail || 'Failed to load subject content.')
      }
    }
    loadSubject()
  }, [selectedSubjectId])

  function updateUnit(unitIndex, patch){ setSyllabusDocument((current) => ({ ...current, structured_json: { ...syllabus, Units: units.map((unit, index) => index === unitIndex ? { ...unit, ...patch } : unit) } })) }
  function updateTopic(unitIndex, topicIndex, value){
    const nextTopics = (units[unitIndex].Topics || units[unitIndex].topics || []).map((topic, index) => {
      if (index !== topicIndex) return topic
      if (typeof topic === 'string') return value
      if (topic && typeof topic === 'object') return { ...topic, name: value }
      return { name: value, subtopics: [] }
    })
    updateUnit(unitIndex, { Topics: nextTopics })
  }
  function addUnit(){ setSyllabusDocument((current) => ({ ...current, structured_json: { ...syllabus, Units: [...units, { 'Unit Name': `Unit ${units.length + 1}`, Topics: [] }] } })) }
  function addTopic(unitIndex){ updateUnit(unitIndex, { Topics: [...(units[unitIndex].Topics || units[unitIndex].topics || []), { name: 'New topic', subtopics: [] }] }) }
  function deleteUnit(unitIndex){ setSyllabusDocument((current) => ({ ...current, structured_json: { ...syllabus, Units: units.filter((_, index) => index !== unitIndex) } })) }
  function deleteTopic(unitIndex, topicIndex){ updateUnit(unitIndex, { Topics: (units[unitIndex].Topics || units[unitIndex].topics || []).filter((_, index) => index !== topicIndex) }) }
  function moveUnit(unitIndex, direction){ const target = unitIndex + direction; if (target < 0 || target >= units.length) return; const next = [...units]; [next[unitIndex], next[target]] = [next[target], next[unitIndex]]; setSyllabusDocument((current) => ({ ...current, structured_json: { ...syllabus, Units: next } })) }

  async function handleAiSyllabusExtract(){
    if (!aiExtractorText.trim() && !aiExtractorFile) {
      setError('Paste syllabus text or upload a file before extracting.')
      return
    }
    setAiExtractorLoading(true); setError(''); setSuccess('')
    try {
      const formData = new FormData()
      if (aiExtractorFile) formData.append('file', aiExtractorFile)
      if (aiExtractorText.trim()) formData.append('text', aiExtractorText)
      const response = await api.post('/subjects/ai/extract-syllabus', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      const nextSyllabus = normalizeSyllabusPayload(response.data.structured_json || { Units: [] })
      if (!nextSyllabus.Units.length) {
        throw new Error('AI did not find any syllabus units or topics in this content. Try a clearer PDF/image or paste the syllabus text.')
      }
      setAiExtractedSyllabus(nextSyllabus)
      await persistAiSyllabus(nextSyllabus)
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'AI extraction failed. Please try again.')
    } finally { setAiExtractorLoading(false) }
  }

  async function persistAiSyllabus(nextSyllabus){
    if (!subject?.id) return
    setEditorSaving(true); setError(''); setSuccess('')
    try {
      const documentId = syllabusDocument?.id || syllabusDocument?.document_id
      const payload = { structured_json: nextSyllabus, status: syllabusStatus === 'draft' ? 'active' : syllabusStatus }
      const response = documentId
        ? await api.put(`/documents/${documentId}`, payload)
        : await api.post('/documents/workspace-syllabus', { subject_id: subject.id, ...payload })
      setSyllabusDocument(response.data)
      setSyllabusStatus(payload.status)
      setAiExtractorOpen(false)
      setSuccess('AI syllabus saved successfully. It is now visible in this subject workspace and the student app.')
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to save the extracted syllabus.')
    } finally { setEditorSaving(false) }
  }

  async function applyAiSyllabus(){
    await persistAiSyllabus(aiExtractedSyllabus)
  }

  async function handleAiBulkCreate(){
    if (!aiBulkText.trim() && !aiBulkFile) {
      setError('Paste a subject list or upload a file before creating subjects.')
      return
    }
    if (!selectedSemester) {
      setError('Select a semester before creating subjects.')
      return
    }
    setAiBulkLoading(true); setError(''); setSuccess('')
    try {
      const formData = new FormData()
      formData.append('department_id', department.id)
      formData.append('semester_id', selectedSemester.id)
      if (aiBulkFile) formData.append('file', aiBulkFile)
      if (aiBulkText.trim()) formData.append('text', aiBulkText)
      const response = await api.post('/subjects/ai/bulk-create', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      const createdCount = response.data?.length || 0
      setSemesters((current) => current.map((semester) => semester.id === selectedSemester.id ? { ...semester, subjects: [...semester.subjects, ...response.data] } : semester))
      setAiBulkText(''); setAiBulkFile(null); setAiBulkOpen(false)
      setSuccess(`Created ${createdCount} subject${createdCount === 1 ? '' : 's'} successfully.`)
      if (response.data?.[0]?.id) setSelectedSubjectId(response.data[0].id)
    } catch (err) {
      setError(err?.response?.data?.detail || 'Bulk creation failed. Please review the input and try again.')
    } finally { setAiBulkLoading(false) }
  }

  async function saveEditor(){
    setEditorSaving(true); setError(''); setSuccess('')
    try {
      if (!subject?.id) throw new Error('Select a subject before saving changes.')
      const response = await api.put(`/subjects/${subject.id}`, { ...subjectForm, credits: Number(subjectForm.credits) })
      setSubject(response.data)
      const documentId = syllabusDocument?.id || syllabusDocument?.document_id
      if (documentId) {
        await api.put(`/documents/${documentId}`, { structured_json: syllabus, status: syllabusStatus })
      } else if (units.length || syllabusStatus !== 'draft') {
        const createdDocument = await api.post('/documents/workspace-syllabus', { subject_id: subject.id, structured_json: { ...syllabus, 'Subject Name': subjectForm.name, 'Subject Code': subjectForm.code }, status: syllabusStatus })
        setSyllabusDocument(createdDocument.data)
      }
      setSuccess('All changes saved. Updates are now visible in the student app.')
      setLastSavedAt(new Date())
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Failed to save subject changes.')
    } finally { setEditorSaving(false) }
  }
  async function openCopy(ids){
    const sourceIds = Array.isArray(ids) && ids.length ? ids : selectedSubjectIds.length ? selectedSubjectIds : subject?.id ? [subject.id] : []
    if (!sourceIds.length) return
    setSelectedSubjectIds(sourceIds)
    setCopyOpen(true)
    setError('')
    try {
      const schools = (await api.get('/schools/')).data || []
      const destinations = []
      for (const school of schools) {
        const departments = (await api.get(`/schools/${school.id}/departments`)).data || []
        for (const destinationDepartment of departments) {
          if (destinationDepartment.id === departmentId) continue
          const semesters = (await api.get('/semesters/', { params: { department_id: destinationDepartment.id } })).data || []
          if (semesters.length) destinations.push({ department: destinationDepartment, semesters, semesterId: semesters[0].id, selected: false })
        }
      }
      setCopyDestinations(destinations)
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to load copy destinations.') }
  }
  async function copySubject(event){
    event.preventDefault()
    const sourceIds = selectedSubjectIds.length ? selectedSubjectIds : subject?.id ? [subject.id] : []
    const destinations = copyDestinations.filter((item) => item.selected).map((item) => ({ department_id: item.department.id, semester_id: item.semesterId }))
    if (!sourceIds.length) { setError('Select at least one subject to copy.'); return }
    if (!destinations.length) { setError('Select a destination department and semester.'); return }
    setEditorSaving(true); setError('')
    try {
      const response = await api.post('/subjects/bulk-copy', { source_subject_ids: sourceIds, destinations })
      setCopyOpen(false)
      const copiedCount = response.data?.length || sourceIds.length
      setSuccess(`${copiedCount} subject${copiedCount === 1 ? '' : 's'} copied successfully.`)
    }
    catch (err) { setError(err?.response?.data?.detail || 'Failed to copy subject.') }
    finally { setEditorSaving(false) }
  }
  async function addSubject(event){
    event.preventDefault()
    if (!selectedSemester || !newSubject.name.trim() || !newSubject.code.trim()) return
    setEditorSaving(true); setError(''); setSuccess('')
    try {
      const response = await api.post('/subjects/', { ...newSubject, name: newSubject.name.trim(), code: newSubject.code.trim().toUpperCase(), credits: 0, faculty_name: '', subject_type: 'theory', school_id: department.school_id, department_id: department.id, semester_id: selectedSemester.id, is_active: true })
      setSemesters((current) => current.map((semester) => semester.id === selectedSemester.id ? { ...semester, subjects: [...semester.subjects, response.data] } : semester))
      setSelectedSubjectId(response.data.id); setNewSubject({ name: '', code: '', description: '' }); setAddSubjectOpen(false); setSuccess('Subject created successfully.')
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to create subject.') }
    finally { setEditorSaving(false) }
  }
  async function addSemester(event){
    const semesterNumber = typeof event === 'string' ? event : newSemesterNumber
    if (event?.preventDefault) event.preventDefault()
    const numericSemester = Number(semesterNumber)
    if (!department || !semesterNumber || !Number.isInteger(numericSemester) || numericSemester < 1) {
      setError('Enter a valid semester number, such as 1, 2, or 3.')
      return
    }
    if (semesters.some((semester) => Number(semester.semester_number) === numericSemester)) {
      setError(`Semester ${numericSemester} already exists in this department.`)
      return
    }
    setEditorSaving(true); setError(''); setSuccess('')
    try {
      const response = await api.post('/semesters/', { department_id: department.id, semester_number: numericSemester, academic_year: '', description: '', is_active: true })
      const created = { ...response.data, subjects: [] }
      setSemesters((current) => [...current, created].sort((first, second) => first.semester_number - second.semester_number))
      setNewSemesterNumber(''); setAddSemesterOpen(false); setSuccess('Semester created successfully.')
    } catch (err) { setError(err?.response?.data?.detail || err?.response?.data?.message || 'Failed to create semester.') }
    finally { setEditorSaving(false) }
  }
  async function deleteSemester(semester){
    if (!window.confirm(`Delete Semester ${semester.semester_number}? This may delete its subjects and content.`)) return
    setEditorSaving(true); setError(''); setSuccess('')
    try {
      const preview = await api.delete(`/semesters/${semester.id}`, { params: { confirm: false } })
      if (preview.data?.status === 'warning' && !window.confirm(`${preview.data.message} Continue deleting it?`)) return
      await api.delete(`/semesters/${semester.id}`, { params: { confirm: true } })
      const remaining = semesters.filter((item) => item.id !== semester.id)
      setSemesters(remaining); setSelectedSubjectId(''); setSuccess(`Semester ${semester.semester_number} deleted successfully.`)
    } catch (err) {
      const status = err?.response?.status
      const detail = err?.response?.data?.detail
      setError(status === 401 || status === 403 ? 'You are not authorized to delete semesters. Sign in again with an admin account.' : detail || 'Failed to delete semester.')
    }
    finally { setEditorSaving(false) }
  }
  async function deleteSelectedSubject(){
    if (!subject || !window.confirm(`Delete ${subject.name}? Linked syllabus and documents may also be deleted.`)) return
    setEditorSaving(true); setError(''); setSuccess('')
    try {
      const preview = await api.delete(`/subjects/${subject.id}`, { params: { confirm: false } })
      if (preview.data?.status === 'warning' && !window.confirm(preview.data.message + ' Continue deleting it?')) return
      await api.delete(`/subjects/${subject.id}`, { params: { confirm: true } })
      setSemesters((current) => current.map((semester) => ({ ...semester, subjects: semester.subjects.filter((item) => item.id !== subject.id) })))
      setSelectedSubjectId(''); setSubject(null); setSyllabusDocument(null); setSuccess('Subject deleted successfully.')
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to delete subject.') }
    finally { setEditorSaving(false) }
  }
  async function shiftSelectedSubject(){
    if (!subject) return
    const targetNumber = window.prompt('Move subject to semester number:')
    const targetSemester = semesters.find((semester) => Number(semester.semester_number) === Number(targetNumber))
    if (!targetSemester || targetSemester.id === subject.semester_id) { setError('Choose another existing semester in this department.'); return }
    setEditorSaving(true); setError('')
    try {
      const response = await api.put(`/subjects/${subject.id}`, { semester_id: targetSemester.id })
      setSemesters((current) => current.map((semester) => semester.id === subject.semester_id ? { ...semester, subjects: semester.subjects.filter((item) => item.id !== subject.id) } : semester.id === targetSemester.id ? { ...semester, subjects: [...semester.subjects, { ...subject, ...response.data }] } : semester))
      setSelectedSubjectId(''); setSubject(null); setSyllabusDocument(null); setSuccess(`Subject moved to Semester ${targetSemester.semester_number}.`)
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to shift subject.') }
    finally { setEditorSaving(false) }
  }
  async function saveDepartment(event){
    event.preventDefault(); setSaving(true); setError('')
    try {
      const response = await api.put(`/schools/${department.school_id}/departments/${department.id}`, { ...editForm, name: editForm.name.trim(), code: editForm.code.trim().toUpperCase(), duration_years: editForm.duration_years ? Number(editForm.duration_years) : null, total_semesters: editForm.total_semesters ? Number(editForm.total_semesters) : null })
      setDepartment((current) => ({ ...current, ...response.data })); setEditing(false)
    } catch (err) { setError(err?.response?.data?.detail || 'Failed to update department.') } finally { setSaving(false) }
  }
  const topicCount = (unit) => (unit?.Topics || unit?.topics || []).length
  const topicLabel = (topic) => typeof topic === 'string' ? topic : topic?.Topic || topic?.name || ''
  const query = search.trim().toLowerCase()
  const semesterSubjects = selectedSemester?.subjects || []
  const filteredSubjects = query
    ? semesterSubjects.filter((item) => `${item.name} ${item.code || ''}`.toLowerCase().includes(query) || (item.id === selectedSubjectId && units.some((unit) => `${unit['Unit Name'] || unit.name || ''} ${(unit.Topics || unit.topics || []).map(topicLabel).join(' ')}`.toLowerCase().includes(query))))
    : semesterSubjects
  const visibleSubjects = showAll ? filteredSubjects : filteredSubjects.slice(0, 6)
  const hiddenCount = filteredSubjects.length - visibleSubjects.length
  const statusChip = (status) => status === 'published' || status === 'active' ? 'green' : status === 'incomplete' ? 'amber' : 'gray'
  const statusLabel = (status) => ({ active: 'Active', published: 'Published', draft: 'Draft', incomplete: 'Incomplete' })[status] || 'Draft'
  const toggleUnit = (index) => setCollapsedUnits((current) => ({ ...current, [index]: !current[index] }))
  const selectSemester = (semester) => { setOpen(Object.fromEntries(semesters.map((item) => [item.id, item.id === semester.id]))); setShowAll(false); setSearch(''); setCollapsedUnits({}); setSelectedSubjectId(semester.subjects[0]?.id || '') }
  const expandSubject = (id) => { setSelectedSubjectId((current) => current === id ? '' : id); setCollapsedUnits({}); setMenuFor(''); setDetailsOpen(false) }

  return <div className="page content-workspace">
    <div className="cw-breadcrumb"><Link to="/subjects"><Icon name="arrowLeft" size={15} /> Back to Departments</Link><span>/</span><span>{departmentName}</span></div>
    <header className="cw-header">
      <div>
        <div className="cw-title"><h1>Content Workspace</h1>{department?.academic_year && <span className="chip">{department.academic_year}</span>}</div>
        <p>Manage semesters, subjects, and curriculum maps for the current session.</p>
      </div>
      <div className="cw-dept">
        <button className="cw-dept-name" type="button" onClick={() => setEditing(true)} disabled={!department} title="Edit department">{departmentName} <Icon name="edit" size={14} /></button>
        <span>{semesters.length} semesters · {subjectCount} subjects</span>
      </div>
    </header>
    <div className="cw-banner"><Icon name="info" size={16} /><span>Changes to subjects and semester mapping will reflect immediately on the student app.</span><span className="cw-live">Live sync enabled</span></div>
    {error && <div className="error">{error}</div>}
    {success && <div className="success">{success}</div>}
    {editing && <form className="card department-edit-form" onSubmit={saveDepartment}><div className="form-grid"><label>Department name<input value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} required /></label><label>Department code<input value={editForm.code} onChange={(event) => setEditForm({ ...editForm, code: event.target.value.toUpperCase() })} required /></label><label>Duration (years)<input type="number" min="1" value={editForm.duration_years} onChange={(event) => setEditForm({ ...editForm, duration_years: event.target.value })} /></label><label>Total semesters<input type="number" min="1" value={editForm.total_semesters} onChange={(event) => setEditForm({ ...editForm, total_semesters: event.target.value })} /></label></div><label className="full-width-field">Description<textarea rows="4" value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} /></label><div className="modal-actions"><button className="btn" type="button" onClick={() => setEditing(false)}>Cancel</button><button className="btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save department'}</button></div></form>}

    <div className="cw-grid">
      <aside className="cw-card cw-semesters">
        <div className="cw-card-head"><h2>Semesters</h2><span className="chip">{semesters.length} total</span></div>
        <nav className="cw-semester-list">
          {semesters.map((semester) => (
            <div className={`cw-semester ${selectedSemester?.id === semester.id ? 'active' : ''}`} key={semester.id}>
              <button type="button" onClick={() => selectSemester(semester)}><Icon name="layers" size={17} /><span>Semester {semester.semester_number}</span><small>{semester.subjects.length} {semester.subjects.length === 1 ? 'subject' : 'subjects'}</small></button>
              <button className="cw-semester-delete" type="button" title={`Delete Semester ${semester.semester_number}`} onClick={() => deleteSemester(semester)}><Icon name="trash" size={14} /></button>
            </div>
          ))}
          {!semesters.length && <div className="empty-state">No semesters yet.</div>}
        </nav>
        <div className="cw-side-actions">
          <button className="btn primary" type="button" onClick={() => { const semesterNumber = window.prompt('Enter semester number'); if (semesterNumber) addSemester(semesterNumber) }} disabled={!department}><Icon name="plus" size={16} /> Add Semester</button>
          <button className="btn btn-outline" type="button" onClick={() => setAddSubjectOpen(true)} disabled={!selectedSemester}><Icon name="plus" size={16} /> Add Subject</button>
          <button className="btn cw-ai" type="button" onClick={() => setAiExtractorOpen(true)} disabled={!subject}><Icon name="cpu" size={16} /> AI Syllabus Extractor</button>
        </div>
      </aside>

      <main className="cw-main">
        <div className="cw-main-head">
          <div><div className="cw-title sm"><h2>Semester {selectedSemester?.semester_number || '—'}</h2><span className="chip">{semesterSubjects.length} subjects</span></div><p>Organize subjects and manage syllabus content.</p></div>
          <div className="cw-actions"><button className="btn btn-outline" type="button" onClick={() => openCopy()} disabled={!subject && !selectedSubjectIds.length}><Icon name="file" size={16} /> Copy Subject</button><button className="btn primary" type="button" onClick={saveEditor} disabled={editorSaving || !subject}><Icon name="check" size={16} /> {editorSaving ? 'Saving...' : 'Save Changes'}</button></div>
        </div>
        <div className="cw-toolbar">
          <label className="cw-search"><Icon name="search" size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subjects, codes, or syllabus lists..." /></label>
          <div className="cw-bulk">
            <button className="btn btn-outline" type="button" onClick={() => setBulkOpen((value) => !value)}><Icon name="chevronDown" size={16} /> Bulk Actions</button>
            {bulkOpen && <div className="cw-menu" onMouseLeave={() => setBulkOpen(false)}>
              <button type="button" onClick={() => { setSelectMode((value) => !value); setBulkOpen(false) }}>{selectMode ? 'Stop selecting subjects' : 'Select subjects'}</button>
              <button type="button" disabled={!selectedSubjectIds.length} onClick={() => { setBulkOpen(false); openCopy() }}>Copy selected ({selectedSubjectIds.length})</button>
              <button type="button" disabled={!selectedSemester} onClick={() => { setBulkOpen(false); setAiBulkOpen(true) }}>AI Bulk Subject Creator</button>
            </div>}
          </div>
        </div>
        <div className="cw-list-meta"><span>Showing {visibleSubjects.length} of {filteredSubjects.length} subjects</span>{selectMode && <span>{selectedSubjectIds.length} selected</span>}</div>

        <div className="cw-subjects">
          {visibleSubjects.map((item) => {
            const expanded = item.id === selectedSubjectId
            const current = expanded && subject?.id === item.id ? subject : item
            return <article className={`cw-subject ${expanded ? 'expanded' : ''}`} key={item.id}>
              <div className="cw-subject-head" onClick={() => expandSubject(item.id)}>
                {selectMode
                  ? <input type="checkbox" checked={selectedSubjectIds.includes(item.id)} onClick={(event) => event.stopPropagation()} onChange={(event) => setSelectedSubjectIds((ids) => event.target.checked ? [...new Set([...ids, item.id])] : ids.filter((id) => id !== item.id))} />
                  : <span className="cw-grip">⠿</span>}
                <div className="cw-subject-title">
                  <strong>{current.name}</strong>
                  <div className="cw-subject-meta"><span>{current.code || 'No code'}</span><span>{Number(current.credits) || 0} {Number(current.credits) === 1 ? 'Credit' : 'Credits'}</span><span>{(current.subject_type || 'theory').replace(/^./, (c) => c.toUpperCase())}</span><span className={`chip dot ${current.is_active === false ? 'gray' : 'green'}`}>{current.is_active === false ? 'Inactive' : 'Active'}</span></div>
                </div>
                <div className="cw-subject-tools" onClick={(event) => event.stopPropagation()}>
                  {expanded && <Link className="btn btn-outline sm" to={`/subjects/editor/${item.id}`}>Unit Content</Link>}
                  <button className="cw-icon-btn" type="button" onClick={() => expandSubject(item.id)} aria-label={expanded ? 'Collapse' : 'Expand'}><Icon name="chevronDown" size={16} className={expanded ? 'flip' : ''} /></button>
                  <div className="cw-more">
                    <button className="cw-icon-btn" type="button" onClick={() => { if (!expanded) expandSubject(item.id); setMenuFor(menuFor === item.id ? '' : item.id) }} aria-label="More actions">⋯</button>
                    {menuFor === item.id && expanded && <div className="cw-menu right" onMouseLeave={() => setMenuFor('')}>
                      <button type="button" onClick={() => { setDetailsOpen(true); setMenuFor('') }}>Edit details</button>
                      <button type="button" onClick={() => { setMenuFor(''); openCopy([item.id]) }}>Copy to another department</button>
                      <button type="button" onClick={() => { setMenuFor(''); shiftSelectedSubject() }}>Move to another semester</button>
                      <button type="button" className="danger" onClick={() => { setMenuFor(''); deleteSelectedSubject() }}>Delete subject</button>
                    </div>}
                  </div>
                </div>
              </div>

              {expanded && subject?.id !== item.id && <div className="cw-subject-body"><div className="empty-state">Loading syllabus...</div></div>}
              {expanded && subject?.id === item.id && <div className="cw-subject-body">
                {detailsOpen && <div className="cw-details"><label>Subject name<input value={subjectForm.name} onChange={(event) => setSubjectForm({ ...subjectForm, name: event.target.value })} /></label><label>Code<input value={subjectForm.code} onChange={(event) => setSubjectForm({ ...subjectForm, code: event.target.value })} /></label><label>Credits<input type="number" min="0" value={subjectForm.credits} onChange={(event) => setSubjectForm({ ...subjectForm, credits: event.target.value })} /></label><label className="wide">Description<textarea rows="3" value={subjectForm.description} onChange={(event) => setSubjectForm({ ...subjectForm, description: event.target.value })} /></label></div>}
                <div className="cw-outline-head"><span>Syllabus outline</span><div><label className="cw-status">Status<select value={syllabusStatus} onChange={(event) => setSyllabusStatus(event.target.value)}><option value="draft">Draft</option><option value="active">Active (visible in app)</option><option value="published">Published</option><option value="incomplete">Incomplete</option></select></label><span>{units.length} {units.length === 1 ? 'unit' : 'units'}</span></div></div>
                {units.map((unit, unitIndex) => {
                  const collapsed = collapsedUnits[unitIndex] ?? unitIndex > 0
                  return <div className={`cw-unit ${collapsed ? '' : 'open'}`} key={unitIndex}>
                    <div className="cw-unit-head">
                      <button className="cw-icon-btn" type="button" onClick={() => toggleUnit(unitIndex)}><Icon name={collapsed ? 'chevronRight' : 'chevronDown'} size={15} /></button>
                      <span className="cw-unit-index">Unit {toRoman(unitIndex + 1)} ·</span>
                      <input value={unit['Unit Name'] || unit.name || ''} onChange={(event) => updateUnit(unitIndex, { 'Unit Name': event.target.value })} aria-label={`Unit ${unitIndex + 1} name`} />
                      <span className="cw-unit-count">{topicCount(unit)} {topicCount(unit) === 1 ? 'topic' : 'topics'}</span>
                      <div className="cw-unit-tools"><button className="cw-icon-btn" type="button" title="Move up" onClick={() => moveUnit(unitIndex, -1)} disabled={unitIndex === 0}>↑</button><button className="cw-icon-btn" type="button" title="Move down" onClick={() => moveUnit(unitIndex, 1)} disabled={unitIndex === units.length - 1}>↓</button><button className="cw-icon-btn danger" type="button" title="Delete unit" onClick={() => { if (window.confirm(`Delete Unit ${unitIndex + 1}?`)) deleteUnit(unitIndex) }}><Icon name="trash" size={14} /></button></div>
                    </div>
                    {!collapsed && <ul className="cw-topics">
                      {(unit.Topics || unit.topics || []).map((topic, topicIndex) => <li key={topicIndex}><input value={topicLabel(topic)} onChange={(event) => updateTopic(unitIndex, topicIndex, event.target.value)} /><button className="cw-icon-btn" type="button" title="Remove topic" onClick={() => deleteTopic(unitIndex, topicIndex)}><Icon name="x" size={13} /></button></li>)}
                      <li className="cw-add-topic"><button type="button" onClick={() => addTopic(unitIndex)}>+ Add Topic</button></li>
                    </ul>}
                  </div>
                })}
                {!units.length && <div className="empty-state">No syllabus yet. Add a unit, or use the AI Syllabus Extractor to import one from a PDF.</div>}
                <div className="cw-outline-actions"><button className="btn btn-outline sm" type="button" onClick={addUnit}><Icon name="plus" size={14} /> Add Unit</button><button className="btn sm cw-ai" type="button" onClick={() => setAiExtractorOpen(true)}><Icon name="cpu" size={14} /> Import with AI</button></div>
              </div>}
            </article>
          })}
          {!filteredSubjects.length && <div className="cw-card empty-state">{query ? `No subjects match "${search}".` : 'No subjects in this semester yet. Use Add Subject to create one.'}</div>}
        </div>
        <div className="cw-footer"><span><Icon name="check" size={14} /> {lastSavedAt ? `All changes saved · ${timeAgo(lastSavedAt)}` : 'Changes save when you press Save Changes'}</span>{hiddenCount > 0 && <button type="button" onClick={() => setShowAll(true)}>Show {hiddenCount} more {hiddenCount === 1 ? 'subject' : 'subjects'} ↓</button>}</div>
      </main>

      <aside className="cw-card cw-preview">
        <div className="cw-card-head"><div><h2>Department Preview</h2><p>Your students' view, in real time.</p></div><span className="chip"><Icon name="phone" size={13} /> Mobile</span></div>
        <div className="cw-phone">
          <div className="cw-phone-bar"><span>9:41</span><span className="cw-notch" /><span>●●●</span></div>
          <div className="cw-phone-app"><Icon name="arrowLeft" size={15} /><div><strong>{departmentName}</strong><small>ExamBuddy · Your learning companion</small></div></div>
          <div className="cw-phone-sem"><strong>Semester {selectedSemester?.semester_number || 1}</strong><small>{semesterSubjects.length} subjects to explore</small></div>
          {semesterSubjects.slice(0, 6).map((item) => <div className="cw-phone-subject" key={item.id}><span className="cw-phone-icon"><Icon name="book" size={14} /></span><div><strong>{item.name}</strong><small>{item.code || '—'} · {Number(item.credits) || 0} Credits</small></div>{item.is_active !== false && <span className="chip green">Active</span>}</div>)}
          {semesterSubjects.length > 6 && <div className="cw-phone-more">View all {semesterSubjects.length} subjects</div>}
          <div className="cw-phone-tabs"><span><Icon name="home" size={15} />Home</span><span className="active"><Icon name="book" size={15} />Subjects</span><span><Icon name="tag" size={15} />Saved</span><span><Icon name="user" size={15} />Profile</span></div>
        </div>
        <div className="cw-preview-foot"><strong>● Live app structure</strong><small>Preview updates as your content changes.</small></div>
      </aside>
    </div>
    {copyOpen && <div className="modal-backdrop" onClick={() => setCopyOpen(false)}><div className="modal-card" onClick={(event) => event.stopPropagation()}><div className="modal-header"><h3>Copy {subject?.name}</h3><button className="text-button" type="button" onClick={() => setCopyOpen(false)}>Close</button></div><form className="modal-form" onSubmit={copySubject}><p className="modal-hint">Choose another department and semester.</p>{copyDestinations.map((destination, index) => <label className="copy-destination-row" key={destination.department.id}><span><input type="checkbox" checked={destination.selected} onChange={(event) => setCopyDestinations((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, selected: event.target.checked } : item))} /> {destination.department.name}</span><select value={destination.semesterId} disabled={!destination.selected} onChange={(event) => setCopyDestinations((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, semesterId: event.target.value } : item))}>{destination.semesters.map((semester) => <option key={semester.id} value={semester.id}>Semester {semester.semester_number}</option>)}</select></label>)}{!copyDestinations.length && <div className="empty-state">No other departments with semesters found.</div>}<div className="modal-actions"><button className="btn" type="button" onClick={() => setCopyOpen(false)}>Cancel</button><button className="btn primary" disabled={editorSaving || !copyDestinations.length}>Copy subject</button></div></form></div></div>}
    {addSubjectOpen && <div className="modal-backdrop" onClick={() => setAddSubjectOpen(false)}><div className="modal-card" onClick={(event) => event.stopPropagation()}><div className="modal-header"><h3>Add subject to Semester {selectedSemester?.semester_number}</h3><button className="text-button" type="button" onClick={() => setAddSubjectOpen(false)}>Close</button></div><form className="modal-form" onSubmit={addSubject}><label>Subject name<input value={newSubject.name} onChange={(event) => setNewSubject({ ...newSubject, name: event.target.value })} required /></label><label>Subject code<input value={newSubject.code} onChange={(event) => setNewSubject({ ...newSubject, code: event.target.value })} required /></label><label>Description<textarea rows="4" value={newSubject.description} onChange={(event) => setNewSubject({ ...newSubject, description: event.target.value })} /></label><div className="modal-actions"><button className="btn" type="button" onClick={() => setAddSubjectOpen(false)}>Cancel</button><button className="btn primary" disabled={editorSaving}>Create subject</button></div></form></div></div>}
    {aiExtractorOpen && <div className="modal-backdrop" onClick={() => setAiExtractorOpen(false)}><div className="modal-card ai-modal-card" onClick={(event) => event.stopPropagation()}><div className="modal-header"><h3>AI Syllabus Extractor</h3><button className="text-button" type="button" onClick={() => setAiExtractorOpen(false)}>Close</button></div><div className="modal-form"><label className="file-input-label">Upload PDF or image<input type="file" accept=".pdf,image/*" onChange={(event) => setAiExtractorFile(event.target.files?.[0] || null)} /></label><label>Paste syllabus text<textarea rows="10" value={aiExtractorText} onChange={(event) => setAiExtractorText(event.target.value)} placeholder="Paste the full syllabus or unit list here..." /></label><div className="modal-actions"><button className="btn" type="button" onClick={() => { setAiExtractorText(''); setAiExtractorFile(null) }}>Clear</button><button className="btn primary" type="button" onClick={handleAiSyllabusExtract} disabled={aiExtractorLoading}>{aiExtractorLoading ? 'Extracting...' : 'Extract syllabus'}</button></div></div>{aiExtractedSyllabus?.Units?.length > 0 && <div className="ai-review-panel"><h4>Review extracted content</h4>{aiExtractedSyllabus.Units.map((unit, unitIndex) => <div className="ai-unit-card" key={`ai-unit-${unitIndex}`}><div className="ai-unit-header"><strong>Unit {unitIndex + 1}</strong><input value={unit['Unit Name'] || ''} onChange={(event) => setAiExtractedSyllabus((current) => ({ ...current, Units: current.Units.map((entry, idx) => idx === unitIndex ? { ...entry, 'Unit Name': event.target.value } : entry) }))} /></div>{(unit.Topics || []).map((topic, topicIndex) => <div className="ai-topic-row" key={`ai-topic-${unitIndex}-${topicIndex}`}><input value={typeof topic === 'string' ? topic : topic?.name || ''} onChange={(event) => setAiExtractedSyllabus((current) => ({ ...current, Units: current.Units.map((entry, idx) => idx === unitIndex ? { ...entry, Topics: (entry.Topics || []).map((item, itemIndex) => itemIndex === topicIndex ? { ...(typeof item === 'object' ? item : { name: item, subtopics: [] }), name: event.target.value } : item) } : entry) }))} /><button className="text-button danger" type="button" onClick={() => setAiExtractedSyllabus((current) => ({ ...current, Units: current.Units.map((entry, idx) => idx === unitIndex ? { ...entry, Topics: (entry.Topics || []).filter((item, itemIndex) => itemIndex !== topicIndex) } : entry) }))}>Remove</button></div>)}<button className="btn" type="button" onClick={() => setAiExtractedSyllabus((current) => ({ ...current, Units: current.Units.map((entry, idx) => idx === unitIndex ? { ...entry, Topics: [...(entry.Topics || []), { name: 'New topic', subtopics: [] }] } : entry) }))}>+ Add topic</button></div>)}<div className="modal-actions"><button className="btn" type="button" onClick={() => setAiExtractedSyllabus({ Units: [] })}>Reset</button><button className="btn primary" type="button" onClick={applyAiSyllabus}>Apply to subject</button></div></div>}</div></div>}
    {aiBulkOpen && <div className="modal-backdrop" onClick={() => setAiBulkOpen(false)}><div className="modal-card ai-modal-card" onClick={(event) => event.stopPropagation()}><div className="modal-header"><h3>AI Bulk Subject Creator</h3><button className="text-button" type="button" onClick={() => setAiBulkOpen(false)}>Close</button></div><div className="modal-form"><label className="file-input-label">Upload PDF or text file<input type="file" accept=".pdf,.txt,.csv,.doc,.docx,image/*" onChange={(event) => setAiBulkFile(event.target.files?.[0] || null)} /></label><label>Paste subject list<textarea rows="10" value={aiBulkText} onChange={(event) => setAiBulkText(event.target.value)} placeholder="Paste rows like: Subject Name, Subject Code, Credits" /></label><div className="modal-actions"><button className="btn" type="button" onClick={() => { setAiBulkText(''); setAiBulkFile(null) }}>Clear</button><button className="btn primary" type="button" onClick={handleAiBulkCreate} disabled={aiBulkLoading}>{aiBulkLoading ? 'Creating...' : 'Create subjects'}</button></div></div></div></div>}
  </div>
}
