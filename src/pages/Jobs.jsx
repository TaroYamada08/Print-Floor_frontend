import { useEffect, useMemo, useState } from 'react';
import {
  History,
  MinusCircle,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import Layout from '../components/Layout';
import NewJobModal from '../components/NewJobModal';
import TablePagination from '../components/TablePagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import usePagination from '../hooks/usePagination';
import api from '../lib/api';
import {
  formatDate,
  formatDateTime,
  formatNumber,
  machineName,
  progressPercent,
} from '../lib/format';
import { mediaUrl } from '../lib/media';

const PAGE_SIZE = 6;
const ICON_SIZE = 14;

const emptyJob = {
  clientName: '',
  artworkName: '',
  artworkUrl: '',
  artworkFileName: '',
  dimensions: { width: '', height: '' },
  dimensionsLabel: '',
  machineId: '',
  requiredQty: '',
  priority: 'Normal',
  deadline: '',
  materialId: '',
  status: 'Queued',
  productionNotes: '',
};

const emptyUpdate = {
  goodQty: '',
  wasteQty: 0,
  note: '',
  status: 'Printing',
  printingAs: '',
};

function statusKey(status) {
  if (status === 'Complete' || status === 'Completed') return 'complete';
  return (status || 'queued').toLowerCase();
}

function jobHighlightClass(status) {
  if (status === 'Queued') return 'job-status-queued';
  if (status === 'Complete' || status === 'Completed') return 'job-status-complete';
  return '';
}

function dimensionsText(job) {
  if (job.dimensionsLabel) return job.dimensionsLabel;
  const w = job.dimensions?.width;
  const h = job.dimensions?.height;
  if (w != null && h != null) return `${w} × ${h} in`;
  return '—';
}

function normalizeStatus(status) {
  if (status === 'Completed') return 'Complete';
  return status || 'Queued';
}

function materialOptionLabel(m) {
  return `${m.name} · ${m.widthFt} ft × ${m.lengthFt} ft · ${m.currentStock} rolls`;
}

function ArtworkPreview({ job, variant = 'table' }) {
  const rawUrl = job.artworkUrl || '';
  const url = mediaUrl(rawUrl);
  const fileName = job.artworkFileName || '';
  const isPdf = /\.pdf($|\?)/i.test(rawUrl) || /\.pdf$/i.test(fileName);
  const isImage =
    /^data:image\//i.test(rawUrl) ||
    /\.(png|jpe?g|gif|webp|svg|tiff?)($|\?)/i.test(rawUrl) ||
    /\.(png|jpe?g|gif|webp|svg|tiff?)$/i.test(fileName);
  const label = fileName ? fileName.split('.').pop()?.toUpperCase().slice(0, 4) || 'FILE' : 'FILE';
  const title = fileName ? `Download ${fileName}` : 'Artwork';

  const showImage = Boolean(url) && !isPdf && (isImage || /^data:image\//i.test(rawUrl));
  const inner =
    url && isPdf ? (
      <iframe title="" src={url} />
    ) : showImage ? (
      <img src={url} alt={`Artwork preview for ${job.artworkName || 'job'}`} loading="lazy" />
    ) : (
      <span className="file-preview">{label}</span>
    );

  if (variant === 'operator') return inner;

  if (url) {
    return (
      <a className="art-preview" href={url} target="_blank" rel="noreferrer" title={title}>
        {inner}
      </a>
    );
  }

  return <span className="art-preview">{inner}</span>;
}

function JobProgress({ printed, required, waste }) {
  const pct = progressPercent(printed, required);
  const extra = printed > required ? printed - required : 0;
  return (
    <>
      <b>
        {formatNumber(printed)} / {formatNumber(required)}
      </b>
      <div className="progress-track" style={{ width: 110 }}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <small className="job-waste">{formatNumber(waste || 0)} waste</small>
      {extra > 0 ? <span className="job-extra">+{formatNumber(extra)} extra</span> : null}
    </>
  );
}

function historyRowCopy(item) {
  const user = item.userId?.name || 'Unknown';
  if (item.type === 'correction') {
    return (
      <>
        <b>{user}</b> · Admin correction: reduced by {formatNumber(Math.abs(item.goodQty || 0))}{' '}
        good pieces
      </>
    );
  }
  return (
    <>
      <b>{user}</b> · {formatNumber(item.goodQty || 0)} good, {formatNumber(item.wasteQty || 0)}{' '}
      waste
    </>
  );
}

function JobBoardActions({ job, isAdmin, onCorrect, onEdit, onDelete, onUpdate, onHistory }) {
  return (
    <div className="actions">
      {isAdmin ? (
        <>
          <button
            type="button"
            className="btn btn-quiet btn-sm btn-icon-only"
            title="Correct count"
            aria-label="Correct count"
            onClick={() => onCorrect(job)}
          >
            <MinusCircle size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-quiet btn-sm btn-icon-only"
            title="Edit"
            aria-label="Edit"
            onClick={() => onEdit(job)}
          >
            <Pencil size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm btn-icon-only"
            title="Delete"
            aria-label="Delete"
            onClick={() => onDelete(job)}
          >
            <Trash2 size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm btn-icon-only"
            title="Update"
            aria-label="Update"
            onClick={() => onUpdate(job)}
          >
            <Plus size={ICON_SIZE} strokeWidth={2.4} aria-hidden />
          </button>
        </>
      ) : null}
      <button
        type="button"
        className="btn btn-quiet btn-sm btn-icon-only"
        title="History"
        aria-label="History"
        onClick={() => onHistory(job)}
      >
        <History size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
      </button>
    </div>
  );
}

export default function Jobs() {
  const { user, isOperator, isAdmin, isDesigner } = useAuth();
  const { showToast } = useToast();
  const [jobs, setJobs] = useState([]);
  const [machines, setMachines] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [operators, setOperators] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [printingAs, setPrintingAs] = useState('');
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [showNewJob, setShowNewJob] = useState(false);
  const [form, setForm] = useState(emptyJob);
  const [editFileLabel, setEditFileLabel] = useState('');
  const [editArtworkFile, setEditArtworkFile] = useState(null);
  const [updateForm, setUpdateForm] = useState(emptyUpdate);
  const [history, setHistory] = useState([]);
  const [correctForm, setCorrectForm] = useState({ printedQty: 0, reason: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const notifyError = (message) => {
    setError(message);
    showToast(message, true);
  };

  const loadJobs = async () => {
    const params = {};
    if (search) params.search = search;
    if (status !== 'All') params.status = status;
    const { data } = await api.get('/jobs', { params });
    setJobs(data);
  };

  useEffect(() => {
    const boot = async () => {
      try {
        await loadJobs();
        if (!isOperator) {
          const [{ data: machineData }, { data: materialData }] = await Promise.all([
            api.get('/machines'),
            api.get('/stock/materials'),
          ]);
          setMachines(machineData.filter((m) => m.status === 'Active'));
          setMaterials(materialData.filter((m) => m.status === 'Active'));
        }
        if (isOperator || isAdmin) {
          try {
            const { data: ops } = await api.get('/auth/operators');
            setOperators(ops);
          } catch {
            setOperators([{ _id: user._id, name: user.name }]);
          }
        }
      } catch (err) {
        notifyError(err.response?.data?.message || 'Failed to load jobs');
      }
    };
    boot();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadJobs().catch((err) =>
        notifyError(err.response?.data?.message || 'Failed to load jobs')
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [search, status]);

  useEffect(() => {
    if (!printingAs && (operators[0]?.name || user?.name)) {
      setPrintingAs(operators[0]?.name || user.name);
    }
  }, [operators, user, printingAs]);

  const operatorOptions = operators.length ? operators : [{ _id: user?._id, name: user?.name }];

  const openCreate = () => setShowNewJob(true);

  const openEdit = (job) => {
    setEditFileLabel(job.artworkFileName || '');
    setEditArtworkFile(null);
    setForm({
      clientName: job.clientName || '',
      artworkName: job.artworkName,
      artworkUrl: job.artworkUrl || '',
      artworkFileName: job.artworkFileName || '',
      dimensions: {
        width: job.dimensions?.width ?? '',
        height: job.dimensions?.height ?? '',
      },
      dimensionsLabel: job.dimensionsLabel || '',
      machineId: job.machineId?._id || job.machineId || '',
      requiredQty: job.requiredQty,
      priority: job.priority || 'Normal',
      deadline: job.deadline ? job.deadline.slice(0, 10) : '',
      materialId: job.materialId?._id || job.materialId || '',
      status: normalizeStatus(job.status),
      productionNotes: job.productionNotes || '',
    });
    setModal({ type: 'edit', job });
  };

  const onEditFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      notifyError('Artwork file must be 50 MB or less');
      return;
    }
    setEditFileLabel(file.name);
    setEditArtworkFile(file);
    setForm((prev) => ({ ...prev, artworkFileName: file.name }));
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () =>
        setForm((prev) => ({ ...prev, artworkUrl: String(reader.result || '') }));
      reader.readAsDataURL(file);
    }
  };

  const saveJob = async (e) => {
    e.preventDefault();
    try {
      const material = materials.find((m) => m._id === form.materialId);
      const body = new FormData();
      body.append('artworkName', form.artworkName.trim());
      body.append('clientName', form.clientName.trim() || '—');
      body.append('width_in', String(Number(form.dimensions.width) || 0));
      body.append('height_in', String(Number(form.dimensions.height) || 0));
      body.append(
        'dimensionsLabel',
        form.dimensionsLabel.trim() ||
          `${form.dimensions.width} × ${form.dimensions.height} in`
      );
      body.append('requiredQty', String(Number(form.requiredQty) || 0));
      if (form.deadline) body.append('deadline', form.deadline);
      body.append('machineId', form.machineId);
      if (form.materialId) body.append('materialId', form.materialId);
      else body.append('materialId', '');
      if (material?.name) body.append('materialName', material.name);
      body.append('status', form.status);
      body.append('priority', form.priority);
      body.append('productionNotes', form.productionNotes.trim());
      if (form.artworkFileName) body.append('artworkFileName', form.artworkFileName);
      if (editArtworkFile) body.append('artwork', editArtworkFile);

      const { data: updated } = await api.put(`/jobs/${modal.job._id}`, body);
      setJobs((prev) => prev.map((j) => (j._id === updated._id ? updated : j)));
      setEditArtworkFile(null);
      setModal(null);
      await loadJobs();
      showToast(`${updated.artworkName} updated.`);
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to save job');
    }
  };

  const quickPrintOne = async (job) => {
    try {
      const { data } = await api.post(`/jobs/${job._id}/prints`, {
        quantity: 1,
        waste: 0,
        note: '',
        printingAs: printingAs || operatorOptions[0]?.name || user?.name || '',
      });
      const updated = data.job || data;
      setJobs((prev) => prev.map((j) => (j._id === updated._id ? updated : j)));
      showToast('1 print added.');
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to add print');
    }
  };

  const openReportProduction = (job, goodPrefill = '') => {
    setUpdateForm({
      goodQty: goodPrefill === '' ? '' : goodPrefill,
      wasteQty: 0,
      note: '',
      status: normalizeStatus(job.status),
      printingAs: printingAs || operatorOptions[0]?.name || user?.name || '',
    });
    setModal({ type: 'update', job });
  };

  const submitUpdate = async (e) => {
    e.preventDefault();
    try {
      const qty = Number(updateForm.goodQty) || 0;
      const payload = {
        quantity: qty,
        waste: Number(updateForm.wasteQty) || 0,
        note: updateForm.note,
        printingAs: updateForm.printingAs,
      };
      if (!isOperator) payload.status = updateForm.status;
      const { data } = await api.post(`/jobs/${modal.job._id}/prints`, payload);
      const updated = data.job || data;
      setJobs((prev) => prev.map((j) => (j._id === updated._id ? updated : j)));
      setModal(null);
      setUpdateForm(emptyUpdate);
      await loadJobs();
      showToast(`${formatNumber(qty)} prints added to ${updated.artworkName}.`);
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to save update');
    }
  };

  const openHistory = async (job) => {
    try {
      const { data } = await api.get(`/jobs/${job._id}/history`);
      setHistory(data);
      setModal({ type: 'history', job });
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to load history');
    }
  };

  const openCorrect = (job) => {
    setCorrectForm({
      printedQty: job.printedQty,
      reason: '',
    });
    setModal({ type: 'correct', job });
  };

  const submitCorrect = async (e) => {
    e.preventDefault();
    try {
      const { data: updated } = await api.post(`/jobs/${modal.job._id}/correct`, {
        printedQty: Number(correctForm.printedQty),
        reason: correctForm.reason,
      });
      setJobs((prev) => prev.map((j) => (j._id === updated._id ? updated : j)));
      setModal(null);
      await loadJobs();
      showToast(`Corrected count for ${updated.artworkName}.`);
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to correct count');
    }
  };

  const requestDeleteJob = (job) => setDeleteTarget(job);

  const confirmDeleteJob = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/jobs/${deleteTarget._id}`);
      setJobs((prev) => prev.filter((j) => j._id !== deleteTarget._id));
      setDeleteTarget(null);
      await loadJobs();
      showToast(`${deleteTarget.artworkName} deleted.`);
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to delete job');
    } finally {
      setDeleting(false);
    }
  };

  const onJobCreated = async (created) => {
    await loadJobs();
    showToast(created?.artworkName ? `${created.artworkName} added.` : 'Job added.');
  };

  const canManage = isAdmin || isDesigner;

  const {
    page,
    setPage,
    pageCount,
    total,
    pageItems,
    from,
    to,
    showControls,
  } = usePagination(jobs, PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, status, setPage]);

  const filteredHint = useMemo(
    () => `${jobs.length} job${jobs.length === 1 ? '' : 's'}`,
    [jobs.length]
  );

  const reportRemaining =
    modal?.job != null
      ? Math.max(modal.job.requiredQty - modal.job.printedQty, 0)
      : 0;

  return (
    <Layout crumb="Jobs">
      <div className="jobs-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{isOperator ? 'Machine room' : 'Production board'}</p>
          <h1>Jobs</h1>
          <p>
            {isOperator
              ? 'Choose a job, then add the number of good prints from each run.'
              : 'Artwork, quantities and machine progress in one view.'}
          </p>
        </div>
        {canManage ? (
          <button type="button" className="btn btn-primary btn-with-icon" onClick={openCreate}>
            <Plus size={ICON_SIZE} strokeWidth={2.4} aria-hidden />
            New job
          </button>
        ) : null}
      </div>

      <div className="filters jobs-filters">
        <label className="search">
          <input
            className="field"
            placeholder="Search jobs, customers, machines…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          className="field filter-select"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="All">All statuses</option>
          <option value="Queued">Queued</option>
          <option value="Printing">Printing</option>
          <option value="Paused">Paused</option>
          <option value="Complete">Complete</option>
        </select>
        <span className="hint">{filteredHint}</span>
      </div>

      {isOperator ? (
        <div className="operator-picker">
          <label htmlFor="operator-picker">Printing as</label>
          <select
            id="operator-picker"
            className="field"
            value={printingAs}
            onChange={(e) => setPrintingAs(e.target.value)}
          >
            {operatorOptions.map((op) => (
              <option key={op._id || op.name} value={op.name}>
                {op.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

            {isOperator ? (
        <>
          <div className="operator-jobs">
            {pageItems.map((job) => {
              const remaining = Math.max(job.requiredQty - job.printedQty, 0);
              const extra = Math.max(job.printedQty - job.requiredQty, 0);
              const rowClass = jobHighlightClass(job.status);
              const pct = progressPercent(job.printedQty, job.requiredQty);
              return (
                <article key={job._id} className={`operator-job ${rowClass}`.trim()}>
                  {job.artworkUrl ? (
                    <a
                      className="operator-art"
                      href={mediaUrl(job.artworkUrl)}
                      target="_blank"
                      rel="noreferrer"
                      title={job.artworkFileName ? `Download ${job.artworkFileName}` : 'Artwork'}
                    >
                      <ArtworkPreview job={job} variant="operator" />
                    </a>
                  ) : (
                    <div className="operator-art">
                      <ArtworkPreview job={job} variant="operator" />
                    </div>
                  )}
                  <div className="operator-job-info">
                    <div className="operator-title-row">
                      <div>
                        <h2>{job.artworkName}</h2>
                        <p>
                          {job.clientName || 'No customer'} · {machineName(job.machineId)}
                        </p>
                      </div>
                      <div className="operator-badges">
                        {job.priority === 'Urgent' ? (
                          <span className="badge urgent">Urgent</span>
                        ) : null}
                        <span className={`badge ${statusKey(job.status)}`}>
                          {statusKey(job.status)}
                        </span>
                      </div>
                    </div>
                    <div className="operator-details">
                      <span>{dimensionsText(job)}</span>
                      <span>Due {formatDate(job.deadline)}</span>
                      {job.artworkFileName ? <span>{job.artworkFileName}</span> : null}
                    </div>
                    <div className="operator-progress">
                      <div className="operator-count">
                        <b>{formatNumber(job.printedQty)}</b>
                        <span>
                          good of {formatNumber(job.requiredQty)} required ·{' '}
                          {formatNumber(remaining)} remaining
                          {extra > 0 ? (
                            <>
                              {' '}
                              · <strong className="job-extra">{formatNumber(extra)} extra</strong>
                            </>
                          ) : null}
                          {job.wasteQty > 0 ? (
                            <>
                              {' '}
                              ·{' '}
                              <strong className="job-waste">
                                {formatNumber(job.wasteQty)} waste
                              </strong>
                            </>
                          ) : null}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="operator-actions">
                    <button
                      type="button"
                      className="btn btn-quiet operator-one btn-icon-only"
                      title="＋ 1 print"
                      aria-label="Add 1 print"
                      onClick={() => quickPrintOne(job)}
                    >
                      <Plus size={ICON_SIZE} strokeWidth={2.4} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-icon-only"
                      title="Add prints"
                      aria-label="Add prints"
                      onClick={() => openReportProduction(job)}
                    >
                      <Printer size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="panel-link btn-icon-only"
                      title="History"
                      aria-label="History"
                      onClick={() => openHistory(job)}
                    >
                      <History size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                    </button>
                  </div>
                </article>
              );
            })}
            {!jobs.length ? (
              <div className="empty">
                <strong>No jobs found</strong>
                Try a different search or status filter.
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
        </>
      ) : (
        <section className="panel jobs-board-panel">
          <div className="table-wrap jobs-board-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Priority</th>
                  <th>Artwork</th>
                  <th>Machine</th>
                  <th>Dimensions</th>
                  <th>Created</th>
                  {isAdmin ? <th>Created by</th> : null}
                  <th>Deadline</th>
                  <th>Progress</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {pageItems.map((job) => (
                  <tr key={job._id} className={jobHighlightClass(job.status)}>
                    <td className="job-cell">
                      <b>{job.artworkName}</b>
                      <small>{job.clientName}</small>
                    </td>
                    <td
                      className={`priority-cell ${
                        job.priority === 'Urgent' ? 'priority-urgent' : ''
                      }`.trim()}
                    >
                      {job.priority === 'Urgent' ? (
                        <span className="badge urgent">Urgent</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <div className="artwork-cell">
                        <ArtworkPreview job={job} variant="table" />
                        {job.artworkFileName ? (
                          job.artworkUrl ? (
                            <a
                              className="artwork-name"
                              href={mediaUrl(job.artworkUrl)}
                              target="_blank"
                              rel="noreferrer"
                              title="Download artwork"
                            >
                              {job.artworkFileName}
                            </a>
                          ) : (
                            <span className="artwork-name" title={job.artworkFileName}>
                              {job.artworkFileName}
                            </span>
                          )
                        ) : null}
                      </div>
                    </td>
                    <td className="job-spec">{machineName(job.machineId)}</td>
                    <td className="job-spec">{dimensionsText(job)}</td>
                    <td>{formatDate(job.createdAt)}</td>
                    {isAdmin ? <td>{job.createdBy?.name || '—'}</td> : null}
                    <td>{formatDate(job.deadline)}</td>
                    <td className="job-progress-cell">
                      <JobProgress
                        printed={job.printedQty}
                        required={job.requiredQty}
                        waste={job.wasteQty}
                      />
                    </td>
                    <td>
                      <span className={`badge ${statusKey(job.status)}`}>
                        {statusKey(job.status)}
                      </span>
                    </td>
                    <td>
                      <JobBoardActions
                        job={job}
                        isAdmin={isAdmin}
                        onCorrect={openCorrect}
                        onEdit={openEdit}
                        onDelete={requestDeleteJob}
                        onUpdate={openReportProduction}
                        onHistory={openHistory}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="jobs-mobile-list">
            {pageItems.map((job) => {
              const pct = progressPercent(job.printedQty, job.requiredQty);
              const extra =
                job.printedQty > job.requiredQty ? job.printedQty - job.requiredQty : 0;
              return (
                <article
                  key={job._id}
                  className={`jobs-mobile-card ${jobHighlightClass(job.status)}`.trim()}
                >
                  <div className="jobs-mobile-top">
                    <div className="jobs-mobile-art">
                      <ArtworkPreview job={job} variant="table" />
                    </div>
                    <div className="jobs-mobile-main">
                      <div className="jobs-mobile-title-row">
                        <div>
                          <h3>{job.artworkName}</h3>
                          <p>{job.clientName || 'No customer'}</p>
                        </div>
                        <div className="jobs-mobile-badges">
                          {job.priority === 'Urgent' ? (
                            <span className="badge urgent">Urgent</span>
                          ) : null}
                          <span className={`badge ${statusKey(job.status)}`}>
                            {statusKey(job.status)}
                          </span>
                        </div>
                      </div>
                      <div className="jobs-mobile-meta">
                        <span>{machineName(job.machineId)}</span>
                        <span>{dimensionsText(job)}</span>
                        <span>Created {formatDate(job.createdAt)}</span>
                        <span>Due {formatDate(job.deadline)}</span>
                        {isAdmin ? <span>By {job.createdBy?.name || '—'}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="jobs-mobile-progress">
                    <div className="jobs-mobile-count">
                      <b>
                        {formatNumber(job.printedQty)} / {formatNumber(job.requiredQty)}
                      </b>
                      <span>{pct}% reported</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="jobs-mobile-flags">
                      <small className="job-waste">{formatNumber(job.wasteQty || 0)} waste</small>
                      {extra > 0 ? (
                        <span className="job-extra">+{formatNumber(extra)} extra</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="jobs-mobile-actions">
                    <JobBoardActions
                      job={job}
                      isAdmin={isAdmin}
                      onCorrect={openCorrect}
                      onEdit={openEdit}
                      onDelete={requestDeleteJob}
                      onUpdate={openReportProduction}
                      onHistory={openHistory}
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {!jobs.length ? (
            <div className="empty">
              <strong>No jobs found</strong>
              Create a job or adjust your filters.
            </div>
          ) : null}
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

      {modal ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setModal(null)}
          onKeyDown={(e) => e.key === 'Escape' && setModal(null)}
        >
          <div
            className={`modal${modal.type === 'edit' ? ' modal-job' : ''}`}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                {modal.type === 'update' ? (
                  isOperator ? (
                    <>
                      <h2>Add prints from this run</h2>
                      <p>
                        {modal.job.artworkName} · {formatNumber(modal.job.printedQty)} already
                        printed · {formatNumber(reportRemaining)} remaining
                      </p>
                    </>
                  ) : (
                    <>
                      <h2>Report production</h2>
                      <p>
                        {modal.job.artworkName} · {formatNumber(reportRemaining)} pieces remaining
                      </p>
                    </>
                  )
                ) : null}
                {modal.type === 'edit' ? (
                  <>
                    <h2>Edit job</h2>
                    <p>Update its details, dimensions, stock material or artwork.</p>
                  </>
                ) : null}
                {modal.type === 'correct' ? (
                  <>
                    <h2>Correct printed count</h2>
                    <p>
                      {modal.job.artworkName} · currently {formatNumber(modal.job.printedQty)} good
                      pieces
                    </p>
                  </>
                ) : null}
                {modal.type === 'history' ? (
                  <>
                    <h2>Production history</h2>
                    <p>{modal.job.artworkName}</p>
                  </>
                ) : null}
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setModal(null)}
              >
                ×
              </button>
            </div>

            {modal.type === 'update' ? (
              <form className="modal-form" onSubmit={submitUpdate}>
                <div className="operator-picker">
                  <label htmlFor="print-operator-picker">Printing as</label>
                  <select
                    id="print-operator-picker"
                    className="field"
                    value={updateForm.printingAs}
                    onChange={(e) => setUpdateForm({ ...updateForm, printingAs: e.target.value })}
                  >
                    {operatorOptions.map((op) => (
                      <option key={op._id || op.name} value={op.name}>
                        {op.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-row">
                  <label htmlFor="report-good-qty">
                    {isOperator ? 'Good prints in this run *' : 'Good pieces *'}
                  </label>
                  <input
                    id="report-good-qty"
                    type="number"
                    min="0"
                    className="field"
                    required
                    placeholder={isOperator ? "Enter this run's quantity" : undefined}
                    value={updateForm.goodQty}
                    onChange={(e) => setUpdateForm({ ...updateForm, goodQty: e.target.value })}
                  />
                  {isOperator ? (
                    <span className="hint">
                      No cap: good prints above the requested quantity will be marked as extra for
                      Admin.
                    </span>
                  ) : null}
                </div>
                <div className="form-row">
                  <label htmlFor="report-waste-qty">
                    {isOperator
                      ? 'Waste pieces from this run · tracked separately'
                      : 'Waste pieces'}
                  </label>
                  <input
                    id="report-waste-qty"
                    type="number"
                    min="0"
                    className="field"
                    value={updateForm.wasteQty}
                    onChange={(e) => setUpdateForm({ ...updateForm, wasteQty: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label htmlFor="report-note">{isOperator ? 'Run note' : 'Update note'}</label>
                  {isOperator ? (
                    <input
                      id="report-note"
                      className="field"
                      maxLength={300}
                      placeholder="Optional"
                      value={updateForm.note}
                      onChange={(e) => setUpdateForm({ ...updateForm, note: e.target.value })}
                    />
                  ) : (
                    <textarea
                      id="report-note"
                      className="field"
                      rows={3}
                      placeholder="Optional: run, material, reason for waste"
                      value={updateForm.note}
                      onChange={(e) => setUpdateForm({ ...updateForm, note: e.target.value })}
                    />
                  )}
                </div>
                {!isOperator ? (
                  <div className="form-row">
                    <label htmlFor="report-status">Job status</label>
                    <select
                      id="report-status"
                      className="field"
                      value={updateForm.status}
                      onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}
                    >
                      <option value="Printing">Printing</option>
                      <option value="Paused">Paused</option>
                      <option value="Queued">Queued</option>
                      <option value="Complete">Complete</option>
                    </select>
                  </div>
                ) : null}
                <div className="modal-actions">
                  <button type="button" className="btn btn-quiet" onClick={() => setModal(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    {isOperator ? 'Add to job total' : 'Save update'}
                  </button>
                </div>
              </form>
            ) : null}

            {modal.type === 'edit' ? (
              <form className="modal-form" onSubmit={saveJob}>
                <div className="form-row">
                  <label htmlFor="edit-job-name">Job name *</label>
                  <input
                    id="edit-job-name"
                    className="field"
                    required
                    value={form.artworkName}
                    onChange={(e) => setForm({ ...form, artworkName: e.target.value })}
                  />
                </div>

                <div className="form-grid job-form-3">
                  <div className="form-row">
                    <label htmlFor="edit-client">Customer / project</label>
                    <input
                      id="edit-client"
                      className="field"
                      value={form.clientName}
                      onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label htmlFor="edit-width">Width (in) *</label>
                    <input
                      id="edit-width"
                      type="number"
                      min="0.01"
                      step="0.01"
                      className="field job-spec-input"
                      required
                      placeholder="Width"
                      value={form.dimensions.width}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          dimensions: { ...form.dimensions, width: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="form-row">
                    <label htmlFor="edit-height">Height (in) *</label>
                    <input
                      id="edit-height"
                      type="number"
                      min="0.01"
                      step="0.01"
                      className="field job-spec-input"
                      required
                      placeholder="Height"
                      value={form.dimensions.height}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          dimensions: { ...form.dimensions, height: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>

                <div className="form-grid job-form-3">
                  <div className="form-row">
                    <label htmlFor="edit-dimensions-label">Display label</label>
                    <input
                      id="edit-dimensions-label"
                      className="field"
                      placeholder="e.g. 24 × 78 in"
                      value={form.dimensionsLabel}
                      onChange={(e) => setForm({ ...form, dimensionsLabel: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label htmlFor="edit-required-qty">Total quantity *</label>
                    <input
                      id="edit-required-qty"
                      type="number"
                      min="1"
                      className="field job-spec-input"
                      required
                      value={form.requiredQty}
                      onChange={(e) => setForm({ ...form, requiredQty: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label htmlFor="edit-deadline">Deadline</label>
                    <input
                      id="edit-deadline"
                      type="date"
                      className="field"
                      value={form.deadline}
                      onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-grid job-form-3">
                  <div className="form-row">
                    <label htmlFor="edit-machine">Machine *</label>
                    <select
                      id="edit-machine"
                      className="field"
                      required
                      value={form.machineId}
                      onChange={(e) => setForm({ ...form, machineId: e.target.value })}
                    >
                      <option value="">Select machine</option>
                      {machines.map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label htmlFor="edit-material">Material from stock *</label>
                    <select
                      id="edit-material"
                      className="field"
                      required
                      value={form.materialId}
                      onChange={(e) => setForm({ ...form, materialId: e.target.value })}
                    >
                      <option value="">Choose material roll</option>
                      {materials.map((m) => (
                        <option key={m._id} value={m._id}>
                          {materialOptionLabel(m)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label htmlFor="edit-status">Status</label>
                    <select
                      id="edit-status"
                      className="field"
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                    >
                      <option value="Queued">Queued</option>
                      <option value="Printing">Printing</option>
                      <option value="Paused">Paused</option>
                      <option value="Complete">Complete</option>
                    </select>
                  </div>
                </div>

                <div className="form-grid job-form-2">
                  <div className="form-row">
                    <label htmlFor="edit-artwork-file">Replace artwork (optional)</label>
                    <label
                      htmlFor="edit-artwork-file"
                      className={`upload-box upload-box-job${
                        form.artworkFileName ? ' has-file' : ''
                      }`}
                    >
                      <input
                        id="edit-artwork-file"
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.ai,.eps,.svg,.psd,image/*,application/pdf"
                        onChange={onEditFileChange}
                      />
                      <span className="upload-box-title">
                        {editFileLabel || 'Drop artwork or click to browse'}
                      </span>
                      <small>
                        {form.artworkFileName
                          ? 'Click to replace file'
                          : 'PDF, PNG, JPG, TIFF, AI, EPS, SVG or PSD · up to 50 MB'}
                      </small>
                    </label>
                  </div>
                  <div className="form-row">
                    <label htmlFor="edit-production-notes">Production notes</label>
                    <textarea
                      id="edit-production-notes"
                      className="field"
                      placeholder="Finish or other instructions"
                      value={form.productionNotes}
                      onChange={(e) => setForm({ ...form, productionNotes: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <label htmlFor="edit-priority">Priority</label>
                  <select
                    id="edit-priority"
                    className="field"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    style={{ maxWidth: 220 }}
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                  <span className="hint">Cannot set quantity lower than good prints already reported.</span>
                </div>

                <div className="modal-actions">
                  <button type="button" className="btn btn-quiet" onClick={() => setModal(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Save changes
                  </button>
                </div>
              </form>
            ) : null}

            {modal.type === 'history' ? (
              <div className="panel-body">
                <div className="activity">
                  {history.map((item) => (
                    <div key={item._id} className="activity-row">
                      <div className="activity-icon">{item.type === 'correction' ? '↘' : '✓'}</div>
                      <div className="activity-copy">
                        {historyRowCopy(item)}
                        <small>
                          {item.type === 'correction'
                            ? `${formatDateTime(item.date)} · ${item.note || ''}`
                            : formatDateTime(item.date)}
                        </small>
                      </div>
                    </div>
                  ))}
                  {!history.length ? <p className="hint">No history yet.</p> : null}
                </div>
              </div>
            ) : null}

            {modal.type === 'correct' ? (
              <form className="modal-form" onSubmit={submitCorrect}>
                <div className="form-row">
                  <label htmlFor="correct-printed">Correct good-print total *</label>
                  <input
                    id="correct-printed"
                    type="number"
                    min="0"
                    max={modal.job.printedQty}
                    className="field job-spec-input"
                    required
                    value={correctForm.printedQty}
                    onChange={(e) =>
                      setCorrectForm({ ...correctForm, printedQty: e.target.value })
                    }
                  />
                  <span className="hint">
                    This can only reduce the reported count. Extra prints are still recorded
                    separately from the job quantity.
                  </span>
                </div>
                <div className="form-row">
                  <label htmlFor="correct-reason">Reason for correction *</label>
                  <textarea
                    id="correct-reason"
                    className="field"
                    rows={3}
                    required
                    minLength={3}
                    placeholder="Explain why the count needs correction"
                    value={correctForm.reason}
                    onChange={(e) => setCorrectForm({ ...correctForm, reason: e.target.value })}
                  />
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn btn-quiet" onClick={() => setModal(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Save corrected count
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}

      <NewJobModal
        open={showNewJob}
        onClose={() => setShowNewJob(false)}
        onCreated={onJobCreated}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete job"
        message={
          deleteTarget
            ? `Delete “${deleteTarget.artworkName}”? Its artwork and production history will also be permanently deleted.`
            : ''
        }
        confirmLabel="Delete job"
        danger
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteJob}
      />
      </div>
    </Layout>
  );
}