import React, { useRef, useState } from 'react'
import Icon from './Icon'

const DEFAULT_ACCEPT = '.pdf,application/pdf,image/png,image/jpeg,image/webp'
const MAX_MB = 20

// Drag-and-drop (or click to browse) file target that accepts many files at once.
export default function DropZone({ label, hint = `Browse files · PDF up to ${MAX_MB} MB`, onFiles, busy = false, large = false, accept = DEFAULT_ACCEPT, maxMb = MAX_MB }){
  const inputRef = useRef(null)
  const [over, setOver] = useState(false)
  const [rejected, setRejected] = useState('')

  function handle(fileList){
    const files = Array.from(fileList || [])
    if(!files.length) return
    const tooBig = files.filter((f) => f.size > maxMb * 1024 * 1024)
    const ok = files.filter((f) => f.size <= maxMb * 1024 * 1024)
    setRejected(tooBig.length ? `${tooBig.length} file${tooBig.length > 1 ? 's' : ''} skipped (over ${maxMb} MB).` : '')
    if(ok.length) onFiles(ok)
  }

  return (
    <>
      <div
        className={`dropzone${over ? ' over' : ''}${busy ? ' busy' : ''}${large ? ' large' : ''}`}
        role="button"
        tabIndex={0}
        aria-disabled={busy}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(e) => { if((e.key === 'Enter' || e.key === ' ') && !busy){ e.preventDefault(); inputRef.current?.click() } }}
        onDragOver={(e) => { e.preventDefault(); if(!busy) setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if(!busy) handle(e.dataTransfer.files) }}
      >
        <span className="row"><Icon name="upload" size={large ? 22 : 16} /> {busy ? 'Uploading...' : label}</span>
        <small>{hint}</small>
        <input ref={inputRef} type="file" multiple accept={accept} hidden onChange={(e) => { handle(e.target.files); e.target.value = '' }} />
      </div>
      {rejected && <div className="upload-queue"><div className="q err">{rejected}</div></div>}
    </>
  )
}
