import React from 'react'
import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
import LoginPage from './pages/auth/LoginPage'
import DashboardPage from './pages/dashboard/DashboardPage'
import DocumentsPage from './pages/documents/DocumentsPage'
import UploadPage from './pages/documents/UploadPage'
import DocumentDetailPage from './pages/documents/DocumentDetailPage'
import ProcessingPage from './pages/processing/ProcessingPage'
import ErrorsPage from './pages/errors/ErrorsPage'
import AuditPage from './pages/audit/AuditPage'
import SubjectsPage from './pages/subjects/SubjectsPage'
import DepartmentListPage from './pages/subjects/DepartmentListPage'
import DepartmentWorkspacePage from './pages/subjects/DepartmentWorkspacePage'
import DepartmentCreatePage from './pages/subjects/DepartmentCreatePage'
import SubjectEditorPage from './pages/subjects/SubjectEditorPage'
import SubjectDetailPage from './pages/subjects/SubjectDetailPage'
import PyqsPage from './pages/documents/PyqsPage'
import PyqManagerPage from './pages/materials/PyqManagerPage'
import MaterialManagerPage from './pages/materials/MaterialManagerPage'
import NoticeBroadcastPage from './pages/notice/NoticeBroadcastPage'
import HomeBannersPage from './pages/banners/HomeBannersPage'
import CalendarPage from './pages/calendar/CalendarPage'
import ExamTimetablePage from './pages/examTimetable/ExamTimetablePage'
import UsersPage from './pages/users/UsersPage'
import FeedbackPage from './pages/feedback/FeedbackPage'
import ContentRequestsPage from './pages/requests/ContentRequestsPage'
import ElectiveHubPage from './pages/electiveHub/ElectiveHubPage'
import SettingsPage from './pages/settings/SettingsPage'
import MainLayout from './layouts/MainLayout'
import { AuthProvider, useAuth } from './context/AuthContext'

function PrivateRoute({ children }){
  const { token } = useAuth()
  if(!token) return <Navigate to="/login" replace />
  return children
}

function ProtectedLayout(){
  return (
    <PrivateRoute>
      <MainLayout />
    </PrivateRoute>
  )
}

export default function App(){
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/documents/upload" element={<UploadPage />} />
          <Route path="/documents/:id" element={<DocumentDetailPage />} />
          <Route path="/processing" element={<ProcessingPage />} />
          <Route path="/errors" element={<ErrorsPage />} />
          <Route path="/audit" element={<AuditPage />} />
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/subjects/departments/new" element={<DepartmentCreatePage />} />
          <Route path="/subjects/departments/:departmentId" element={<DepartmentWorkspacePage />} />
          <Route path="/subjects/editor/:id" element={<SubjectEditorPage />} />
          <Route path="/subjects/:id" element={<SubjectDetailPage />} />
          <Route path="/subjects/legacy" element={<SubjectsPage />} />
          <Route path="/pyqs" element={<PyqManagerPage />} />
          <Route path="/pyqs/classic" element={<PyqsPage />} />
          <Route path="/syllabus" element={<MaterialManagerPage key="syllabus" kind="syllabus" />} />
          <Route path="/notes" element={<MaterialManagerPage key="note" kind="note" />} />
          <Route path="/announcements" element={<NoticeBroadcastPage />} />
          <Route path="/banners" element={<HomeBannersPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/exam-timetable" element={<ExamTimetablePage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/feedback" element={<FeedbackPage />} />
          <Route path="/requests" element={<ContentRequestsPage />} />
          <Route path="/elective-hub" element={<ElectiveHubPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  )
}
