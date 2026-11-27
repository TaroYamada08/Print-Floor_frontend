import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../context/ToastContext';
import api from '../lib/api';
import { ROLL_WIDTH_FT } from '../lib/materials';

const EMPTY = {
  artworkName: '',
  clientName: '',
  width: '',
  height: '',
  dimensionsLabel: '',
  requiredQty: '',
  deadline: '',
  machineId: '',
  materialId: '',
  materialName: '',
  rollWidthFt: '',
  priority: 'Normal',
  productionNotes: '',
  artworkFileName: '',
  artworkUrl: '',
};

export default function NewJobModal({ open, onClose, onCreated }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const [machines, setMachines] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [fileLabel, setFileLabel] = useState('No file chosen');
  const [artworkFile, setArtworkFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setFileLabel('No file chosen');
    setArtworkFile(null);
    setError('');

    Promise.all([api.get('/machines'), api.get('/stock/materials')])
      .then(([machineRes, materialRes]) => {
        const active = machineRes.data.filter((m) => m.status === 'Active');
        const mats = materialRes.data.filter((m) => m.status === 'Active');
        setMachines(active);
        setMaterials(mats);
        setForm((prev) => ({ ...prev, machineId: active[0]?._id || '' }));
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load form data'));
  }, [open]);

  const materialTypes = useMemo(
    () => [...new Set(materials.map((m) => m.name))].sort((a, b) => a.localeCompare(b)),
    [materials]
  );

  const widthsForMaterial = useMemo(() => {
    if (!form.materialName) return ROLL_WIDTH_FT;
    const widths = materials
      .filter((m) => m.name === form.materialName)
      .map((m) => Number(m.widthFt) || 0)
      .filter((w) => w > 0);
    return widths.length ? [...new Set(widths)].sort((a, b) => a - b) : ROLL_WIDTH_FT;
  }, [materials, form.materialName]);

  if (!open) return null;

  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setFileLabel('No file chosen');
      setArtworkFile(null);
      setForm((prev) => ({ ...prev, artworkFileName: '', artworkUrl: '' }));
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('Artwork file must be 50 MB or less');
      return;
    }
    setFileLabel(file.name);
    setArtworkFile(file);
    setForm((prev) => ({ ...prev, artworkFileName: file.name, artworkUrl: '' }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!artworkFile && !form.artworkFileName) {
      setError('Artwork upload is required');
      return;
    }
    setSubmitting(true);
    try {
      const matched =
        materials.find(
          (m) =>
            m.name === form.materialName &&
            Number(m.widthFt) === Number(form.rollWidthFt || 0)
        ) ||
        materials.find((m) => m.name === form.materialName) ||
        null;

      const body = new FormData();
      body.append('artworkName', form.artworkName.trim());
      body.append('clientName', form.clientName.trim() || '—');
      body.append('width_in', String(Number(form.width) || 0));
      body.append('height_in', String(Number(form.height) || 0));
      body.append(
        'dimensionsLabel',
        form.dimensionsLabel.trim() || `${form.width} × ${form.height} in`
      );
      body.append('requiredQty', String(Number(form.requiredQty) || 0));
      if (form.deadline) body.append('deadline', form.deadline);
      body.append('machineId', form.machineId);
      body.append('materialName', form.materialName || '');
      if (matched?._id) body.append('materialId', matched._id);
      body.append(
        'rollWidthFt',
        String(Number(form.rollWidthFt) || matched?.widthFt || 0)
      );
      body.append('priority', form.priority);
      body.append('productionNotes', form.productionNotes.trim());
      if (form.artworkFileName) body.append('artworkFileName', form.artworkFileName);
      if (artworkFile) body.append('artwork', artworkFile);

      const { data: created } = await api.post('/jobs', body);
      onCreated?.(created);
      onClose();
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to create job';
      setError(message);
      showToast(message, true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal modal-job"
        role="dialog"
        aria-labelledby="new-job-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2 id="new-job-title">Create a production job</h2>
            <p>
              Add the artwork, dimensions and material. A job can be created even if the selected
              material is not in stock.
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <form className="modal-form" onSubmit={submit}>
          {error ? <p className="form-error">{error}</p> : null}

          <div className="form-row">
            <label htmlFor="new-job-artwork">Artwork name *</label>
            <input
              id="new-job-artwork"
              className="field"
              required
              placeholder="e.g. Spring campaign"
              value={form.artworkName}
              onChange={(e) => setForm({ ...form, artworkName: e.target.value })}
            />
          </div>

          <div className="form-grid job-form-3">
            <div className="form-row">
              <label htmlFor="new-job-customer">Customer</label>
              <input
                id="new-job-customer"
                className="field"
                placeholder="Optional"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
              />
            </div>
            <div className="form-row">
              <label htmlFor="new-job-width">Width (in) *</label>
              <input
                id="new-job-width"
                className="field"
                type="number"
                min="0.01"
                step="0.01"
                required
                placeholder="Width"
                value={form.width}
                onChange={(e) => setForm({ ...form, width: e.target.value })}
              />
            </div>
            <div className="form-row">
              <label htmlFor="new-job-height">Height (in) *</label>
              <input
                id="new-job-height"
                className="field"
                type="number"
                min="0.01"
                step="0.01"
                required
                placeholder="Height"
                value={form.height}
                onChange={(e) => setForm({ ...form, height: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid job-form-3">
            <div className="form-row">
              <label htmlFor="new-job-qty">Qty *</label>
              <input
                id="new-job-qty"
                className="field"
                type="number"
                min="1"
                required
                value={form.requiredQty}
                onChange={(e) => setForm({ ...form, requiredQty: e.target.value })}
              />
            </div>
            <div className="form-row">
              <label htmlFor="new-job-deadline">Deadline</label>
              <input
                id="new-job-deadline"
                className="field"
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </div>
            <div className="form-row">
              <label htmlFor="new-job-priority">Priority</label>
              <select
                id="new-job-priority"
                className="field"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div className="form-grid job-form-3">
            <div className="form-row">
              <label htmlFor="new-job-machine">Machine *</label>
              <select
                id="new-job-machine"
                className="field"
                required
                value={form.machineId}
                onChange={(e) => setForm({ ...form, machineId: e.target.value })}
              >
                {machines.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <label htmlFor="new-job-material">Material type</label>
              <select
                id="new-job-material"
                className="field"
                value={form.materialName}
                onChange={(e) =>
                  setForm({ ...form, materialName: e.target.value, rollWidthFt: '' })
                }
              >
                <option value="">No material selected</option>
                {materialTypes.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <label htmlFor="new-job-roll">Roll width (ft)</label>
              <select
                id="new-job-roll"
                className="field"
                value={form.rollWidthFt}
                onChange={(e) => setForm({ ...form, rollWidthFt: e.target.value })}
              >
                <option value="">No roll width</option>
                {widthsForMaterial.map((w) => (
                  <option key={w} value={w}>
                    {w} ft
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid job-form-2">
            <div className="form-row">
              <label htmlFor="new-job-file">Artwork upload *</label>
              <label
                htmlFor="new-job-file"
                className={`upload-box upload-box-job${form.artworkFileName ? ' has-file' : ''}`}
              >
                <input
                  id="new-job-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.ai,.eps,.svg,.psd,image/*,application/pdf"
                  required={!form.artworkFileName}
                  onChange={onFileChange}
                />
                <span className="upload-box-title">
                  {form.artworkFileName ? fileLabel : 'Drop artwork or click to browse'}
                </span>
                <small>
                  {form.artworkFileName
                    ? 'Click to replace file'
                    : 'PDF, PNG, JPG, TIFF, AI, EPS, SVG or PSD · up to 50 MB'}
                </small>
              </label>
            </div>
            <div className="form-row">
              <label htmlFor="new-job-notes">Notes</label>
              <textarea
                id="new-job-notes"
                className="field"
                placeholder="Finish or other instructions"
                value={form.productionNotes}
                onChange={(e) => setForm({ ...form, productionNotes: e.target.value })}
              />
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-quiet" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
