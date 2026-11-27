import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import NewJobModal from '../components/NewJobModal';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import { formatDateTime, formatNumber, machineName, progressPercent } from '../lib/format';

function Stat({ title, value, note, icon }) {
  return (
    <article className="stat">
      <div className="stat-top">
        <span>{title}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </article>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showNewJob, setShowNewJob] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: overview } = await api.get('/jobs/dashboard/overview');
      setData(overview);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load overview');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const greeting =
    user?.role === 'Admin'
      ? 'Good Admin.'
      : user?.role === 'Designer'
        ? 'Good Designer.'
        : `Good ${user?.role || 'team'}.`;

  return (
    <Layout crumb="Overview">
      <div className="overview-page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Production pulse</p>
            <h1>{greeting}</h1>
            <p>Here&apos;s where the floor stands today.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setShowNewJob(true)}>
            ＋ New job
          </button>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <div className="stats">
          <Stat
            title="Active jobs"
            value={formatNumber(data?.kpis?.activeJobs)}
            note={`${formatNumber(data?.kpis?.activeJobs)} jobs in the queue`}
            icon="◷"
          />
          <Stat
            title="Good pieces"
            value={formatNumber(data?.kpis?.goodPieces)}
            note="Reported across all jobs"
            icon="✓"
          />
          <Stat
            title="Extra pieces"
            value={formatNumber(data?.kpis?.extraPieces)}
            note="Good prints beyond requested quantities"
            icon="＋"
          />
          <Stat
            title="Waste pieces"
            value={formatNumber(data?.kpis?.wastePieces)}
            note={`${data?.kpis?.wasteRate || 0}% of reported output`}
            icon="↗"
          />
          <Stat
            title="Waste rate"
            value={`${data?.kpis?.wasteRate || 0}%`}
            note="Waste ÷ (good + waste)"
            icon="◎"
          />
        </div>

        <div className="grid-2 overview-panels">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Jobs in motion</h2>
                <p>Recent production across your machines</p>
              </div>
              <Link to="/jobs" className="panel-link">
                All jobs →
              </Link>
            </div>
            <div className="panel-body job-list">
              {(data?.jobsInMotion || []).map((job) => {
                const pct = progressPercent(job.printedQty, job.requiredQty);
                return (
                  <div key={job._id} className="job-row">
                    <div>
                      <div className="job-title">{job.artworkName}</div>
                      <div className="job-sub">
                        {job.clientName} · {machineName(job.machineId)}
                      </div>
                    </div>
                    <div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="progress-label">{pct}% reported</div>
                    </div>
                    <div className="job-count">
                      {formatNumber(job.printedQty)}
                      <small>of {formatNumber(job.requiredQty)}</small>
                    </div>
                  </div>
                );
              })}
              {!data?.jobsInMotion?.length ? (
                <div className="empty">
                  <strong>No jobs yet</strong>
                  Create a job to see production here.
                </div>
              ) : null}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Latest updates</h2>
                <p>Recent operator entries</p>
              </div>
            </div>
            <div className="panel-body activity">
              {(data?.latestUpdates || []).map((update) => (
                <div key={update._id} className="activity-row">
                  <div className="activity-icon">✓</div>
                  <div className="activity-copy">
                    <b>
                      {update.note ||
                        `${update.userId?.name || 'Operator'} logged ${update.goodQty} good for ${
                          update.jobId?.artworkName || 'a job'
                        }`}
                    </b>
                    <small>{formatDateTime(update.date)}</small>
                  </div>
                </div>
              ))}
              {!data?.latestUpdates?.length ? (
                <div className="empty">
                  <strong>No updates yet</strong>
                  Operator entries will appear here.
                </div>
              ) : null}
            </div>
          </section>
        </div>
      </div>

      <NewJobModal open={showNewJob} onClose={() => setShowNewJob(false)} onCreated={load} />
    </Layout>
  );
}
