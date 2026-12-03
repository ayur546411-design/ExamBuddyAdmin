import api from './client'
import { uploadDocument, updateDocument, deleteDocument } from './documentsApi'

export function isPublished(doc){
  return doc?.status === 'published' || doc?.status === 'active'
}

export async function listMaterials(params){
  const res = await api.get('/documents', { params: { page_size: 0, ...params } })
  return res.data || []
}

function titleFromFile(file){
  return file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim()
}

// Uploads one file (or a link-only item) and then applies status/keywords, which the
// upload endpoint itself ignores.
export async function uploadMaterial({ path, documentType, file, title, extra = {}, status = 'published', keywords }){
  const fd = new FormData()
  if(file) fd.append('file', file)
  fd.append('school_id', path.school.id)
  fd.append('department_id', path.department.id)
  if(path.semester) fd.append('semester_id', path.semester.id)
  const subjectId = extra.subject_id || (path.subject && path.subject.id)
  if(subjectId) fd.append('subject_id', subjectId)
  fd.append('document_type', documentType)
  fd.append('title', title || (file ? titleFromFile(file) : 'Untitled'))
  Object.entries(extra).forEach(([k, v]) => { if(k !== 'subject_id' && v !== undefined && v !== null && v !== '') fd.append(k, v) })
  const res = await uploadDocument(fd)
  const id = res?.data?.id || res?.data?.document_id
  if(id){
    const patch = { status }
    if(keywords) patch.keywords = keywords
    await updateDocument(id, patch).catch((e) => console.warn('[materials] status update failed', e))
  }
  return res?.data
}

export function setMaterialStatus(id, status){
  return updateDocument(id, { status })
}

export function removeMaterial(id){
  return deleteDocument(id)
}

export function formatBytes(n){
  if(!n && n !== 0) return ''
  if(n < 1024) return `${n} B`
  if(n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}
