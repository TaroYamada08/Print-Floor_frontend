import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import api from '../lib/api';

const ROLL_WIDTHS = [3, 4, 5, 6, 8, 10];

const initialForm = {
  artworkName: '',
  clientName: '',
  width: '',
  height: '',
  dimensionsLabel: '',
  requiredQty: 0,
  deadline: '',
  machineId: '',
  materialId: '',
  rollWidthFt: '',
  priority: 'Normal',
  notes: '',
};

export default function CreateJobModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState(initialForm);
  const [machines, setMachines] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(initialForm);
    setFile(null);
    setError('');

    const load = async () => {
      try {
        const [{ data: machineData }, { data: materialData }] = await Promise.all([
          api.get('/machines'),
          api.get('/stock/materials'),
        ]);
        const activeMachines = machineData.filter((m) => m.status === 'Active');
        const activeMaterials = materialData.filter((m) => m.status === 'Active');
        setMachines(activeMachines);
        setMaterials(activeMaterials);
        setForm((prev) => ({
          ...prev,
          machineId: activeMachines[0]?._id || '',
        }));
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load form options');
      }
    };
    load();
  }, [open]);

  const rollOptions = useMemo(() => {
    const fromMaterials = materials.map((m) => Number(m.widthFt)).filter(Boolean);
    return [...new Set([...ROLL_WIDTHS, ...fromMaterials])].sort((a, b) => a - b);
  }, [materials]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.artworkName.trim()) {
      setError('Job name is required');
      return;
    }
    if (!form.width || !form.height) {
      setError('Width and height are required');
      return;
    }
    if (!form.machineId) {
      setError('Machine is required');
      return;
    }
    if (!file) {
      setError('Artwork file is required');
      return;
    }

    setSaving(true);
    try {
      const body = new FormData();
      body.append('artworkName', form.artworkName.trim());
      body.append('clientName', form.clientName.trim());
      body.append('width', String(form.width));
      body.append('height', String(form.height));
      body.append('dimensionsLabel', form.dimensionsLabel.trim());
      body.append('requiredQty', String(Number(form.requiredQty) || 0));
      if (form.deadline) body.append('deadline', form.deadline);
      body.append('machineId', form.machineId);
      if (form.materialId) body.append('materialId', form.materialId);
      if (form.rollWidthFt) body.append('rollWidthFt', String(form.rollWidthFt));
      body.append('priority', form.priority);
      body.append('notes', form.notes.trim());
      body.append('artwork', file);

      const { data } = await api.post('/jobs', body);
      onCreated?.(data);
      onClose?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create job');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
      <div className="card my-6 w-full max-w-2xl overflow-hidden p-0 shadow-xl">
        <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-gray-900">
              Create a production job
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Add the artwork, dimensions and material. A job can be created even if the selected
              material is not in stock.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-50 hover:text-gray-700"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div>
            <label className="label">
              Job name <span className="text-red-500">*</span>
            </label>
            <input
              className="input"
              placeholder="e.g. Spring campaign"
              value={form.artworkName}
              onChange={(e) => setForm({ ...form, artworkName: e.target.value })}
            />
          </div>

          <div className="max-w-md">
            <label className="label">Customer / project</label>
            <input
              className="input"
              placeholder="Optional"
              value={form.clientName}
              onChange={(e) => setForm({ ...form, clientName: e.target.value })}
            />
          </div>

          <div>
            <label className="label">
              Dimensions (inches) <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min="0"
                step="0.01"
                className="input"
                placeholder="Width (in)"
                value={form.width}
                onChange={(e) => setForm({ ...form, width: e.target.value })}
              />
              <input
                type="number"
                min="0"
                step="0.01"
                className="input"
                placeholder="Height (in)"
                value={form.height}
                onChange={(e) => setForm({ ...form, height: e.target.value })}
              />
            </div>
            <input
              className="input mt-3"
              placeholder="Optional display label, e.g. 36 × 9"
              value={form.dimensionsLabel}
              onChange={(e) => setForm({ ...form, dimensionsLabel: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">
                Total quantity <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                className="input"
                value={form.requiredQty}
                onChange={(e) => setForm({ ...form, requiredQty: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Deadline</label>
              <input
                type="date"
                className="input"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">
                Machine <span className="text-red-500">*</span>
              </label>
              <select
                className="input"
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
            <div>
              <label className="label">Select material</label>
              <select
                className="input"
                value={form.materialId}
                onChange={(e) => setForm({ ...form, materialId: e.target.value })}
              >
                <option value="">No material selected</option>
                {materials.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="max-w-md">
            <label className="label">Select roll width (ft)</label>
            <select
              className="input"
              value={form.rollWidthFt}
              onChange={(e) => setForm({ ...form, rollWidthFt: e.target.value })}
            >
              <option value="">No roll width</option>
              {rollOptions.map((w) => (
                <option key={w} value={w}>
                  {w} ft
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-gray-500">
              Material and width are separate selections. You can continue if the item is out of
              stock or has no stock record.
            </p>
          </div>

          <div>
            <label className="label">Priority</label>
            <select
              className="input"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option>Normal</option>
              <option>Urgent</option>
            </select>
          </div>

          <div>
            <label className="label">
              Artwork file <span className="text-red-500">*</span>
            </label>
            <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-5">
              <div className="flex flex-wrap items-center gap-3">
                <label className="btn-secondary cursor-pointer">
                  Choose File
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.ai,.eps,.svg,.psd"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
                <span className="text-sm text-gray-500">
                  {file ? file.name : 'No file chosen'}
                </span>
              </div>
              <p className="mt-2 text-xs text-gray-400">
                PDF, PNG, JPG, TIFF, AI, EPS, SVG or PSD · up to 50 MB
              </p>
            </div>
          </div>

          <div>
            <label className="label">Production notes</label>
            <textarea
              className="input min-h-[88px] resize-y"
              placeholder="Finish or other instructions"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
