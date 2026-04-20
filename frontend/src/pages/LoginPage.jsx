import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5000';

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '', name: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload  = mode === 'login'
        ? { email: form.email, password: form.password }
        : { email: form.email, password: form.password, name: form.name };

      const res = await api.post(endpoint, payload);
      login(res.data.token, res.data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = (provider) => {
    window.location.href = `${API_BASE}/auth/oauth/${provider}`;
  };

  return (
    <div className="auth-page">

      {/* ── Left decorative panel ── */}
      <div className="auth-panel-left">
        <div className="auth-hero-badge">
          <span>✦</span> AI-Powered Analysis
        </div>

        <h1 className="auth-hero-title">
          Turn pitch decks<br />into <em>investment</em><br />intelligence
        </h1>

        <p className="auth-hero-desc">
          Upload any startup pitch deck and get a comprehensive investment thesis
          with scores, feedback, and a downloadable PDF report — in minutes.
        </p>

        <div className="auth-stats">
          <div>
            <div className="auth-stat-value">9</div>
            <div className="auth-stat-label">Categories scored</div>
          </div>
          <div>
            <div className="auth-stat-value">&lt;5m</div>
            <div className="auth-stat-label">Analysis time</div>
          </div>
          <div>
            <div className="auth-stat-value">PDF</div>
            <div className="auth-stat-label">Report generated</div>
          </div>
        </div>

        {/* Decorative card */}
        <div style={{
          marginTop: 48,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}>
          {[
            { label: 'Market Opportunity', score: 8, color: 'var(--green)' },
            { label: 'Business Model',     score: 7, color: 'var(--green)' },
            { label: 'Team',               score: 6, color: 'var(--yellow)' },
          ].map(item => (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 12, color: 'var(--text-3)', width: 140, flexShrink: 0 }}>{item.label}</span>
              <div style={{ flex: 1, height: 5, background: 'var(--surface-3)', borderRadius: 99, overflow: 'hidden' }}>
                <div style={{ width: `${item.score * 10}%`, height: '100%', background: item.color, borderRadius: 99 }} />
              </div>
              <span style={{ fontSize: 12, color: item.color, fontFamily: 'var(--font-mono)', width: 28, textAlign: 'right' }}>{item.score}/10</span>
            </div>
          ))}
          <div style={{ marginTop: 4, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Overall Score</span>
            <span style={{ fontSize: 15, fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--gold)' }}>72 / 100</span>
          </div>
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div className="auth-panel-right">
        <div className="auth-form-wrap animate-up">

          <h2 className="auth-form-title">
            {mode === 'login' ? 'Welcome back' : 'Create account'}
          </h2>
          <p className="auth-form-subtitle">
            {mode === 'login'
              ? 'Sign in to access your investment analyses'
              : 'Start analyzing pitch decks in minutes'}
          </p>

          {/* OAuth */}
          <button className="btn-oauth" onClick={() => handleOAuth('google')}>
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </button>

          <button className="btn-oauth" onClick={() => handleOAuth('linkedin')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#0A66C2">
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
            </svg>
            Continue with LinkedIn
          </button>

          <div className="auth-divider">or continue with email</div>

          {error && (
            <div className="alert alert-error">
              <span className="alert-icon">⚠</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="form-group animate-up">
                <label className="form-label">Full Name</label>
                <input
                  className="form-input" name="name" type="text"
                  placeholder="Jane Smith" value={form.name}
                  onChange={handleChange} required autoComplete="name"
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                className="form-input" name="email" type="email"
                placeholder="you@company.com" value={form.email}
                onChange={handleChange} required autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                className="form-input" name="password" type="password"
                placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••••'}
                value={form.password} onChange={handleChange}
                required minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>

            <button
              className="btn btn-primary btn-full btn-lg"
              type="submit"
              disabled={loading}
              style={{ marginTop: 8 }}
            >
              {loading
                ? <><span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Processing…</>
                : mode === 'login' ? 'Sign In →' : 'Create Account →'}
            </button>
          </form>

          <div className="auth-switch">
            {mode === 'login' ? (
              <>Don't have an account?{' '}
                <button className="btn btn-ghost btn-sm" onClick={() => setMode('register')} style={{ padding: '2px 6px', color: 'var(--gold)' }}>
                  Sign up free
                </button>
              </>
            ) : (
              <>Already have an account?{' '}
                <button className="btn btn-ghost btn-sm" onClick={() => setMode('login')} style={{ padding: '2px 6px', color: 'var(--gold)' }}>
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
