export function timeAgo(value){
  if(!value) return '—'
  const d = new Date(value)
  if(Number.isNaN(d.getTime())) return '—'
  const s = Math.round((Date.now() - d.getTime()) / 1000)
  if(s < 60) return 'Just now'
  if(s < 3600) return `${Math.floor(s / 60)} min${s < 120 ? '' : 's'} ago`
  if(s < 86400) return `${Math.floor(s / 3600)} hr${s < 7200 ? '' : 's'} ago`
  if(s < 172800) return 'Yesterday'
  if(s < 7 * 86400) return `${Math.floor(s / 86400)} days ago`
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

export function initials(name = ''){
  return name.replace(/[^A-Za-z0-9 ]/g, ' ').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'
}
