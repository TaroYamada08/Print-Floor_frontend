import { useEffect, useMemo, useState } from 'react';
import Layout from '../../components/Layout';
import api from '../../lib/api';

const emptyUsage = {};

const rateUnitMl = (rateUnit, machineName = '') => {
  const fromUnit = String(rateUnit || '').match(/([\d.]+)\s*L/i);
  if (fromUnit) return Math.round(Number(fromUnit[1]) * 1000) || 1000;
  // Live client hardcodes Latex 1500 as 5 L bottles.
  if (String(machineName).toLowerCase().includes('hp latex 1500')) return 5000;
  return 1000;
};

const formatPieces = (n) => Number(n || 0).toLocaleString();

const formatInkLiters = (liters) =>
  Number(liters || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

const formatInkCost = (cost) =>
  `₹${Number(cost || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function Calculator() {
  const [machines, setMachines] = useState([]);
  const [yieldForm, setYieldForm] = useState({
    artworkWidth: '',
    artworkHeight: '',
    rollWidthFt: '',
    rollLengthM: '',
  });
  const [machineId, setMachineId] = useState('');
  const [pieces, setPieces] = useState(1);
  const [usage, setUsage] = useState(emptyUsage);

  useEffect(() => {
    const load = async () => {
      const { data } = await api.get('/costing/options');
      const active = (data.machine_inks || []).filter((m) => m.active && m.costing_enabled);
      setMachines(active);
      if (active[0]) {
        setMachineId(String(active[0].id));
        setUsage({});
      }
    };
    load().catch(() => {});
  }, []);

  const selectedMachine = useMemo(
    () => machines.find((m) => String(m.id) === String(machineId)) || null,
    [machines, machineId]
  );

  const channels = selectedMachine?.channels || [];

  const yieldResult = useMemo(() => {
    const aw = Number(yieldForm.artworkWidth) || 0;
    const ah = Number(yieldForm.artworkHeight) || 0;
    const rw = (Number(yieldForm.rollWidthFt) || 0) * 12;
    const rl = (Number(yieldForm.rollLengthM) || 0) * 3.280839895 * 12;
    let piecesPerRoll = 0;
    if (aw > 0 && ah > 0 && rw > 0 && rl > 0) {
      piecesPerRoll = Math.max(
        Math.floor(rw / aw) * Math.floor(rl / ah),
        Math.floor(rw / ah) * Math.floor(rl / aw)
      );
    }
    const rollLengthFt = rl / 12;
    return { piecesPerRoll, rollLengthFt };
  }, [yieldForm]);

  const inkResult = useMemo(() => {
    const qty = Number(pieces) || 0;
    let totalMl = 0;
    let cost = 0;
    const unit = rateUnitMl(selectedMachine?.rate_unit, selectedMachine?.name);
    channels.forEach((ch) => {
      const ml = Math.max(0, Number(usage[ch.name] || 0)) * qty;
      totalMl += ml;
      cost += (ml / unit) * (Number(ch.rate_per_unit) || 0);
    });
    return { liters: totalMl / 1000, cost };
  }, [pieces, usage, channels, selectedMachine]);

  const onMachineChange = (id) => {
    setMachineId(id);
    setUsage({});
  };

  const conversionText =
    Number(yieldForm.rollLengthM) > 0
      ? `${formatPieces(yieldResult.rollLengthFt)} ft roll length after conversion.`
      : 'Roll length converts from metres to feet.';

  return (
    <Layout crumb="Calculator">
      <div className="calculator-page">
        <section className="panel admin-calculator">
          <div className="panel-head">
            <div>
              <h2>Production calculator</h2>
              <p>Estimate pieces per roll and ink use before starting a job.</p>
            </div>
          </div>

          <div className="panel-body calculator-panel-body">
            <div className="calculator-grid">
            <section>
              <h3>Material yield</h3>
              <div className="form-grid">
                <div className="form-row">
                  <label htmlFor="calc-art-w">Artwork width (in)</label>
                  <input
                    id="calc-art-w"
                    className="field calc-input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={yieldForm.artworkWidth}
                    onChange={(e) =>
                      setYieldForm({ ...yieldForm, artworkWidth: e.target.value })
                    }
                  />
                </div>
                <div className="form-row">
                  <label htmlFor="calc-art-h">Artwork height (in)</label>
                  <input
                    id="calc-art-h"
                    className="field calc-input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={yieldForm.artworkHeight}
                    onChange={(e) =>
                      setYieldForm({ ...yieldForm, artworkHeight: e.target.value })
                    }
                  />
                </div>
                <div className="form-row">
                  <label htmlFor="calc-roll-w">Roll width (ft)</label>
                  <input
                    id="calc-roll-w"
                    className="field calc-input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={yieldForm.rollWidthFt}
                    onChange={(e) =>
                      setYieldForm({ ...yieldForm, rollWidthFt: e.target.value })
                    }
                  />
                </div>
                <div className="form-row">
                  <label htmlFor="calc-roll-l">Roll length (metres)</label>
                  <input
                    id="calc-roll-l"
                    className="field calc-input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={yieldForm.rollLengthM}
                    onChange={(e) =>
                      setYieldForm({ ...yieldForm, rollLengthM: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="calc-result">
                <span>Estimated pieces per roll</span>
                <strong>
                  {yieldResult.piecesPerRoll ? formatPieces(yieldResult.piecesPerRoll) : '—'}
                </strong>
                <small>{conversionText}</small>
              </div>
            </section>

            <section>
              <h3>Ink usage and cost</h3>
              <div className="form-row">
                <label htmlFor="ink-calc-machine">Machine</label>
                <select
                  id="ink-calc-machine"
                  className="field"
                  value={machineId}
                  onChange={(e) => onMachineChange(e.target.value)}
                >
                  {machines.length ? (
                    machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))
                  ) : (
                    <option value="">No costing machine configured</option>
                  )}
                </select>
              </div>
              <div className="form-row">
                <label htmlFor="ink-calc-qty">Number of pieces</label>
                <input
                  id="ink-calc-qty"
                  className="field calc-input"
                  type="number"
                  min="0"
                  step="1"
                  value={pieces}
                  onChange={(e) => setPieces(e.target.value)}
                />
              </div>
              <div className="form-grid" id="ink-calc-channels">
                {channels.map((ch) => (
                  <div key={ch.name} className="form-row">
                    <label htmlFor={`ink-usage-${ch.name}`}>{ch.name} · ml per piece</label>
                    <input
                      id={`ink-usage-${ch.name}`}
                      className="field calc-input ink-calc-usage"
                      type="number"
                      min="0"
                      step="0.001"
                      value={usage[ch.name] ?? ''}
                      onChange={(e) =>
                        setUsage((prev) => ({ ...prev, [ch.name]: e.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>
              <div className="calc-result">
                <span>Total ink</span>
                <strong>{formatInkLiters(inkResult.liters)} L</strong>
                <small>Estimated ink cost: {formatInkCost(inkResult.cost)}</small>
              </div>
            </section>
            </div>
          </div>
        </section>
      </div>
    </Layout>
  );
}
