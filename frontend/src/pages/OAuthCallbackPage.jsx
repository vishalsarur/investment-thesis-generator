import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function OAuthCallbackPage() {
  const [params] = useSearchParams();
  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const token = params.get('token');
    const error = params.get('error');

    if (error || !token) {
      navigate('/login?error=oauth_failed');
      return;
    }

    // Decode user info from JWT payload (no verification needed client-side)
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      login(token, { id: payload.userId });
      navigate('/dashboard');
    } catch {
      navigate('/login?error=oauth_failed');
    }
  }, []);

  return (
    <div className="loading-screen">
      <div style={{ textAlign: 'center' }}>
        <div className="spinner" style={{ margin: '0 auto 16px' }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Completing sign-in…</p>
      </div>
    </div>
  );
}
