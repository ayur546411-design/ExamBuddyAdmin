import { useCallback, useEffect, useState } from 'react'
import { listMaterials, uploadMaterial, setMaterialStatus, removeMaterial, isPublished } from '../api/materials'

// Loads documents of one type for the selected folder and runs bulk uploads/actions on them.
export default function useMaterials({ documentType, path, params, enabled }){
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [queue, setQueue] = useState({}) // bucket -> [{ name, state, msg }]
  const [selected, setSelected] = useState(() => new Set())
  const paramsKey = JSON.stringify(params)

  const reload = useCallback(async () => {
    if(!enabled){ setItems([]); return }
    setLoading(true); setError('')
    try{
      setItems(await listMaterials({ document_type: documentType, ...params }))
    }catch(e){
      setError(e?.response?.data?.detail || 'Could not load documents.')
    }finally{ setLoading(false) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentType, paramsKey, enabled])

  useEffect(() => { reload(); setSelected(new Set()) }, [reload])

  async function uploadFiles(bucket, files, { extra = {}, status = 'published', keywords } = {}){
    setError(''); setNotice('')
    setQueue((q) => ({ ...q, [bucket]: files.map((f) => ({ name: f.name, state: 'waiting' })) }))
    let ok = 0
    for(let i = 0; i < files.length; i++){
      setQueue((q) => ({ ...q, [bucket]: q[bucket].map((row, j) => j === i ? { ...row, state: 'uploading' } : row) }))
      try{
        await uploadMaterial({ path, documentType, file: files[i], extra, status, keywords })
        ok++
        setQueue((q) => ({ ...q, [bucket]: q[bucket].map((row, j) => j === i ? { ...row, state: 'done' } : row) }))
      }catch(e){
        const msg = e?.response?.data?.detail || e.message || 'Upload failed'
        setQueue((q) => ({ ...q, [bucket]: q[bucket].map((row, j) => j === i ? { ...row, state: 'error', msg: String(msg) } : row) }))
      }
    }
    if(ok) setNotice(`${ok} of ${files.length} file${files.length > 1 ? 's' : ''} uploaded.`)
    await reload()
    // Clear successful rows after a moment; keep failures visible.
    setTimeout(() => setQueue((q) => ({ ...q, [bucket]: (q[bucket] || []).filter((r) => r.state === 'error') })), 2500)
  }

  async function addOne({ file, title, extra, status, keywords }){
    setError(''); setNotice('')
    await uploadMaterial({ path, documentType, file, title, extra, status, keywords })
    setNotice('Saved.')
    await reload()
  }

  async function toggleStatus(doc){
    const next = isPublished(doc) ? 'draft' : 'published'
    try{
      await setMaterialStatus(doc.id, next)
      setItems((list) => list.map((d) => d.id === doc.id ? { ...d, status: next } : d))
    }catch(e){ setError(e?.response?.data?.detail || 'Could not change status.') }
  }

  async function remove(doc){
    if(!window.confirm(`Delete "${doc.title}" from the app and database? This cannot be undone.`)) return
    try{
      await removeMaterial(doc.id)
      setItems((list) => list.filter((d) => d.id !== doc.id))
      setSelected((s) => { const n = new Set(s); n.delete(doc.id); return n })
    }catch(e){ setError(e?.response?.data?.detail || 'Could not delete document.') }
  }

  function toggleSelect(id){
    setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  function selectAll(ids, on){
    setSelected(on ? new Set(ids) : new Set())
  }

  async function bulkPublish(){
    const ids = [...selected]
    if(!ids.length) return
    const results = await Promise.allSettled(ids.map((id) => setMaterialStatus(id, 'published')))
    const failed = results.filter((r) => r.status === 'rejected').length
    setNotice(`${ids.length - failed} published${failed ? `, ${failed} failed` : ''}.`)
    setSelected(new Set())
    await reload()
  }

  async function bulkDelete(){
    const ids = [...selected]
    if(!ids.length) return
    if(!window.confirm(`Delete ${ids.length} selected document${ids.length > 1 ? 's' : ''}? This cannot be undone.`)) return
    const results = await Promise.allSettled(ids.map((id) => removeMaterial(id)))
    const failed = results.filter((r) => r.status === 'rejected').length
    setNotice(`${ids.length - failed} deleted${failed ? `, ${failed} failed` : ''}.`)
    setSelected(new Set())
    await reload()
  }

  return { items, loading, error, setError, notice, setNotice, queue, uploadFiles, addOne, toggleStatus, remove, selected, toggleSelect, selectAll, bulkPublish, bulkDelete, reload }
}
