import { useState, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

const STEPS = [
  { id: 'uploading',  label: 'Upload'   },
  { id: 'extracting',label: 'Extract'  },
  { id: 'analyzing', label: 'Analyze'  },
  { id: 'generating',label: 'Generate' },
  { id: 'completed', label: 'Done'     },
];

const STEP_INDEX = STEPS.reduce((acc, s, i) => ({ ...acc, [s.id]: i }), {});

const STATUS_MESSAGES = {
  uploading:  'Uploading your pitch deck…',
  extracting: 'Extracting slide content & running OCR…',
  analyzing:  'AI is analyzing all 9 investment categories…',
  generating: 'Generating your PDF report…',
  completed:  'Report ready!',
};

function formatBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / (1024 * 1024)).toFixed(1) + ' MB';
}

function RecBadge({ rec }) {
  const map = { 'Strong Buy': 'badge-green', 'Hold': 'badge-yellow', 'Pass': 'badge-red' };
  return <span className={`badge ${map[rec] || 'badge-gray'}`}>{rec}</span>;
}

export default function UploadPage() {
  const [file, setFile]           = useState(null);
  const [error, setError]         = useState('');
  const [status, setStatus]       = useState('idle');
  const [currentStep, setCurrentStep] = useState(-1);
  const [reportData, setReportData]   = useState(null);
  const pollRef = useRef(null);
  const { logout } = useAuth();
  const navigate = useNavigate();

  const onDrop = useCallback((accepted, rejected) => {
    setError('');
    if (rejected.length > 0) {
      const code = rejected[0].errors[0]?.code;
      setError(code === 'file-too-large' ? 'File exceeds the 50 MB limit.' : 'Only .ppt and .pptx files are accepted.');
      return;
    }
    if (accepted.length > 0) setFile(accepted[0]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.ms-powerpoint': ['.ppt'],
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
    },
    maxSize: 50 * 1024 * 1024,
    multiple: false,
  });

  const pollStatus = (id) => {
    pollRef.current = setInterval(async () => {
      try {
        const res = await api.get(`/upload/${id}/status`);
        const s   = res.data.status;
        setCurrentStep(STEP_INDEX[s] ?? (s === 'completed' ? 4 : currentStep));

        if (s === 'completed' && res.data.report_id) {
          clearInterval(pollRef.current);
          setStatus('done');
          setReportData(res.data);
        } else if (s === 'failed') {
          clearInterval(pollRef.current);
          setStatus('failed');
          setError(res.data.error_message || 'Processing failed. Please try again.');
        }
      } catch {
        clearInterval(pollRef.current);
        setStatus('failed');
        setError('Connection lost. Please check your network and try again.');
      }
    }, 3000);
  };

  const handleAnalyze = async () => {
    if (!file) return;
    setError('');
    setStatus('uploading');
    setCurrentStep(0);

    const fd = new FormData();
    fd.append('file', file);

    try {
      const res = await api.post('/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setStatus('processing');
      pollStatus(res.data.upload_id);
    } catch (err) {
      setStatus('failed');
      setError(err.response?.data?.error || 'Upload failed. Please try again.');
      setCurrentStep(-1);
    }
  };

  const handleReset = () => {
    clearInterval(pollRef.current);
    setFile(null); setError(''); setStatus('idle');
    setCurrentStep(-1); setReportData(null);
  };

  const handleDownload = async () => {
    try {
      const res = await api.get(`/report/${reportData.report_id}`);
      window.open(res.data.download_url, '_blank');
    } catch {
      setError('Failed to get download link. Please try again.');
    }
  };

  const isProcessing = status === 'uploading' || status === 'processing';
  const trackFill = currentStep < 0 ? 0 : (currentStep / (STEPS.length - 1)) * 100;

  return (
    <div className="app-shell">
      <nav className="navbar">
        <div className="navbar-brand">
          <div className="brand-icon">📊</div>
          Thesis<span className="brand-accent">AI</span>
        </div>
        <div className="navbar-actions">
          <Link className="nav-link" to="/dashboard">Dashboard</Link>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
        </div>
      </nav>

      <main className="page-content">
        <div style={{ maxWidth: 660, margin: '0 auto' }}>

          <div className="page-header animate-up">
            <div>
              <h1 className="page-title">Analyze Pitch Deck</h1>
              <p className="page-subtitle">Upload a PPTX file and get a full AI investment thesis report</p>
            </div>
          </div>

          {error && (
            <div className="alert alert-error animate-up">
              <span className="alert-icon">⚠</span>
              <span>{error}</span>
            </div>
          )}

          {/* ── SUCCESS STATE ── */}
          {status === 'done' && reportData ? (
            <div className="card card-glow animate-up">
              <div className="success-card">
                <div className="success-icon">✓</div>
                <h2 className="success-title">Your Report is Ready</h2>
                <div className="success-meta">
                  <span style={{ color: 'var(--text-2)' }}>{reportData.startup_name}</span>
                  <span style={{ color: 'var(--surface-3)' }}>·</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>
                    {reportData.overall_score}/100
                  </span>
                  <span style={{ color: 'var(--surface-3)' }}>·</span>
                  <RecBadge rec={reportData.recommendation} />
                </div>
                <div className="success-actions">
                  <button className="btn btn-primary btn-lg" onClick={handleDownload}>
                    ↓ Download PDF Report
                  </button>
                  <Link className="btn btn-outline" to="/dashboard">View Dashboard</Link>
                  <button className="btn btn-ghost btn-sm" onClick={handleReset}>Analyze Another</button>
                </div>
              </div>
            </div>

          ) : (
            <div className="card animate-up animate-up-1">

              {/* ── DROPZONE ── */}
              {!file && !isProcessing && (
                <div {...getRootProps()} className={`upload-zone ${isDragActive ? 'drag-active' : ''}`}>
                  <input {...getInputProps()} />
                  <div className="upload-icon-wrap">📂</div>
                  <h3>Drop your pitch deck here</h3>
                  <p>or <span className="upload-browse">click to browse</span> — .ppt / .pptx, max 50 MB</p>
                  {isDragActive && <div className="drag-overlay">Release to upload</div>}
                </div>
              )}

              {/* ── FILE SELECTED ── */}
              {file && !isProcessing && (
                <>
                  <div className="upload-zone" style={{ padding: '28px 24px', cursor: 'default' }}>
                    <div className="upload-icon-wrap" style={{ background: 'var(--gold-glow)', borderColor: 'rgba(240,165,0,0.3)' }}>
                      📊
                    </div>
                    <h3 style={{ fontSize: 16 }}>File selected</h3>
                    <p style={{ color: 'var(--text-2)' }}>{file.name}</p>
                    <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-3)', marginTop: 4 }}>
                      {formatBytes(file.size)}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                    <button
                      className="btn btn-primary btn-full btn-lg"
                      onClick={handleAnalyze}
                    >
                      ✦ Analyze Pitch Deck
                    </button>
                    <button
                      className="btn btn-outline"
                      onClick={() => setFile(null)}
                      style={{ flexShrink: 0 }}
                    >
                      Change
                    </button>
                  </div>
                </>
              )}

              {/* ── PROCESSING ── */}
              {isProcessing && (
                <div className="processing-card">
                  <div className="processing-spinner" />
                  <p className="processing-title">
                    {STATUS_MESSAGES[STEPS[currentStep]?.id] || 'Processing…'}
                  </p>
                  <p className="processing-note" style={{ marginBottom: 32 }}>
                    This takes 2–5 minutes. Please keep this tab open.
                  </p>

                  {/* Steps */}
                  <div className="progress-steps">
                    <div className="progress-track">
                      <div className="progress-track-fill" style={{ width: `${trackFill}%` }} />
                    </div>
                    {STEPS.map((step, i) => {
                      const isDone   = i < currentStep;
                      const isActive = i === currentStep;
                      return (
                        <div key={step.id} className="step">
                          <div className={`step-dot ${isDone ? 'done' : isActive ? 'active' : ''}`}>
                            {isDone ? '✓' : i + 1}
                          </div>
                          <div className={`step-label ${isDone ? 'done' : isActive ? 'active' : ''}`}>
                            {step.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p style={{ fontSize: 12, color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                    step {Math.max(1, currentStep + 1)} / {STEPS.length}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── REQUIREMENTS ── */}
          {status === 'idle' && (
            <div className="card card-sm animate-up animate-up-2" style={{ marginTop: 16 }}>
              <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', letterSpacing: '0.8px', textTransform: 'uppercase', marginBottom: 14 }}>
                File Requirements
              </p>
              <div className="requirements-grid">
                {[
                  { icon: '✓', text: '.ppt or .pptx format only' },
                  { icon: '✓', text: 'Maximum file size: 50 MB' },
                  { icon: '✓', text: 'Between 5 and 20 slides' },
                  { icon: '✓', text: 'At least 3 recognized slide types' },
                  { icon: '✗', text: 'No password-protected files' },
                  { icon: '✗', text: 'No embedded videos' },
                ].map((r, i) => (
                  <div key={i} className="req-item">
                    <span className="req-icon" style={{ color: r.icon === '✓' ? 'var(--green)' : 'var(--red)' }}>{r.icon}</span>
                    <span>{r.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── ANALYSIS INFO ── */}
          {file && !isProcessing && status !== 'done' && (
            <div className="info-box animate-up animate-up-2" style={{ marginTop: 16 }}>
              <strong>What happens next:</strong> The AI will evaluate 9 investment categories —
              Problem Statement, Solution, Market Opportunity, Business Model, Competitive Landscape,
              Team, Traction, Financials, and Presentation — and generate a scored PDF report.
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
