import React, { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'

export default function MainLayout(){
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('eb_sidebar_collapsed') === '1')

  useEffect(() => {
    localStorage.setItem('eb_sidebar_collapsed', collapsed ? '1' : '0')
  }, [collapsed])

  return (
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className="main-content">
        <Topbar />
        <div className="content-area">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
