import React from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon'
import { isPublished, formatBytes } from '../api/materials'

export function QueueList({ rows }){
  if(!rows || !rows.length) return null
  return (
    <div className="upload-queue" aria-live="polite">
      {rows.map((r, i) => (
        <div key={i} className={`q${r.state === 'error' ? ' err' : r.state === 'done' ? ' ok' : ''}`}>
          <span>{r.name}</span>
          <span>{r.state === 'error' ? r.msg : r.state === 'done' ? 'Uploaded' : r.state === 'uploading' ? 'Uploading...' : 'Waiting'}</span>
        </div>
      ))}
    </div>
  )
}

export function StatusToggle({ doc, onToggle }){
  const pub = isPublished(doc)
  return (
    <button type="button" className={`chip chip-toggle ${pub ? 'green' : 'amber'}`} onClick={() => onToggle(doc)} title={pub ? 'Published · click to move to draft' : 'Draft · click to publish'}>
      {pub ? 'Published' : 'Draft'}
    </button>
  )
}

export default function MaterialRow({ doc, m }){
  const href = doc.cloudinary_url || doc.pdf_url
  return (
    <div className="file-row">
      <input type="checkbox" checked={m.selected.has(doc.id)} onChange={() => m.toggleSelect(doc.id)} aria-label={`Select ${doc.title}`} />
      <Icon name="file" className="doc" size={16} />
      <div className="name">
        {href ? <a href={href} target="_blank" rel="noreferrer">{doc.title || 'Untitled'}</a> : <span>{doc.title || 'Untitled'}</span>}
        <small>{[formatBytes(doc.file_size), doc.academic_year].filter(Boolean).join(' · ')}</small>
      </div>
      <div className="row-actions">
        <StatusToggle doc={doc} onToggle={m.toggleStatus} />
        <Link className="icon-btn" to={`/documents/${doc.id}`} title="Edit details" aria-label="Edit details"><Icon name="edit" size={15} /></Link>
        <button type="button" className="icon-btn danger" onClick={() => m.remove(doc)} title="Delete" aria-label="Delete"><Icon name="trash" size={15} /></button>
      </div>
    </div>
  )
}
