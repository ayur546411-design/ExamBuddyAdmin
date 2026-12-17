import React from 'react'
import { NavLink } from 'react-router-dom'
import Icon from './Icon'
import { useAuth } from '../context/AuthContext'

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/documents', label: 'Documents', icon: 'documents', end: true },
  { to: '/syllabus', label: 'Syllabus Manager', icon: 'syllabus' },
  { to: '/notes', label: 'Notes Manager', icon: 'notes' },
  { to: '/subjects', label: 'Subjects', icon: 'subjects', end: true },
  { to: '/subjects/departments/new', label: 'Name Department', icon: 'building' },
  { to: '/pyqs', label: 'PYQ Manager', icon: 'folder' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
  { to: '/exam-timetable', label: 'Exam Timetable', icon: 'clock' },
  { to: '/elective-hub', label: 'Elective Hub', icon: 'layers' },
  { to: '/banners', label: 'Home Banners', icon: 'image' },
  { to: '/users', label: 'Users', icon: 'users' },
  { to: '/requests', label: 'Requests', icon: 'inbox' },
  { to: '/feedback', label: 'Feedback', icon: 'feedback' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

const toolLinks = [
  { to: '/processing', label: 'Processing', icon: 'cpu' },
  { to: '/errors', label: 'Errors', icon: 'alert' },
  { to: '/audit', label: 'Audit Log', icon: 'activity' },
]

function readAdminName(token){
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.full_name || payload.name || payload.user_id || null
  } catch {
    return null
  }
}

function NavItem({ link, collapsed }){
  return (
    <NavLink to={link.to} end={link.end} title={collapsed ? link.label : undefined} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
      <Icon name={link.icon} />
      <span className="nav-label">{link.label}</span>
    </NavLink>
  )
}

export default function Sidebar({ collapsed, onToggle }){
  const { token } = useAuth()
  const adminName = (token && readAdminName(token)) || 'Administrator'
  const initials = adminName.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'AD'

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}`}>
      <div className="sidebar-brand">
        <div className="brand-text"><span>ExamBuddy</span><small>Admin</small></div>
        <button type="button" className="sidebar-toggle" onClick={onToggle} aria-label={collapsed ? 'Expand side menu' : 'Collapse side menu'} aria-expanded={!collapsed}>
          <Icon name="menu" size={20} />
        </button>
      </div>
      <nav className="sidebar-nav" aria-label="Main">
        {links.map((link) => <NavItem key={link.to} link={link} collapsed={collapsed} />)}
        <div className="sidebar-section-label">Tools</div>
        {toolLinks.map((link) => <NavItem key={link.to} link={link} collapsed={collapsed} />)}
      </nav>
      <div className="sidebar-footer">
        <NavItem link={{ to: '/announcements', label: 'Announcement', icon: 'bell' }} collapsed={collapsed} />
        <div className="sidebar-profile" title={collapsed ? adminName : undefined}>
          <span className="avatar">{initials}</span>
          <div className="nav-label"><strong>{adminName}</strong><small>Super admin</small></div>
        </div>
      </div>
    </aside>
  )
}
