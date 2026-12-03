import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { setAuthToken } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import Icon from '../../components/Icon'

const REMEMBER_KEY = 'eb_saved_admin_userid'

export default function LoginPage(){
  const navigate = useNavigate()
  const { login } = useAuth()
  const [userId, setUserId] = useState(() => localStorage.getItem(REMEMBER_KEY) || '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(() => Boolean(localStorage.getItem(REMEMBER_KEY)))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [info, setInfo] = useState(null)

  async function handleSubmit(e){
    e.preventDefault()
    setError(null)
    setInfo(null)
    const cleanId = userId.trim().toUpperCase()
    if(!cleanId){ setError('Enter your admin User ID (e.g. AY07FU).'); return }
    if(!password){ setError('Enter your security password.'); return }

    setLoading(true)
    try{
      const res = await api.post('/auth/login', { user_id: cleanId, password }, { skipAuthRedirect: true })
      const token = res?.data?.access_token
      if(!token) throw new Error('No access token returned by the server.')
      if(remember) localStorage.setItem(REMEMBER_KEY, cleanId)
      else localStorage.removeItem(REMEMBER_KEY)
      login(token)
      setAuthToken(token)
      navigate('/dashboard')
    }catch(err){
      const status = err?.response?.status
      if(status === 401 || status === 403) setError('Invalid User ID or password.')
      else if(!err?.response) setError('Could not reach the ExamBuddy server. Check your connection and try again.')
      else setError(err?.response?.data?.detail || err.message || 'Login failed.')
    }finally{ setLoading(false) }
  }

  return (
    <div className="login-screen">
      <div className="login-shell">
        <section className="login-brand-panel">
          <div className="login-logo-tile"><img className="login-logo" src="/logo.png" alt="ExamBuddy" /></div>
          <h2 className="brand-tagline">The ultimate study &amp; exam companion.</h2>
          <p className="brand-copy">Strict Secure Login Panel. Reserved for Core Admins and Approved Team Members.</p>
          <div className="auth-notice">
            <span className="lock"><Icon name="lock" size={18} /></span>
            <div>
              <strong>Auth Validation notice</strong>
              <p>Authentication requires alphanumeric User IDs (e.g. AY07FU). Limited to authorized Core and Membership roles only.</p>
            </div>
          </div>
          <div className="brand-blob" aria-hidden="true" />
        </section>

        <form className="login-form-panel" onSubmit={handleSubmit} noValidate>
          <div className="login-heading">
            <span className="eyebrow">ExamBuddy admin workspace</span>
            <h1>Secure Login</h1>
            <p>Enter credentials to gain dashboard access.</p>
          </div>
          {error && <div className="error login-error" role="alert">{error}</div>}
          {info && <div className="success-banner" role="status">{info}</div>}

          <label className="login-field">
            <span>User ID <em className="field-hint">Format: YYDXXX (6-char)</em></span>
            <div className="input-wrap">
              <span className="field-icon" aria-hidden="true"><Icon name="user" size={18} /></span>
              <input value={userId} onChange={(e) => setUserId(e.target.value.toUpperCase())} placeholder="AY07FU" autoComplete="username" maxLength={20} autoFocus />
            </div>
          </label>
          <label className="login-field">
            <span>Security Password <button type="button" className="field-hint link" onClick={() => setInfo('Admin IDs and passwords are issued by the core team. Ask a core admin if you need access.')}>Help / Test info?</button></span>
            <div className="input-wrap">
              <span className="field-icon key" aria-hidden="true"><Icon name="key" size={18} /></span>
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
              <button type="button" className="reveal-btn" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
          </label>

          <div className="login-options">
            <label className="remember-option"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> <span>Remember me</span></label>
            <button className="text-button" type="button" onClick={() => setInfo('Forgot your password? Contact a core admin to reset it.')}>Forgot access?</button>
          </div>
          <button className="login-submit" disabled={loading}>{loading ? 'Verifying...' : <><span>Request Dashboard Access</span><Icon name="arrowRight" size={18} /></>}</button>
          <p className="login-note">*Core-approved administrators and access partners only. Unauthorized entry attempts are strictly logged for accountability.</p>
        </form>
      </div>
    </div>
  )
}
