import { useEffect, useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import Layout from '../../components/Layout';
import TablePagination from '../../components/TablePagination';
import { useToast } from '../../context/ToastContext';
import usePagination from '../../hooks/usePagination';
import api from '../../lib/api';
import { formatCurrency, formatNumber } from '../../lib/format';

const money = (n) => formatCurrency(n);
const PAGE_SIZE = 5;
const ICON_SIZE = 14;

export default function Costing() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [usageModal, setUsageModal] = useState(null);
  const [usageForm, setUsageForm] = useState({});
  const [usageError, setUsageError] = useState('');
  const [unlocked, setUnlocked] = useState({});
  const [draftRates, setDraftRates] = useState({});
  const [inkSearch, setInkSearch] = useState('');

  const load = async () => {
    const { data: costing } = await api.get('/costing');
    setData(costing);
    const drafts = {};
    (costing.machine_inks || []).forEach((machine) => {
      drafts[String(machine.id)] = Object.fromEntries(
        (machine.channels || []).map((ch) => [ch.name, Number(ch.rate_per_unit) || 0])
      );
    });
    setDraftRates(drafts);
    setUnlocked({});
  };

  useEffect(() => {
    load().catch((err) => {
      const message = err.response?.data?.message || 'Failed to load costing';
      setError(message);
      showToast(message, true);
    });
  }, []);

  const machines = data?.machine_inks || [];
  const jobs = data?.jobs || [];
  const totals = data?.totals || {};

  const machineById = useMemo(
    () => Object.fromEntries(machines.map((m) => [String(m.id), m])),
    [machines]
  );

  const filteredInkJobs = useMemo(() => {
    const q = inkSearch.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((job) => {
      const haystack = [job.title, job.artwork_name, job.machine]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [jobs, inkSearch]);

  const inkPage = usePagination(filteredInkJobs, PAGE_SIZE);
  const materialPage = usePagination(jobs, PAGE_SIZE);

  useEffect(() => {
    inkPage.setPage(1);
  }, [inkSearch, inkPage.setPage]);

  const unlockRates = (machineId) => {
    setUnlocked((prev) => ({ ...prev, [machineId]: true }));
  };

  const saveRates = async (e, machineId) => {
    e.preventDefault();
    try {
      await api.post('/costing/machine-rates', {
        machine_id: machineId,
        rates: draftRates[machineId] || {},
      });
      showToast('Machine ink rates updated.');
      await load();
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to save rates';
      setError(message);
      showToast(message, true);
    }
  };

  const openUsage = (job) => {
    const machine = machineById[String(job.machine_id)];
    const channels = (machine?.channels || []).filter((ch) => ch.name);
    const usage = job.ink_usage_per_piece || {};
    const next = {};
    channels.forEach((ch) => {
      next[ch.name] = Number(usage[ch.name] || 0);
    });
    setUsageForm(next);
    setUsageError('');
    setUsageModal({ job, channels });
  };

  const saveUsage = async (e) => {
    e.preventDefault();
    setUsageError('');
    try {
      await api.post('/costing/file-ink-usage', {
        job_id: usageModal.job.id,
        usage: usageForm,
      });
      setUsageModal(null);
      showToast(`${usageModal.job.title || 'Job'} ink usage updated.`);
      await load();
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to set usage';
      setUsageError(message);
      showToast(message, true);
    }
  };

  return (
    <Layout crumb="Costing">
      <div className="costing-page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Production costing</p>
            <h1>Costing</h1>
            <p>
              Enter ink used per piece for each production file. Costs use the saved machine ink
              rates.
            </p>
          </div>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <div className="stats costing-stats">
          <article className="stat">
            <div className="stat-top">Estimated ink</div>
            <div className="stat-value">
              {formatNumber(totals.ink_ml || 0)}
              <small> ml</small>
            </div>
            <div className="stat-note">Across current jobs</div>
          </article>
          <article className="stat">
            <div className="stat-top">Material rolls required</div>
            <div className="stat-value">{formatNumber(totals.rolls_required || 0)}</div>
            <div className="stat-note">Based on job dimensions and roll size</div>
          </article>
          <article className="stat">
            <div className="stat-top">Estimated cost</div>
            <div className="stat-value">{money(totals.estimated_cost || 0)}</div>
            <div className="stat-note">Ink plus material rolls</div>
          </article>
        </div>

        <div className="costing-main">
          <section className="panel costing-panel costing-rates-panel">
            <div className="panel-head">
              <div>
                <h2>Machine ink rates</h2>
                <p>Rates per litre; HP Latex 1500 rates are per 5-litre container</p>
              </div>
            </div>
            <div className="panel-body costing-panel-body">
              {machines.map((machine) => {
                const machineId = String(machine.id);
                const isUnlocked = !!unlocked[machineId];

                if (!machine.costing_enabled) {
                  return (
                    <p key={machineId} className="costing-excluded">
                      <b>{machine.name}</b> · ink costing excluded for Router and Lazer
                    </p>
                  );
                }

                return (
                  <form
                    key={machineId}
                    className="machine-rate-form"
                    onSubmit={(e) => saveRates(e, machineId)}
                  >
                    <h3>{machine.name}</h3>
                    <div className="form-grid">
                      {(machine.channels || []).map((ch) => (
                        <div key={ch.name} className="form-row">
                          <label htmlFor={`rate-${machineId}-${ch.name}`}>
                            {ch.name} · ₹ / {machine.rate_unit}
                          </label>
                          <input
                            id={`rate-${machineId}-${ch.name}`}
                            className="field"
                            type="number"
                            min="0"
                            step="0.01"
                            readOnly={!isUnlocked}
                            value={draftRates[machineId]?.[ch.name] ?? 0}
                            onChange={(e) =>
                              setDraftRates((prev) => ({
                                ...prev,
                                [machineId]: {
                                  ...(prev[machineId] || {}),
                                  [ch.name]: Number(e.target.value),
                                },
                              }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                    <div className="actions">
                      {!isUnlocked ? (
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          onClick={() => unlockRates(machineId)}
                        >
                          Unlock rates
                        </button>
                      ) : null}
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        hidden={!isUnlocked}
                      >
                        Save rates
                      </button>
                    </div>
                  </form>
                );
              })}
              {!machines.length ? (
                <div className="empty">
                  <strong>No machines</strong>
                  Add machines to configure ink rates.
                </div>
              ) : null}
            </div>
          </section>

          <section className="panel costing-panel costing-jobs-panel">
              <div className="panel-head costing-ink-head">
                <div>
                  <h2>Production file ink usage</h2>
                  <p>Set ml of each ink used per printed piece.</p>
                </div>
                <label className="search costing-ink-search">
                  <input
                    className="field"
                    type="search"
                    placeholder="Search jobs…"
                    value={inkSearch}
                    onChange={(e) => setInkSearch(e.target.value)}
                    aria-label="Search production file ink usage"
                  />
                </label>
              </div>
              <div className="table-wrap costing-panel-body">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Job / file</th>
                      <th>Machine</th>
                      <th>Pieces</th>
                      <th>Ink / piece</th>
                      <th>Total ink</th>
                      <th>Ink cost</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {inkPage.pageItems.length ? (
                      inkPage.pageItems.map((job) => {
                        const per = Object.values(job.ink_usage_per_piece || {}).reduce(
                          (a, b) => a + Number(b || 0),
                          0
                        );
                        return (
                          <tr key={job.id}>
                            <td>
                              <b>{job.title}</b>
                              {job.artwork_name ? <small>{job.artwork_name}</small> : null}
                            </td>
                            <td>{job.machine || ''}</td>
                            <td>{formatNumber(job.total_qty)}</td>
                            <td>{per ? `${formatNumber(per)} ml` : 'Not set'}</td>
                            <td>{formatNumber(job.ink_total_ml)} ml</td>
                            <td>{money(job.ink_cost)}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm btn-icon-only"
                                title="Edit"
                                aria-label="Edit"
                                onClick={() => openUsage(job)}
                              >
                                <Pencil size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7}>
                          <div className="empty">
                            {inkSearch.trim() ? (
                              <>
                                <strong>No jobs found</strong>
                                Try a different search.
                              </>
                            ) : (
                              <>
                                Create a job first; its machine channels will appear here.
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={inkPage.page}
                pageCount={inkPage.pageCount}
                total={inkPage.total}
                from={inkPage.from}
                to={inkPage.to}
                onPageChange={inkPage.setPage}
                showControls={inkPage.showControls}
              />
            </section>

            <section className="panel costing-panel costing-jobs-panel">
              <div className="panel-head">
                <div>
                  <h2>Job material estimates</h2>
                  <p>Approximate yield based on piece area and selected stock roll.</p>
                </div>
              </div>
              <div className="table-wrap costing-panel-body">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Job</th>
                      <th>Material</th>
                      <th>Pieces</th>
                      <th>Pieces / roll</th>
                      <th>Rolls</th>
                      <th>Material cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materialPage.pageItems.length ? (
                      materialPage.pageItems.map((job) => {
                        const widthIn = (Number(job.width_mm) || 0) / 25.4;
                        const heightIn = (Number(job.height_mm) || 0) / 25.4;
                        const hasRoll =
                          Number(job.material_roll_width_ft) > 0 &&
                          Number(job.material_roll_length_ft) > 0;
                        return (
                          <tr key={`mat-${job.id}`}>
                            <td>
                              <b>{job.title}</b>
                              <small>
                                {widthIn.toFixed(2)} × {heightIn.toFixed(2)} in
                              </small>
                            </td>
                            <td>
                              {job.material_name || '—'}
                              <small>
                                {hasRoll
                                  ? `${formatNumber(job.material_roll_width_ft)} ft width × ${formatNumber(job.material_roll_length_ft)} ft length`
                                  : 'Media size unavailable'}
                              </small>
                            </td>
                            <td>{formatNumber(job.total_qty)}</td>
                            <td>{formatNumber(job.pieces_per_roll)}</td>
                            <td>{formatNumber(job.rolls_required)}</td>
                            <td>{money(job.material_cost)}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6}>
                          <div className="empty">No jobs to estimate yet.</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={materialPage.page}
                pageCount={materialPage.pageCount}
                total={materialPage.total}
                from={materialPage.from}
                to={materialPage.to}
                onPageChange={materialPage.setPage}
                showControls={materialPage.showControls}
              />
            </section>
        </div>
      </div>

      {usageModal ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setUsageModal(null)}
        >
          <div
            className="modal"
            role="dialog"
            aria-labelledby="usage-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2 id="usage-modal-title">Ink used per piece</h2>
                <p>
                  {usageModal.job.title} · {usageModal.job.machine} ·{' '}
                  {formatNumber(usageModal.job.total_qty)} pieces
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setUsageModal(null)}
              >
                ×
              </button>
            </div>
            <form className="modal-form" onSubmit={saveUsage}>
              <p className="hint">
                Enter millilitres used to print one piece of this production file. Total usage is
                multiplied by the job quantity.
              </p>
              <div className="form-grid">
                {usageModal.channels.map((ch) => (
                  <div key={ch.name} className="form-row">
                    <label htmlFor={`usage-${ch.name}`}>{ch.name} (ml per piece)</label>
                    <input
                      id={`usage-${ch.name}`}
                      className="field"
                      type="number"
                      min="0"
                      step="0.001"
                      value={usageForm[ch.name] ?? 0}
                      onChange={(e) =>
                        setUsageForm((prev) => ({
                          ...prev,
                          [ch.name]: e.target.value,
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
              {usageError ? <p className="form-error">{usageError}</p> : null}
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => setUsageModal(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save usage
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}
