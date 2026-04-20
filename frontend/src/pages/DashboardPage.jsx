import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

function RecBadge({ rec }) {
  const map = { 'Strong Buy': 'badge-green', 'Hold': 'badge-yellow', 'Pass': 'badge-red' };
  return <span className={`badge ${map[rec] || 'badge-gray'}`}>{rec || '—'}</span>;
}

function ScoreDisplay({ score }) {
  if (score == null) return <span style={{ color: 'var(--text-3)' }}>—</span>;
  const color = score >= 75 ? 'var(--green)' : score >= 50 ? 'var(--yellow)' : 'var(--red)';
  return (
    <div className="score-display">
      <span className="score-num" style={{ color }}>{score}</span>
      <div className="score-bar-bg">
        <div className="score-bar-fill" style={{ width: `${score}%`, background: color }} />
      </div>
    </div>
  );
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function DashboardPage() {
  const [analyses, setAnalyses]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [page, setPage]           = useState(1);
  const [pagination, setPagination] = useState({});
  const [downloading, setDownloading] = useState(null);
  const { user, logout } = useAuth();

  const fetchHistory = async (p = 1) => {
    setLoading(true);
    try {
      const res = await api.get(`/history?page=${p}&limit=10`);
      setAnalyses(res.data.analyses);
      setPagination(res.data.pagination);
    } catch {
      setError('Failed to load analysis history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchHistory(page); }, [page]);

  const handleDownload = async (reportId) => {
    setDownloading(reportId);
    try {
      const res = await api.get(`/report/${reportId}`);
      window.open(res.data.download_url, '_blank');
    } catch {
      setError('Failed to get download link. Please try again.');
    } finally {
      setDownloading(null);
    }
  };

  const strongBuy = analyses.filter(a => a.recommendation === 'Strong Buy').length;
  const hold      = analyses.filter(a => a.recommendation === 'Hold').length;
  const pass      = analyses.filter(a => a.recommendation === 'Pass').length;
  const avgScore  = analyses.length
    ? Math.round(analyses.reduce((s, a) => s + (a.overall_score || 0), 0) / analyses.length)
    : null;

  return (
    <div className="app-shell">
      <nav className="navbar">
        <div className="navbar-brand">
          <div className="brand-icon">📊</div>
          Thesis<span className="brand-accent">AI</span>
        </div>
        <div className="navbar-actions">
          <Link className="nav-link active" to="/dashboard">Dashboard</Link>
          <Link className="nav-link" to="/upload">New Analysis</Link>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
        </div>
      </nav>

      <main className="page-content">

        {/* ── HEADER ── */}
        <div className="page-header animate-up">
          <div>
            <h1 className="page-title">Analysis Dashboard</h1>
            <p className="page-subtitle">
              {pagination.total != null
                ? `${pagination.total} pitch deck${pagination.total !== 1 ? 's' : ''} analyzed`
                : 'Your investment thesis history'}
            </p>
          </div>
          <Link className="btn btn-primary" to="/upload">
            + New Analysis
          </Link>
        </div>

        {/* ── STATS (only show if there's data) ── */}
        {!loading && analyses.length > 0 && (
          <div className="stat-cards animate-up animate-up-1">
            <div className="stat-card green">
              <div className="stat-value green">{strongBuy}</div>
              <div className="stat-label">Strong Buy</div>
            </div>
            <div className="stat-card yellow">
              <div className="stat-value yellow">{hold}</div>
              <div className="stat-label">Hold</div>
            </div>
            <div className="stat-card red">
              <div className="stat-value red">{pass}</div>
              <div className="stat-label">Pass</div>
            </div>
          </div>
        )}

        {/* ── ALERT ── */}
        {error && (
          <div className="alert alert-error animate-up" style={{ marginTop: 20 }}>
            <span className="alert-icon">⚠</span>
            <span>{error}</span>
          </div>
        )}

        {/* ── TABLE ── */}
        <div style={{ marginTop: analyses.length > 0 ? 28 : 0 }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
              <div className="processing-spinner" style={{ width: 40, height: 40 }} />
            </div>

          ) : analyses.length === 0 ? (
            <div className="empty-state animate-up animate-up-1">
              <div className="empty-icon">📊</div>
              <h3>No analyses yet</h3>
              <p>Upload your first pitch deck to generate an AI-powered investment thesis</p>
              <Link className="btn btn-primary btn-lg" to="/upload">
                ✦ Analyze a Pitch Deck
              </Link>
            </div>

          ) : (
            <div className="animate-up animate-up-2">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Startup</th>
                      <th>Score</th>
                      <th>Recommendation</th>
                      <th>Confidence</th>
                      <th>Date</th>
                      <th>Report</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyses.map((a) => (
                      <tr key={a.report_id}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text)', fontSize: 14 }}>
                            {a.startup_name || a.original_filename}
                          </div>
                          {a.slide_count && (
                            <div style={{ fontSize: 11, color: 'var(--text-3)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
                              {a.slide_count} slides
                            </div>
                          )}
                        </td>
                        <td><ScoreDisplay score={a.overall_score} /></td>
                        <td><RecBadge rec={a.recommendation} /></td>
                        <td>
                          {a.confidence_score != null
                            ? <span style={{ fontSize: 13, fontFamily: 'var(--font-mono)', color: 'var(--text-2)' }}>
                                {a.confidence_score}%
                              </span>
                            : <span style={{ color: 'var(--text-3)' }}>—</span>
                          }
                        </td>
                        <td style={{ fontSize: 13, color: 'var(--text-3)' }}>
                          {formatDate(a.generated_at)}
                        </td>
                        <td>
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => handleDownload(a.report_id)}
                            disabled={downloading === a.report_id}
                          >
                            {downloading === a.report_id
                              ? <span className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                              : '↓ PDF'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ── PAGINATION ── */}
              {pagination.total_pages > 1 && (
                <div className="pagination">
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    ← Prev
                  </button>
                  <span className="pagination-info">
                    {page} / {pagination.total_pages}
                  </span>
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => setPage(p => Math.min(pagination.total_pages, p + 1))}
                    disabled={page === pagination.total_pages}
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

      </main>
    </div>
  );
}
