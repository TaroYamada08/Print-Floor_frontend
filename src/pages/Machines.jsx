import { useEffect, useMemo, useState } from 'react';
import { Power, PowerOff, Trash2 } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import Layout from '../components/Layout';
import TablePagination from '../components/TablePagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import usePagination from '../hooks/usePagination';
import api from '../lib/api';

const DEFAULT_FORM = {
  name: '',
  description: '',
};

const PAGE_SIZE = 12;
const ICON_SIZE = 14;

export default function Machines() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [machines, setMachines] = useState([]);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const filteredMachines = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return machines;
    return machines.filter((machine) => {
      const inks = (machine.supportedInks || []).join(' ');
      const haystack = [machine.name, machine.description, machine.status, inks]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [machines, search]);

  const {
    page,
    setPage,
    pageCount,
    total,
    pageItems,
    from,
    to,
    showControls,
  } = usePagination(filteredMachines, PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, setPage]);

  const notifyError = (message) => {
    setError(message);
    showToast(message, true);
  };

  const load = async () => {
    const { data } = await api.get('/machines');
    setMachines(data);
  };

  useEffect(() => {
    load().catch((err) => notifyError(err.response?.data?.message || 'Failed to load machines'));
  }, []);

  const openCreate = () => {
    setForm(DEFAULT_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const createMachine = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await api.post('/machines', {
        name: form.name.trim(),
        description: form.description.trim(),
      });
      setModalOpen(false);
      setForm(DEFAULT_FORM);
      await load();
      showToast(`${form.name.trim()} added.`);
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to create machine';
      setFormError(message);
      showToast(message, true);
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (machine) => {
    const next = machine.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await api.put(`/machines/${machine._id}`, { status: next });
      await load();
      showToast(
        next === 'Active'
          ? `${machine.name} activated.`
          : `${machine.name} deactivated.`
      );
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to update machine');
    }
  };

  const requestRemove = (machine) => setDeleteTarget(machine);

  const confirmRemove = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/machines/${deleteTarget._id}`);
      const name = deleteTarget.name;
      setDeleteTarget(null);
      await load();
      setPage(1);
      showToast(`${name} deleted.`);
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to delete machine');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Layout crumb="Machines">
      <div className="machines-page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Shop floor</p>
            <h1>Machines</h1>
            <p>Manage machines and view the ink channels each machine supports.</p>
          </div>
          <div className="machines-page-actions">
            <label className="search machines-search">
              <input
                className="field"
                type="search"
                placeholder="Search machines…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search machines"
              />
            </label>
            {isAdmin ? (
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                ＋ Add machine
              </button>
            ) : null}
          </div>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        {machines.length === 0 ? (
          <section className="panel machines-panel">
            <div className="empty">
              <strong>No machines added</strong>
              {isAdmin
                ? 'Add the machines your team uses to enable job assignment.'
                : 'Ask an admin to add the production machines.'}
            </div>
          </section>
        ) : (
          <section className="panel machines-panel">
            <div className="table-wrap machines-table-wrap machines-desktop">
              <table className="data-table machines-table">
                <thead>
                  <tr>
                    <th>Machine</th>
                    <th>Description</th>
                    <th>Supported inks</th>
                    <th>Open jobs</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((machine) => {
                    const active = machine.status === 'Active';
                    const channels = machine.supportedInks || [];
                    const toggleLabel = active ? 'Deactivate' : 'Activate';
                    return (
                      <tr key={machine._id}>
                        <td>
                          <b>{machine.name}</b>
                        </td>
                        <td>{machine.description || 'Production machine'}</td>
                        <td>
                          {channels.length ? (
                            channels.map((ink) => (
                              <span key={ink} className="ink-chip">
                                {ink}
                              </span>
                            ))
                          ) : (
                            <span className="muted-label">No ink stock</span>
                          )}
                        </td>
                        <td>{machine.openJobs || 0}</td>
                        <td>
                          <span className={`badge ${active ? 'printing' : 'inactive'}`}>
                            {active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          {isAdmin ? (
                            <div className="actions">
                              <button
                                type="button"
                                className="btn btn-quiet btn-sm btn-icon-only"
                                title={toggleLabel}
                                aria-label={toggleLabel}
                                onClick={() => setStatus(machine)}
                              >
                                {active ? (
                                  <PowerOff size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                                ) : (
                                  <Power size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                                )}
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm btn-icon-only"
                                title="Delete"
                                aria-label="Delete"
                                onClick={() => requestRemove(machine)}
                              >
                                <Trash2 size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                              </button>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredMachines.length ? (
                <div className="empty">
                  <strong>No machines found</strong>
                  Try a different search.
                </div>
              ) : null}
            </div>
            <div className="machines-mobile-list">
              {pageItems.map((machine) => {
                const active = machine.status === 'Active';
                const channels = machine.supportedInks || [];
                const toggleLabel = active ? 'Deactivate' : 'Activate';
                return (
                  <article key={`m-${machine._id}`} className="machines-mobile-card">
                    <div className="machines-mobile-top">
                      <div>
                        <h3>{machine.name}</h3>
                        <p>{machine.description || 'Production machine'}</p>
                      </div>
                      <span className={`badge ${active ? 'printing' : 'inactive'}`}>
                        {active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="machines-mobile-inks">
                      {channels.length ? (
                        channels.map((ink) => (
                          <span key={ink} className="ink-chip">
                            {ink}
                          </span>
                        ))
                      ) : (
                        <span className="muted-label">No ink stock</span>
                      )}
                    </div>
                    <div className="machines-mobile-meta">
                      <span>
                        Open jobs <b>{machine.openJobs || 0}</b>
                      </span>
                    </div>
                    {isAdmin ? (
                      <div className="actions">
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm btn-icon-only"
                          title={toggleLabel}
                          aria-label={toggleLabel}
                          onClick={() => setStatus(machine)}
                        >
                          {active ? (
                            <PowerOff size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                          ) : (
                            <Power size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm btn-icon-only"
                          title="Delete"
                          aria-label="Delete"
                          onClick={() => requestRemove(machine)}
                        >
                          <Trash2 size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
              {!filteredMachines.length ? (
                <div className="empty">
                  <strong>No machines found</strong>
                  Try a different search.
                </div>
              ) : null}
            </div>
            <TablePagination
              page={page}
              pageCount={pageCount}
              total={total}
              from={from}
              to={to}
              onPageChange={setPage}
              showControls={showControls}
            />
          </section>
        )}
      </div>

      {modalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-labelledby="add-machine-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2 id="add-machine-title">Add machine</h2>
                <p>Add a machine to the job assignment list.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
              >
                ×
              </button>
            </div>

            <form className="modal-form" onSubmit={createMachine}>
              <div className="form-row">
                <label htmlFor="machine-name">Machine name *</label>
                <input
                  id="machine-name"
                  className="field"
                  name="name"
                  required
                  placeholder="e.g. HP Latex 730"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <span className="hint">
                  Ink channels are set by machine model: Latex 1500 and 730 use their configured
                  channels; Router/Lazer have no ink stock; other machines use CMYK. Unsupported
                  inks are blocked from stock entry.
                </span>
              </div>

              <div className="form-row">
                <label htmlFor="machine-desc">Description</label>
                <textarea
                  id="machine-desc"
                  name="description"
                  placeholder="Model, format or notes"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              {formError ? <p className="form-error">{formError}</p> : null}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  Add machine
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete machine"
        message={
          deleteTarget
            ? `Delete machine “${deleteTarget.name}”? Machines with jobs or ink stock must be deactivated instead.`
            : ''
        }
        confirmLabel="Delete machine"
        danger
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmRemove}
      />
    </Layout>
  );
}
