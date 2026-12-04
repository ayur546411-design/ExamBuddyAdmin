import api from './client'

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }

export function listBanners(){
  return api.get('/banners/')
}

export function createBanner(formData){
  return api.post('/banners/', formData, multipart)
}

export function updateBanner(id, formData){
  return api.put(`/banners/${id}`, formData, multipart)
}

export function reorderBanners(ids){
  return api.post('/banners/reorder', { ids })
}

export function deleteBanner(id){
  return api.delete(`/banners/${id}`)
}
