import { useEffect, useMemo, useState } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import Layout from '../components/Layout';
import TablePagination from '../components/TablePagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import usePagination from '../hooks/usePagination';
import api from '../lib/api';
import { formatDateTime } from '../lib/format';

const ACTIVITY_PAGE_SIZE = 10;

const CHANNEL_ORDER = ['C', 'M', 'Y', 'K', 'W', 'LC', 'LM', 'OP', 'OC'];
const HEAD_ORDER = ['Universal', 'CK', 'MY', 'OP'];
const FT_PER_M = 3.280839895;

const stockNumber = (n, digits = 2) =>
  Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: digits });

const metresLabel = (item) => {
  const metres = Number(
    item.roll_length_m != null && item.roll_length_m !== ''
      ? item.roll_length_m
      : Number(item.roll_length_ft || 0) / FT_PER_M
  );
  if (!Number.isFinite(metres) || metres <= 0) return null;
  const rounded = Math.abs(metres - Math.round(metres)) < 0.05 ? Math.round(metres) : metres;
  return stockNumber(rounded);
};

const activityLabel = {
  opening: 'Opening balance',
  opening_adjustment: 'Opening adjustment',
  addition: 'Stock addition',
  usage: 'Usage',
};

const bottleLitres = (machineName) =>
  String(machineName || '')
    .toLowerCase()
    .includes('latex 1500')
    ? '5 L'
    : '1 L';

const supportsSolvent = (machine) =>
  Boolean(machine?.active) &&
  !['hp latex 1500', 'hp latex 730'].some((n) =>
    String(machine.name || '')
      .toLowerCase()
      .includes(n)
  ) &&
  (machine.channels || []).length > 0;

export default function Stock() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState('ink');
  const [inventory, setInventory] = useState({ items: [], transactions: [], machines: [] });
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [amount, setAmount] = useState(1);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [inkForm, setInkForm] = useState({ machine_id: '', name: 'C', opening_balance: 0 });
  const [headForm, setHeadForm] = useState({ machine_id: '', name: '', opening_balance: 0 });
  const [rollForm, setRollForm] = useState({
    name: '',
    width_ft: '',
    roll_length_m: '30',
    opening_balance: 0,
  });

  const load = async () => {
    const { data } = await api.get('/inventory');
    setInventory({
      items: data.items || [],
      transactions: data.transactions || [],
      machines: data.machines || [],
    });
  };

  useEffect(() => {
    load().catch((err) => {
      const message = err.response?.data?.message || 'Failed to load inventory';
      setError(message);
      showToast(message, true);
    });
  }, []);

  const items = inventory.items || [];
  const inks = useMemo(() => items.filter((i) => i.kind === 'ink'), [items]);
  const rolls = useMemo(() => items.filter((i) => i.kind === 'roll'), [items]);
  const heads = useMemo(() => items.filter((i) => i.kind === 'head'), [items]);

  const inkMachines = useMemo(() => {
    const all = (inventory.machines || []).filter(
      (m) =>
        (m.channels || []).length &&
        (m.active || inks.some((i) => String(i.machine_id) === String(m.id)))
    );
    const flatbeds = all.filter((m) =>
      String(m.name)
        .toLowerCase()
        .includes('flat bed uv')
    );
    const others = all.filter(
      (m) =>
        !String(m.name)
          .toLowerCase()
          .includes('flat bed uv')
    );
    if (flatbeds.length) {
      others.push({
        ...flatbeds[0],
        name: 'Flat Bed UV (Shared)',
        is_shared_flatbed: true,
        shared_machine_ids: flatbeds.map((m) => m.id),
      });
    }
    return others;
  }, [inventory.machines, inks]);

  const headMachines = useMemo(
    () =>
      (inventory.machines || []).filter(
        (m) =>
          (m.head_types || []).length &&
          (m.active || heads.some((i) => String(i.machine_id) === String(m.id)))
      ),
    [inventory.machines, heads]
  );

  const channels = useMemo(() => {
    const set = new Set(inkMachines.flatMap((m) => m.channels || []));
    const ordered = CHANNEL_ORDER.filter((c) => set.has(c));
    if (inkMachines.some(supportsSolvent)) ordered.push('Solvent');
    return ordered;
  }, [inkMachines]);

  const headTypes = useMemo(() => {
    const set = new Set(headMachines.flatMap((m) => m.head_types || []));
    return HEAD_ORDER.filter((t) => set.has(t)).concat(
      [...set].filter((t) => !HEAD_ORDER.includes(t)).sort()
    );
  }, [headMachines]);

  const widths = useMemo(
    () =>
      [...new Set(rolls.map((i) => Number(i.width_ft)).filter((w) => w > 0))].sort(
        (a, b) => a - b
      ),
    [rolls]
  );

  const sheetStock = useMemo(
    () => rolls.filter((i) => Number(i.width_ft) <= 0),
    [rolls]
  );

  const materialNames = useMemo(
    () => [...new Set(rolls.map((i) => i.name))].sort((a, b) => a.localeCompare(b)),
    [rolls]
  );

  const currentKind = tab === 'ink' ? 'ink' : tab === 'heads' ? 'head' : 'roll';

  const [activitySearch, setActivitySearch] = useState('');

  const filteredTx = useMemo(() => {
    const byKind = (inventory.transactions || []).filter((t) => t.item_kind === currentKind);
    const q = activitySearch.trim().toLowerCase();
    if (!q) return byKind;
    return byKind.filter((t) => {
      const label = activityLabel[t.kind] || t.kind || '';
      const haystack = [
        t.machine,
        t.item_name,
        label,
        t.actor,
        t.note,
        t.width_ft,
        t.roll_length_ft,
      ]
        .filter((v) => v != null && v !== '')
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [inventory.transactions, currentKind, activitySearch]);

  const activityPage = usePagination(filteredTx, ACTIVITY_PAGE_SIZE);

  useEffect(() => {
    setActivitySearch('');
    activityPage.setPage(1);
  }, [tab, activityPage.setPage]);

  useEffect(() => {
    activityPage.setPage(1);
  }, [activitySearch, activityPage.setPage]);

  useEffect(() => {
    if (!inkMachines.length) return;
    setInkForm((prev) => {
      const machineId = prev.machine_id || inkMachines[0].id;
      const machine = inkMachines.find((m) => String(m.id) === String(machineId)) || inkMachines[0];
      const channelOpts = [
        ...(machine.channels || []),
        ...(supportsSolvent(machine) ? ['Solvent'] : []),
      ];
      const name = channelOpts.includes(prev.name) ? prev.name : channelOpts[0] || 'C';
      return { ...prev, machine_id: machine.id, name };
    });
  }, [inkMachines]);

  useEffect(() => {
    if (!headMachines.length) return;
    setHeadForm((prev) => {
      const machineId = prev.machine_id || headMachines[0].id;
      const machine =
        headMachines.find((m) => String(m.id) === String(machineId)) || headMachines[0];
      const types = machine.head_types || [];
      const name = types.includes(prev.name) ? prev.name : types[0] || '';
      return { ...prev, machine_id: machine.id, name };
    });
  }, [headMachines]);

  const notifyError = (message) => {
    setError(message);
    showToast(message, true);
  };

  const findInkMatches = (machine, channel) =>
    inks.filter(
      (i) =>
        (machine.is_shared_flatbed
          ? machine.shared_machine_ids.includes(i.machine_id)
          : String(i.machine_id) === String(machine.id)) && i.name === channel
    );

  const channelSupported = (machine, channel) =>
    channel === 'Solvent'
      ? supportsSolvent(machine)
      : (machine.channels || []).includes(channel);

  const openMovementModal = (item, action) => {
    setFormError('');
    setNote('');
    setAmount(action === 'opening' ? Number(item.opening_balance) || 0 : 1);
    setModal({ item, action });
  };

  const unitFor = (item) => {
    if (item.kind === 'ink') return 'bottle';
    if (item.kind === 'head') return 'head';
    return Number(item.width_ft) > 0 ? 'roll' : 'sheet';
  };

  const nounFor = (item) => `${unitFor(item)}s`;

  const balanceLabel = (item) => {
    const amountVal = Number(item.on_hand || 0);
    const unit = unitFor(item);
    return `${stockNumber(amountVal, 0)} ${unit}${amountVal === 1 ? '' : 's'}`;
  };

  const quickMove = async (item, action) => {
    const key = `${item.id}:${action}`;
    setBusyId(key);
    try {
      const unit = unitFor(item);
      const endpoint =
        item.kind === 'head' ? '/inventory/head-movements' : '/inventory/movements';
      await api.post(endpoint, {
        item_id: item.kind === 'head' ? item.head_item_id || item.id : item.id,
        action,
        amount: 1,
        note: action === 'usage' ? `Used 1 ${unit}` : `Added 1 ${unit}`,
      });
      showToast(action === 'usage' ? `1 ${unit} used.` : `1 ${unit} added.`);
      await load();
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to update stock');
    } finally {
      setBusyId('');
    }
  };

  const quickAddInk = async (machine, channel) => {
    const key = `add:${machine.id}:${channel}`;
    setBusyId(key);
    try {
      await api.post('/inventory/ink-quick-add', {
        machine_id: machine.id,
        name: channel,
      });
      showToast('1 bottle added.');
      await load();
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to add ink');
    } finally {
      setBusyId('');
    }
  };

  const deleteItem = (item) => {
    setConfirmAction({
      type: 'delete',
      item,
      title: 'Delete stock item',
      message: 'Delete this stock item? Activity history is kept.',
      confirmLabel: 'Delete item',
      danger: true,
    });
  };

  const submitMovement = async (e) => {
    e.preventDefault();
    if (!modal) return;
    setFormError('');
    try {
      const { item, action } = modal;
      const qty = Number(amount);
      if (action === 'opening') {
        const endpoint =
          item.kind === 'head'
            ? `/inventory/head-items/${item.head_item_id || item.id}/opening`
            : `/inventory/items/${item.id}/opening`;
        await api.post(endpoint, { opening_balance: qty });
        showToast('Opening balance updated.');
      } else {
        const endpoint =
          item.kind === 'head' ? '/inventory/head-movements' : '/inventory/movements';
        await api.post(endpoint, {
          item_id: item.kind === 'head' ? item.head_item_id || item.id : item.id,
          action,
          amount: qty,
          note,
        });
        showToast(action === 'usage' ? 'Stock usage recorded.' : 'Stock added.');
      }
      setModal(null);
      await load();
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to update stock';
      setFormError(message);
      showToast(message, true);
    }
  };

  const submitInkForm = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory/items', {
        kind: 'ink',
        machine_id: inkForm.machine_id,
        name: inkForm.name,
        opening_balance: Number(inkForm.opening_balance) || 0,
      });
      showToast('Ink stock item added.');
      setInkForm((prev) => ({ ...prev, opening_balance: 0 }));
      await load();
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to add ink stock');
    }
  };

  const submitHeadForm = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory/items', {
        kind: 'head',
        machine_id: headForm.machine_id,
        name: headForm.name,
        opening_balance: Number(headForm.opening_balance) || 0,
      });
      showToast('Printhead stock item added.');
      setHeadForm((prev) => ({ ...prev, opening_balance: 0 }));
      await load();
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to add printhead stock');
    }
  };

  const submitRollForm = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory/items', {
        kind: 'roll',
        name: rollForm.name.trim(),
        width_ft: Number(rollForm.width_ft),
        roll_length_m: Number(rollForm.roll_length_m),
        opening_balance: Number(rollForm.opening_balance) || 0,
      });
      showToast('Material size added.');
      setRollForm({ name: '', width_ft: '', roll_length_m: '30', opening_balance: 0 });
      await load();
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to add material');
    }
  };

  const initializeInk = () => {
    setConfirmAction({
      type: 'initializeInk',
      title: 'Initialize ink stock',
      message:
        'Add one opening bottle for every missing ink channel on ink-capable machines? Existing stock will stay as-is; Router and Lazer have no ink channels.',
      confirmLabel: 'Initialize ink',
      danger: false,
    });
  };

  const resetMaterials = () => {
    setConfirmAction({
      type: 'resetMaterials',
      title: 'Reset material catalog',
      message:
        'Replace the active material list with the standard catalog? Existing items will be removed from active stock and kept only in the old activity history. Each listed roll size will start with 1 roll at 30 m.',
      confirmLabel: 'Reset materials',
      danger: true,
    });
  };

  const runConfirmAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      if (confirmAction.type === 'delete') {
        const item = confirmAction.item;
        await api.delete(
          `/inventory/items/${item.kind === 'head' ? item.head_item_id || item.id : item.id}`
        );
        setConfirmAction(null);
        showToast('Stock item deleted.');
        await load();
      } else if (confirmAction.type === 'initializeInk') {
        const { data } = await api.post('/inventory/initialize-ink-stock');
        setConfirmAction(null);
        showToast(
          data.items
            ? `${data.items} ink channel${data.items === 1 ? '' : 's'} initialized.`
            : 'All supported ink channels already have stock.'
        );
        await load();
      } else if (confirmAction.type === 'resetMaterials') {
        const { data } = await api.post('/inventory/material-catalog/reset');
        setConfirmAction(null);
        showToast(`${data.items} material roll sizes added with opening stock of 1 each.`);
        await load();
      }
    } catch (err) {
      notifyError(
        err.response?.data?.message ||
          (confirmAction.type === 'delete'
            ? 'Failed to delete item'
            : confirmAction.type === 'initializeInk'
              ? 'Failed to initialize ink stock'
              : 'Failed to reset materials')
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const inkStockExports = () => {
    const machines = inkMachines;
    const channelsFor = (machine) => {
      const list = [...(machine.channels || [])];
      if (supportsSolvent(machine)) list.push('Solvent');
      return list;
    };
    const itemsFor = (machine, channel) => findInkMatches(machine, channel);
    return { machines, channelsFor, itemsFor };
  };

  const exportInkCsv = () => {
    const { machines, channelsFor, itemsFor } = inkStockExports();
    const quote = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = [];
    for (const machine of machines) {
      rows.push(['Ink', machine.name]);
      for (const channel of channelsFor(machine)) {
        const matches = itemsFor(machine, channel);
        const quantity = matches.length
          ? matches.reduce((sum, item) => sum + Number(item.on_hand || 0), 0)
          : 'NA';
        rows.push([channel, quantity]);
      }
      rows.push(['', '']);
    }
    const csv = `\uFEFF${rows.map((row) => row.map(quote).join(',')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ink-stock-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Machine-by-machine Excel table downloaded.');
  };

  const shareInkWhatsApp = () => {
    const { machines, channelsFor, itemsFor } = inkStockExports();
    const lines = [];
    for (const machine of machines) {
      lines.push(`Ink | ${machine.name}`);
      for (const channel of channelsFor(machine)) {
        const matches = itemsFor(machine, channel);
        if (!matches.length) continue;
        const qty = matches.reduce((sum, item) => sum + Number(item.on_hand || 0), 0);
        lines.push(`${channel} | ${qty}`);
      }
      lines.push('');
    }
    const text = `Print Floor ink stock · ${new Date().toLocaleDateString('en-IN')}\n\n${lines.join('\n').trim()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const shareMachineWhatsApp = (machineKey) => {
    const { machines, channelsFor, itemsFor } = inkStockExports();
    const machine = machines.find(
      (m) => (m.is_shared_flatbed ? 'shared' : String(m.id)) === String(machineKey)
    );
    if (!machine) return;
    const lines = [`Ink | ${machine.name}`];
    let count = 0;
    for (const channel of channelsFor(machine)) {
      const matches = itemsFor(machine, channel);
      if (!matches.length) continue;
      const qty = matches.reduce((sum, item) => sum + Number(item.on_hand || 0), 0);
      lines.push(`${channel} | ${qty}`);
      count += 1;
    }
    if (!count) lines.push('No recorded ink stock');
    const text = `Print Floor ink stock · ${new Date().toLocaleDateString('en-IN')}\n\n${lines.join('\n')}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const renderActions = (item) => {
    const unit = unitFor(item);
    return (
      <div className="actions">
        {isAdmin ? (
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            title="Set opening stock"
            onClick={() => openMovementModal(item, 'opening')}
          >
            Set
          </button>
        ) : null}
        {isAdmin ? (
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            title={`Add 1 ${unit}`}
            disabled={busyId === `${item.id}:addition`}
            onClick={() => quickMove(item, 'addition')}
          >
            ＋
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-primary btn-sm"
          title={`Use 1 ${unit}`}
          disabled={busyId === `${item.id}:usage`}
          onClick={() => quickMove(item, 'usage')}
        >
          Use
        </button>
        {isAdmin ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            title="Delete stock item"
            onClick={() => deleteItem(item)}
          >
            ×
          </button>
        ) : null}
      </div>
    );
  };

  const selectedInkMachine =
    inkMachines.find((m) => String(m.id) === String(inkForm.machine_id)) || inkMachines[0];
  const inkChannelOptions = selectedInkMachine
    ? [
        ...(selectedInkMachine.channels || []),
        ...(supportsSolvent(selectedInkMachine) ? ['Solvent'] : []),
      ]
    : CHANNEL_ORDER;

  const selectedHeadMachine =
    headMachines.find((m) => String(m.id) === String(headForm.machine_id)) || headMachines[0];

  const modalTitle =
    modal?.action === 'usage'
      ? 'Record stock usage'
      : modal?.action === 'addition'
        ? 'Add to stock'
        : 'Set opening balance';

  const modalSubtitle = (() => {
    if (!modal) return '';
    const { item } = modal;
    if (item.kind === 'ink') {
      return `${item.machine} · ${item.name} · ${bottleLitres(item.machine)} per bottle`;
    }
    if (item.kind === 'head') {
      return `${item.machine} · ${item.name} printhead`;
    }
    if (Number(item.width_ft) > 0) {
      return `${item.name} · ${stockNumber(item.width_ft)} ft × ${metresLabel(item) || '0'} m`;
    }
    return `${item.name} · Sheet / size not recorded`;
  })();

  const amountLabel = (() => {
    if (!modal) return '';
    const noun = nounFor(modal.item);
    if (modal.action === 'usage') return `${noun[0].toUpperCase()}${noun.slice(1)} used`;
    if (modal.action === 'addition') return `${noun[0].toUpperCase()}${noun.slice(1)} received`;
    return `Opening balance (${noun})`;
  })();

  const txRows = activityPage.pageItems.map((t) => {
    const delta = Number(t.quantity_delta || 0);
    const unit =
      t.item_kind === 'ink'
        ? 'bottle'
        : t.item_kind === 'head'
          ? 'head'
          : Number(t.width_ft) > 0
            ? 'roll'
            : 'sheet';
    const qty = `${delta < 0 ? '−' : '+'}${stockNumber(Math.abs(delta), 0)} ${unit}${
      Math.abs(delta) === 1 ? '' : 's'
    }`;
    const itemLabel =
      t.item_kind === 'ink' || t.item_kind === 'head'
        ? `${t.machine} · ${t.item_name}`
        : Number(t.width_ft) > 0
          ? `${t.item_name} · ${stockNumber(t.width_ft)} ft × ${stockNumber(
              Number(t.roll_length_ft) / FT_PER_M
            )} m`
          : `${t.item_name} · Sheet / size not recorded`;
    return (
      <tr key={t.id}>
        <td>
          <b>{itemLabel}</b>
        </td>
        <td>{activityLabel[t.kind] || t.kind}</td>
        <td>{qty}</td>
        <td>{t.actor || '—'}</td>
        <td>{formatDateTime(t.created_at_iso || (t.created_at ? t.created_at * 1000 : null))}</td>
        <td>{t.note || '—'}</td>
      </tr>
    );
  });

  return (
    <Layout crumb="Stock inventory">
      <div className="stock-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Inventory control</div>
          <h1>Stock inventory</h1>
          <p>
            Admins manage opening balances and additions. Operators record ink, printhead and
            material usage.
          </p>
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="inventory-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'ink'}
          className={`inventory-tab${tab === 'ink' ? ' active' : ''}`}
          onClick={() => setTab('ink')}
        >
          Ink inventory <span>{inks.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'material'}
          className={`inventory-tab${tab === 'material' ? ' active' : ''}`}
          onClick={() => setTab('material')}
        >
          Material inventory <span>{rolls.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'heads'}
          className={`inventory-tab${tab === 'heads' ? ' active' : ''}`}
          onClick={() => setTab('heads')}
        >
          Printhead inventory <span>{heads.length}</span>
        </button>
      </div>

      {tab === 'ink' ? (
        <>
          {isAdmin ? (
            <details className="panel inventory-entry inventory-add-details">
              <summary className="inventory-add-summary">＋ Add ink stock item</summary>
              <form className="panel-body inline-cost-form" onSubmit={submitInkForm}>
                <div className="form-grid">
                  <div className="form-row">
                    <label>Machine *</label>
                    <select
                      className="field"
                      required
                      value={inkForm.machine_id}
                      onChange={(e) => {
                        const machine =
                          inkMachines.find((m) => String(m.id) === e.target.value) ||
                          inkMachines[0];
                        const opts = [
                          ...(machine?.channels || []),
                          ...(supportsSolvent(machine) ? ['Solvent'] : []),
                        ];
                        setInkForm({
                          ...inkForm,
                          machine_id: e.target.value,
                          name: opts[0] || 'C',
                        });
                      }}
                    >
                      {inkMachines.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label>Ink *</label>
                    <select
                      className="field"
                      required
                      value={inkForm.name}
                      onChange={(e) => setInkForm({ ...inkForm, name: e.target.value })}
                    >
                      {inkChannelOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label>Opening bottles *</label>
                    <input
                      className="field"
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={inkForm.opening_balance}
                      onChange={(e) =>
                        setInkForm({ ...inkForm, opening_balance: e.target.value })
                      }
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!inkMachines.length}>
                  ＋ Add stock item
                </button>
              </form>
            </details>
          ) : null}

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Ink stock by machine</h2>
                <p>Initialize missing supported channels with one bottle. Existing stock is kept.</p>
              </div>
              <div className="actions">
                <button type="button" className="btn btn-quiet btn-sm" onClick={shareInkWhatsApp}>
                  Share by WhatsApp
                </button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={exportInkCsv}>
                  Export Excel table
                </button>
                {isAdmin ? (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={initializeInk}>
                    Set one bottle for each ink
                  </button>
                ) : null}
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table ink-matrix">
                <thead>
                  <tr>
                    <th>Ink</th>
                    {inkMachines.length ? (
                      inkMachines.map((m) => (
                        <th key={m.is_shared_flatbed ? 'shared' : m.id}>
                          {m.name}
                          <small>{bottleLitres(m.name)} / bottle</small>
                          <button
                            type="button"
                            className="btn btn-quiet btn-sm ink-machine-whatsapp"
                            aria-label={`Share ${m.name} ink stock by WhatsApp`}
                            onClick={() =>
                              shareMachineWhatsApp(m.is_shared_flatbed ? 'shared' : m.id)
                            }
                          >
                            WhatsApp
                          </button>
                        </th>
                      ))
                    ) : (
                      <th>Machines</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {channels.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(2, inkMachines.length + 1)}>
                        <div className="empty">
                          <strong>No ink stock yet</strong>
                          {isAdmin
                            ? 'Add an ink channel and opening bottle count.'
                            : 'Ask an admin to add ink stock.'}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    channels.map((channel) => (
                      <tr key={channel}>
                        <th scope="row">
                          <b>{channel}</b>
                        </th>
                        {inkMachines.map((machine) => {
                          const matches = findInkMatches(machine, channel);
                          const balance = matches.reduce(
                            (sum, i) => sum + Number(i.on_hand || 0),
                            0
                          );
                          const item = matches[0]
                            ? machine.is_shared_flatbed
                              ? { ...matches[0], on_hand: balance }
                              : matches[0]
                            : null;
                          const supports = channelSupported(machine, channel);
                          return (
                            <td key={machine.is_shared_flatbed ? 'shared' : machine.id}>
                              {item ? (
                                <div className="ink-stock-cell">
                                  <b>
                                    {stockNumber(balance, 0)} <small>btl</small>
                                  </b>
                                  {renderActions(item)}
                                </div>
                              ) : isAdmin && supports ? (
                                <button
                                  type="button"
                                  className="btn btn-quiet btn-sm"
                                  title="Add 1 bottle"
                                  disabled={busyId === `add:${machine.id}:${channel}`}
                                  onClick={() => quickAddInk(machine, channel)}
                                >
                                  ＋
                                </button>
                              ) : (
                                <span className="ink-stock-missing">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      {tab === 'heads' ? (
        <>
          {isAdmin ? (
            <details className="panel inventory-entry inventory-add-details">
              <summary className="inventory-add-summary">＋ Add printhead stock item</summary>
              <form className="panel-body inline-cost-form" onSubmit={submitHeadForm}>
                <div className="form-grid">
                  <div className="form-row">
                    <label>Machine *</label>
                    <select
                      className="field"
                      required
                      value={headForm.machine_id}
                      onChange={(e) => {
                        const machine =
                          headMachines.find((m) => String(m.id) === e.target.value) ||
                          headMachines[0];
                        setHeadForm({
                          ...headForm,
                          machine_id: e.target.value,
                          name: machine?.head_types?.[0] || '',
                        });
                      }}
                    >
                      {headMachines.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label>Head type *</label>
                    <select
                      className="field"
                      required
                      value={headForm.name}
                      onChange={(e) => setHeadForm({ ...headForm, name: e.target.value })}
                    >
                      {(selectedHeadMachine?.head_types || []).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label>Opening balance (heads) *</label>
                    <input
                      className="field"
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={headForm.opening_balance}
                      onChange={(e) =>
                        setHeadForm({ ...headForm, opening_balance: e.target.value })
                      }
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={!headMachines.length}
                >
                  ＋ Add stock item
                </button>
              </form>
            </details>
          ) : null}

          <section className="panel">
            <div className="table-wrap">
              <table className="data-table ink-matrix head-matrix">
                <thead>
                  <tr>
                    <th>Head type</th>
                    {headMachines.length ? (
                      headMachines.map((m) => (
                        <th key={m.id}>
                          {m.name}
                          <small>Printhead stock</small>
                        </th>
                      ))
                    ) : (
                      <th>Machines</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {headTypes.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(2, headMachines.length + 1)}>
                        <div className="empty">
                          <strong>No printhead stock yet</strong>
                          {isAdmin
                            ? 'Add a head type and opening count.'
                            : 'Ask an admin to add printhead stock.'}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    headTypes.map((type) => (
                      <tr key={type}>
                        <th scope="row">
                          <b>{type}</b>
                        </th>
                        {headMachines.map((machine) => {
                          const item = heads.find(
                            (i) =>
                              String(i.machine_id) === String(machine.id) && i.name === type
                          );
                          return (
                            <td key={machine.id}>
                              {item ? (
                                <div className="ink-stock-cell">
                                  <b>
                                    {stockNumber(item.on_hand, 0)} <small>pcs</small>
                                  </b>
                                  {renderActions(item)}
                                </div>
                              ) : isAdmin ? (
                                <button
                                  type="button"
                                  className="btn btn-quiet btn-sm"
                                  onClick={async () => {
                                    try {
                                      await api.post('/inventory/items', {
                                        kind: 'head',
                                        machine_id: machine.id,
                                        name: type,
                                        opening_balance: 0,
                                      });
                                      showToast('Printhead stock item added.');
                                      await load();
                                    } catch (err) {
                                      notifyError(
                                        err.response?.data?.message || 'Failed to add printhead'
                                      );
                                    }
                                  }}
                                >
                                  ＋ Add
                                </button>
                              ) : (
                                <span className="ink-stock-missing">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      {tab === 'material' ? (
        <>
          {isAdmin ? (
            <section className="panel inventory-entry">
              <div className="panel-head">
                <div>
                  <h2>Add material size</h2>
                  <p>Add each material width and roll length as a stock item.</p>
                </div>
              </div>
              <form className="panel-body inline-cost-form" onSubmit={submitRollForm}>
                <div className="form-grid">
                  <div className="form-row">
                    <label>Material name *</label>
                    <input
                      className="field"
                      required
                      placeholder="e.g. Vinyl"
                      value={rollForm.name}
                      onChange={(e) => setRollForm({ ...rollForm, name: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label>Roll width (ft) *</label>
                    <input
                      className="field"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      placeholder="3"
                      value={rollForm.width_ft}
                      onChange={(e) => setRollForm({ ...rollForm, width_ft: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label>Standard roll length (metres) *</label>
                    <input
                      className="field"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      placeholder="30"
                      value={rollForm.roll_length_m}
                      onChange={(e) =>
                        setRollForm({ ...rollForm, roll_length_m: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-row">
                    <label>Opening balance (rolls) *</label>
                    <input
                      className="field"
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={rollForm.opening_balance}
                      onChange={(e) =>
                        setRollForm({ ...rollForm, opening_balance: e.target.value })
                      }
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  ＋ Add material size
                </button>
              </form>
            </section>
          ) : null}

          <section className="panel">
            {isAdmin ? (
              <div className="panel-head">
                <div>
                  <h2>Material stock by width</h2>
                  <p>Replace all active material stock with the requested list, one roll per size.</p>
                </div>
                <button type="button" className="btn btn-danger btn-sm" onClick={resetMaterials}>
                  Replace material list
                </button>
              </div>
            ) : null}
            <div className="table-wrap material-table-wrap">
              <table className="data-table material-stock-matrix">
                <thead>
                  <tr>
                    <th>Material</th>
                    {widths.length
                      ? widths.map((w) => (
                          <th key={w}>{stockNumber(w)} ft width</th>
                        ))
                      : sheetStock.length
                        ? null
                        : [<th key="empty">Roll widths</th>]}
                    {sheetStock.length ? <th>Sheets / size not recorded</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {materialNames.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(2, widths.length + 1)}>
                        <div className="empty">
                          <strong>No material stock yet</strong>
                          {isAdmin
                            ? 'Add a material size using the form above.'
                            : 'Ask an admin to add material stock.'}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    materialNames.map((name) => (
                      <tr key={name}>
                        <th scope="row">
                          <b>{name}</b>
                        </th>
                        {widths.map((width) => {
                          const matches = rolls.filter(
                            (i) => i.name === name && Number(i.width_ft) === width
                          );
                          return (
                            <td key={width}>
                              {matches.length ? (
                                matches.map((i) => (
                                  <div className="material-stock-cell" key={i.id}>
                                    <b>{stockNumber(i.on_hand, 0)} rolls</b>
                                    <small>{metresLabel(i) || '0'} m roll</small>
                                    {renderActions(i)}
                                  </div>
                                ))
                              ) : isAdmin ? (
                                <button
                                  type="button"
                                  className="btn btn-quiet btn-sm"
                                  onClick={() => {
                                    setRollForm({
                                      name,
                                      width_ft: String(width),
                                      roll_length_m: '30',
                                      opening_balance: 0,
                                    });
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                >
                                  ＋ Add
                                </button>
                              ) : (
                                <span className="ink-stock-missing">—</span>
                              )}
                            </td>
                          );
                        })}
                        {sheetStock.length ? (
                          <td>
                            {sheetStock.filter((i) => i.name === name).length ? (
                              sheetStock
                                .filter((i) => i.name === name)
                                .map((i) => (
                                  <div className="material-stock-cell" key={i.id}>
                                    <b>{stockNumber(i.on_hand, 0)} sheets</b>
                                    <small>
                                      {metresLabel(i)
                                        ? `${metresLabel(i)} m length`
                                        : 'Size not recorded'}
                                    </small>
                                    {renderActions(i)}
                                  </div>
                                ))
                            ) : (
                              <span className="ink-stock-missing">—</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      <section className="panel inventory-history">
        <div className="panel-head inventory-activity-head">
          <div>
            <h2>
              {tab === 'ink' ? 'Ink' : tab === 'heads' ? 'Printhead' : 'Material'} activity
            </h2>
            <p>Latest opening balances, additions and usage entries</p>
          </div>
          <label className="search inventory-activity-search">
            <input
              className="field"
              type="search"
              placeholder={
                tab === 'ink'
                  ? 'Search ink activity…'
                  : tab === 'heads'
                    ? 'Search printhead activity…'
                    : 'Search material activity…'
              }
              value={activitySearch}
              onChange={(e) => setActivitySearch(e.target.value)}
              aria-label="Search activity"
            />
          </label>
        </div>
        <div className="table-wrap">
          <table className="data-table" style={{ minWidth: 800 }}>
            <thead>
              <tr>
                <th>Stock item</th>
                <th>Activity</th>
                <th>Quantity</th>
                <th>By</th>
                <th>Date</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {txRows.length ? (
                txRows
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">
                      {activitySearch.trim() ? (
                        <>
                          <strong>No activity found</strong>
                          Try a different search.
                        </>
                      ) : (
                        <>
                          {tab === 'ink' ? 'Ink' : tab === 'heads' ? 'Printhead' : 'Material'}{' '}
                          activity will appear here.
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
          page={activityPage.page}
          pageCount={activityPage.pageCount}
          total={activityPage.total}
          from={activityPage.from}
          to={activityPage.to}
          onPageChange={activityPage.setPage}
          showControls={activityPage.showControls}
        />
      </section>

      {modal ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setModal(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2>{modalTitle}</h2>
                <p>{modalSubtitle}</p>
              </div>
            </div>
            <form className="modal-form" onSubmit={submitMovement}>
              <div className="form-row">
                <label>{amountLabel} *</label>
                <input
                  className="field"
                  type="number"
                  min={modal.action === 'opening' ? 0 : 1}
                  step="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <span className="hint">
                  Current balance: {balanceLabel(modal.item)}
                  {modal.action === 'usage' ? '. Usage cannot exceed stock on hand.' : ''}
                </span>
              </div>
              {modal.action !== 'opening' ? (
                <div className="form-row">
                  <label>Note</label>
                  <input
                    className="field"
                    maxLength={300}
                    placeholder="Optional: job or reason"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              ) : null}
              {formError ? <p className="form-error">{formError}</p> : null}
              <div className="modal-actions">
                <button type="button" className="btn btn-quiet" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {modalTitle}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title || 'Please confirm'}
        message={confirmAction?.message || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Confirm'}
        danger={Boolean(confirmAction?.danger)}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
        onConfirm={runConfirmAction}
      />
      </div>
    </Layout>
  );
}
