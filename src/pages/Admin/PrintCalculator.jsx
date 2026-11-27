import { useEffect, useMemo, useState } from 'react';
import Layout from '../../components/Layout';
import TablePagination from '../../components/TablePagination';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import usePagination from '../../hooks/usePagination';
import api from '../../lib/api';
import { formatDateTime, formatNumber } from '../../lib/format';

const TABLE_PAGE_SIZE = 5;

const printCalcNumber = (n) =>
  Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function printCalcLayouts(artW, artH, rollW) {
  if (!(artW > 0 && artH > 0 && rollW > 0)) return [];
  return [
    { label: `${printCalcNumber(artW)} × ${printCalcNumber(artH)} in`, across: artW, along: artH },
    { label: `${printCalcNumber(artH)} × ${printCalcNumber(artW)} in`, across: artH, along: artW },
  ]
    .map((x) => {
      const pieces = Math.floor((rollW + 1e-9) / x.across);
      const waste = Math.max(0, rollW - pieces * x.across);
      return {
        ...x,
        pieces,
        waste,
        acceptable: waste <= 6 + 1e-9,
      };
    })
    .sort((a, b) => b.pieces - a.pieces || a.waste - b.waste);
}

function PrintRollDiagram({ rollW, layout }) {
  const width = 1000;
  const count = layout.pieces;
  const scale = width / rollW;
  const unit = scale * layout.across;
  const used = count * unit;
  const waste = Math.max(0, width - used);
  const shown = Math.min(count, 30);
  // Keep orientation readable: taller when "along" > "across", flatter otherwise.
  const artHeight = Math.min(
    Math.max(96 * (layout.along / Math.max(layout.across, 0.01)), 88),
    220
  );
  const top = 12;
  const height = top + artHeight + 28;
  const parts = [];
  const labelSize = artHeight > 100 ? 18 : 15;

  for (let i = 0; i < shown; i += 1) {
    const x = i * unit;
    parts.push(
      <rect
        key={`r-${i}`}
        x={x.toFixed(2)}
        y={top}
        width={Math.max(0, unit - 1.2).toFixed(2)}
        height={artHeight.toFixed(2)}
        rx="3"
        fill="#e9f4ee"
        stroke="#217451"
        strokeWidth="2"
      />
    );
    if (unit > 40) {
      parts.push(
        <text
          key={`t-${i}`}
          x={(x + unit / 2).toFixed(2)}
          y={(top + artHeight / 2 + 5).toFixed(2)}
          textAnchor="middle"
          fontSize={labelSize}
          fontWeight="700"
          fill="#18392c"
        >
          {i + 1}
        </text>
      );
    }
  }

  if (count > shown) {
    const x = shown * unit;
    const span = (count - shown) * unit;
    parts.push(
      <rect
        key="more-r"
        x={x.toFixed(2)}
        y={top}
        width={span.toFixed(2)}
        height={artHeight.toFixed(2)}
        rx="3"
        fill="#d7ecdf"
        stroke="#217451"
        strokeWidth="2"
      />,
      <text
        key="more-t"
        x={(x + span / 2).toFixed(2)}
        y={(top + artHeight / 2 + 5).toFixed(2)}
        textAnchor="middle"
        fontSize={labelSize}
        fontWeight="700"
        fill="#18392c"
      >
        +{count - shown}
      </text>
    );
  }

  // Red end strip only when leftover exceeds the 6 in allowance.
  if (waste > 0 && !layout.acceptable) {
    parts.push(
      <rect
        key="waste-r"
        x={used.toFixed(2)}
        y={top}
        width={waste.toFixed(2)}
        height={artHeight.toFixed(2)}
        fill="#fee2e2"
        stroke="#c53030"
        strokeWidth="2"
      />,
      <text
        key="waste-t"
        x={(used + waste / 2).toFixed(2)}
        y={(top + artHeight / 2 + 5).toFixed(2)}
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fill="#c53030"
      >
        {printCalcNumber(layout.waste)} in waste
      </text>
    );
  } else if (waste > 0) {
    parts.push(
      <rect
        key="waste-r"
        x={used.toFixed(2)}
        y={top}
        width={waste.toFixed(2)}
        height={artHeight.toFixed(2)}
        fill="#f3f7f4"
        stroke="#9aaba0"
        strokeWidth="1.5"
      />
    );
  }

  if (count === 0) {
    parts.push(
      <text
        key="none"
        x="500"
        y={(top + artHeight / 2 + 5).toFixed(2)}
        textAnchor="middle"
        fontSize="16"
        fill="#c53030"
      >
        No print fits across this width
      </text>
    );
  }

  return (
    <svg
      className="print-roll-diagram"
      role="img"
      aria-label={`${count} prints across a ${printCalcNumber(rollW)} inch roll, each ${printCalcNumber(layout.across)} inches across by ${printCalcNumber(layout.along)} inches along the roll, with ${printCalcNumber(layout.waste)} inches unused`}
      viewBox={`0 0 ${width} ${height.toFixed(2)}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect
        x="1"
        y={top}
        width="998"
        height={artHeight.toFixed(2)}
        fill="#fff"
        stroke="#728078"
        strokeWidth="2"
      />
      {parts}
      <text x="2" y={(height - 4).toFixed(2)} fontSize="12" fill="#64736b">
        0 in
      </text>
      <text
        x="998"
        y={(height - 4).toFixed(2)}
        textAnchor="end"
        fontSize="12"
        fill="#64736b"
      >
        {printCalcNumber(rollW)} in roll width
      </text>
    </svg>
  );
}

export default function PrintCalculator() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({ width: '36', height: '24', rollWidth: '120' });
  const [rollWidths, setRollWidths] = useState([]);
  const [history, setHistory] = useState([]);
  const [newWidth, setNewWidth] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data } = await api.get('/print-calculator');
    setRollWidths(data.roll_widths || []);
    setHistory(data.history || []);
  };

  useEffect(() => {
    load().catch((err) =>
      showToast(err.response?.data?.message || 'Failed to load print calculator', true)
    );
  }, []);

  const artW = Number(form.width) || 0;
  const artH = Number(form.height) || 0;
  const rollW = Number(form.rollWidth) || 0;
  const layouts = useMemo(() => printCalcLayouts(artW, artH, rollW), [artW, artH, rollW]);
  const best = layouts[0];

  const suggestionRows = useMemo(() => {
    const saved = (rollWidths || [])
      .map((row) => {
        const roll = Number(row.width_in);
        const layout = printCalcLayouts(artW, artH, roll)[0];
        return layout ? { roll, layout } : null;
      })
      .filter(Boolean);

    const preferred = [...saved].sort(
      (a, b) =>
        Number(a.layout.acceptable ? 0 : 1) - Number(b.layout.acceptable ? 0 : 1) ||
        b.layout.pieces - a.layout.pieces ||
        a.layout.waste - b.layout.waste ||
        a.roll - b.roll
    )[0];

    return {
      preferred,
      rows: saved.sort((a, b) => a.roll - b.roll),
    };
  }, [rollWidths, artW, artH]);

  const suggestionsPage = usePagination(suggestionRows.rows, TABLE_PAGE_SIZE);
  const historyPage = usePagination(history, TABLE_PAGE_SIZE);

  const saveLayouts = async () => {
    if (!layouts.length) {
      showToast('Enter valid artwork dimensions and roll width first.', true);
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/print-calculator/history', {
        art_width_in: artW,
        art_height_in: artH,
        roll_width_in: rollW,
      });
      await load();
      showToast(`${data.saved || layouts.length} layouts saved to Admin history.`);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save layouts', true);
    } finally {
      setSaving(false);
    }
  };

  const addRollWidth = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      await api.post('/print-calculator/roll-widths', { width_in: Number(newWidth) });
      setNewWidth('');
      await load();
      showToast(`Roll width ${newWidth} in added.`);
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to add roll width';
      setFormError(message);
      showToast(message, true);
    }
  };

  return (
    <Layout crumb="Print Calculator">
      <div className="print-calculator-page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Layout planning</p>
            <h1>Print Calculator</h1>
            <p>Compare both artwork orientations across a manually entered roll width.</p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={saveLayouts}
            disabled={saving}
          >
            Save both layouts to Admin history
          </button>
        </div>

        <div className="print-calc-grid">
          <section className="panel print-calc-inputs">
            <div className="panel-head">
              <div>
                <h2>Artwork and roll size</h2>
                <p>Enter dimensions in inches, regardless of material.</p>
              </div>
            </div>
            <div className="panel-body">
              <div className="form-grid print-calc-fields">
                <div className="form-row">
                  <label htmlFor="print-art-width">Artwork width (in)</label>
                  <input
                    id="print-art-width"
                    className="field print-calc-input"
                    type="number"
                    min="0.01"
                    max="1000"
                    step="0.01"
                    value={form.width}
                    onChange={(e) => setForm({ ...form, width: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label htmlFor="print-art-height">Artwork height (in)</label>
                  <input
                    id="print-art-height"
                    className="field print-calc-input"
                    type="number"
                    min="0.01"
                    max="1000"
                    step="0.01"
                    value={form.height}
                    onChange={(e) => setForm({ ...form, height: e.target.value })}
                  />
                </div>
                <div className="form-row print-calc-roll-field">
                  <label htmlFor="print-roll-width">Roll width (in)</label>
                  <input
                    id="print-roll-width"
                    className="field print-calc-input"
                    type="number"
                    min="0.01"
                    max="1000"
                    step="0.01"
                    value={form.rollWidth}
                    onChange={(e) => setForm({ ...form, rollWidth: e.target.value })}
                  />
                </div>
              </div>
              <p className="hint">
                A roll width below 6 in leftover is acceptable. More than 6 in is flagged red. Roll
                length is ignored.
              </p>
            </div>
          </section>

          <section className="panel print-calc-callout">
            <div className="panel-head">
              <div>
                <h2>How to read the layout</h2>
              </div>
            </div>
            <div className="panel-body">
              <p>
                Each green rectangle is one print. The red end strip shows unused roll width when it
                exceeds the 6 in allowance. The calculator recommends the orientation that fits the
                most prints across. Both orientations remain visible for comparison.
              </p>
            </div>
          </section>
        </div>

        {layouts.length && best ? (
          <section
            className={`panel print-best-result ${best.acceptable ? 'waste-ok' : 'waste-high'}`}
          >
            <div className="panel-body">
              <div className="print-best-copy">
                <span className="eyebrow">Recommended placement</span>
                <h2>{best.label} across the roll</h2>
                <p>
                  {best.pieces} print{best.pieces === 1 ? '' : 's'} fit across{' '}
                  {printCalcNumber(rollW)} in · {printCalcNumber(best.waste)} in unused
                </p>
              </div>
              <strong>{best.acceptable ? 'Acceptable waste' : 'Waste over 6 in'}</strong>
            </div>
          </section>
        ) : (
          <section className="panel print-best-result print-best-empty">
            <div className="panel-body">
              <div className="print-best-copy">
                <span className="eyebrow">Recommended placement</span>
                <h2>Enter dimensions</h2>
                <p>Results appear once artwork and roll width are set.</p>
              </div>
            </div>
          </section>
        )}

        <div className="print-layout-results">
          {!layouts.length ? (
            <div className="empty">
              <strong>Enter artwork dimensions and a roll width</strong>
              All measurements are in inches.
            </div>
          ) : (
            <div className="print-layout-grid">
              {layouts.map((layout, index) => (
                <article
                  key={layout.label}
                  className={`print-layout-card${index === 0 ? ' is-recommended' : ''}`}
                >
                  <div className="print-layout-heading">
                    <div>
                      <h3>{layout.label} across roll</h3>
                      <small>
                        {layout.pieces} across · {printCalcNumber(layout.waste)} in unused
                      </small>
                    </div>
                    {index === 0 ? (
                      <span className="print-recommended-tag">Best fit</span>
                    ) : null}
                  </div>
                  <PrintRollDiagram rollW={rollW} layout={layout} />
                  <p className={layout.acceptable ? 'waste-ok' : 'waste-high'}>
                    {layout.acceptable ? 'Within the 6 in allowance' : 'Over 6 in waste'}
                  </p>
                </article>
              ))}
            </div>
          )}
          <p className="print-layout-footnote">
            This compares pieces across the roll width only. Roll length is ignored.
          </p>
        </div>

        <div className={`print-calc-tables${isAdmin ? '' : ' print-calc-tables-single'}`}>
          <section className="panel print-calc-table-panel">
            <div className="panel-head print-suggestions-head">
              <div>
                <h2>Saved roll width suggestions</h2>
                <p>
                  Tap a width to calculate it.
                  {suggestionRows.preferred
                    ? ` Best: ${printCalcNumber(suggestionRows.preferred.roll)} in · ${formatNumber(suggestionRows.preferred.layout.pieces)} across`
                    : ''}
                </p>
              </div>
              {isAdmin ? (
                <form className="print-roll-width-form print-roll-width-head" onSubmit={addRollWidth}>
                  <div className="print-roll-width-inline">
                    <input
                      id="new-print-roll-width"
                      className="field"
                      name="width_in"
                      type="number"
                      min="0.01"
                      max="1000"
                      step="0.01"
                      required
                      placeholder="Add roll width (in)"
                      aria-label="Add roll width in inches"
                      value={newWidth}
                      onChange={(e) => {
                        setNewWidth(e.target.value);
                        if (formError) setFormError('');
                      }}
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Add width
                    </button>
                  </div>
                  {formError ? <p className="form-error">{formError}</p> : null}
                </form>
              ) : suggestionRows.preferred ? (
                <strong className="print-suggestion-summary">
                  Best: {printCalcNumber(suggestionRows.preferred.roll)} in ·{' '}
                  {formatNumber(suggestionRows.preferred.layout.pieces)} across
                </strong>
              ) : null}
            </div>
            <div className="table-wrap print-calc-table-body print-calc-desktop">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Roll width</th>
                    <th>Suggested placement</th>
                    <th>Prints across</th>
                    <th>Waste</th>
                    <th>Suggestion</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestionsPage.pageItems.length ? (
                    suggestionsPage.pageItems.map(({ roll, layout }) => (
                      <tr key={roll}>
                        <td>
                          <button
                            type="button"
                            className="print-roll-preset"
                            onClick={() =>
                              setForm((prev) => ({ ...prev, rollWidth: String(roll) }))
                            }
                          >
                            {printCalcNumber(roll)} in
                          </button>
                        </td>
                        <td>{layout.label} across roll</td>
                        <td>{formatNumber(layout.pieces)}</td>
                        <td>
                          <strong className={layout.acceptable ? 'waste-ok' : 'waste-high'}>
                            {printCalcNumber(layout.waste)} in
                          </strong>
                        </td>
                        <td>
                          {suggestionRows.preferred?.roll === roll
                            ? 'Recommended width'
                            : layout.acceptable
                              ? 'Within 6 in allowance'
                              : 'Waste over 6 in'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5}>
                        <div className="empty">
                          <strong>No saved roll widths</strong>
                          Enter any width above, or ask an admin to add common roll widths here.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="print-calc-mobile-list">
              {suggestionsPage.pageItems.length ? (
                suggestionsPage.pageItems.map(({ roll, layout }) => (
                  <article key={`s-${roll}`} className="print-calc-mobile-card">
                    <div className="print-calc-mobile-top">
                      <button
                        type="button"
                        className="print-roll-preset"
                        onClick={() => setForm((prev) => ({ ...prev, rollWidth: String(roll) }))}
                      >
                        {printCalcNumber(roll)} in
                      </button>
                      <strong className={layout.acceptable ? 'waste-ok' : 'waste-high'}>
                        {printCalcNumber(layout.waste)} in waste
                      </strong>
                    </div>
                    <p className="print-calc-mobile-title">{layout.label} across roll</p>
                    <div className="print-calc-mobile-meta">
                      <span>{formatNumber(layout.pieces)} prints across</span>
                      <span>
                        {suggestionRows.preferred?.roll === roll
                          ? 'Recommended width'
                          : layout.acceptable
                            ? 'Within 6 in allowance'
                            : 'Waste over 6 in'}
                      </span>
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty">
                  <strong>No saved roll widths</strong>
                  Enter any width above, or ask an admin to add common roll widths here.
                </div>
              )}
            </div>
            <TablePagination
              page={suggestionsPage.page}
              pageCount={suggestionsPage.pageCount}
              total={suggestionsPage.total}
              from={suggestionsPage.from}
              to={suggestionsPage.to}
              onPageChange={suggestionsPage.setPage}
              showControls={suggestionsPage.showControls}
            />
          </section>

          {isAdmin ? (
            <section className="panel print-calc-table-panel print-calc-history">
              <div className="panel-head">
                <div>
                  <h2>Print Calculator history</h2>
                  <p>Waste over 6 in is marked red.</p>
                </div>
              </div>
              <div className="table-wrap print-calc-table-body print-calc-desktop">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Saved by</th>
                      <th>Artwork</th>
                      <th>Roll width</th>
                      <th>Placement</th>
                      <th>Prints</th>
                      <th>Unused</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyPage.pageItems.length ? (
                      historyPage.pageItems.map((row) => {
                        const waste = Number(row.waste_in) || 0;
                        const high = waste > 6;
                        return (
                          <tr
                            key={row.id}
                            className={high ? 'print-waste-row' : undefined}
                          >
                            <td>
                              {formatDateTime(
                                row.created_at
                                  ? new Date(Number(row.created_at) * 1000)
                                  : row.createdAt
                              )}
                            </td>
                            <td>{row.actor || '—'}</td>
                            <td>
                              {printCalcNumber(row.art_width_in)} ×{' '}
                              {printCalcNumber(row.art_height_in)} in
                            </td>
                            <td>{printCalcNumber(row.roll_width_in)} in</td>
                            <td>{row.orientation_label}</td>
                            <td>{formatNumber(row.pieces_across)}</td>
                            <td>
                              <strong className={high ? 'waste-high' : 'waste-ok'}>
                                {printCalcNumber(waste)} in{high ? ' · Check' : ''}
                              </strong>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7}>
                          <div className="empty">
                            <strong>No saved calculations yet</strong>
                            Save a layout above to start the admin history.
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="print-calc-mobile-list">
                {historyPage.pageItems.length ? (
                  historyPage.pageItems.map((row) => {
                    const waste = Number(row.waste_in) || 0;
                    const high = waste > 6;
                    return (
                      <article
                        key={`h-${row.id}`}
                        className={`print-calc-mobile-card${high ? ' is-waste-high' : ''}`}
                      >
                        <div className="print-calc-mobile-top">
                          <div>
                            <p className="print-calc-mobile-title">
                              {printCalcNumber(row.art_width_in)} ×{' '}
                              {printCalcNumber(row.art_height_in)} in
                            </p>
                            <small>
                              {formatDateTime(
                                row.created_at
                                  ? new Date(Number(row.created_at) * 1000)
                                  : row.createdAt
                              )}
                            </small>
                          </div>
                          <strong className={high ? 'waste-high' : 'waste-ok'}>
                            {printCalcNumber(waste)} in{high ? ' · Check' : ''}
                          </strong>
                        </div>
                        <div className="print-calc-mobile-meta">
                          <span>{row.actor || '—'}</span>
                          <span>{printCalcNumber(row.roll_width_in)} in roll</span>
                          <span>{row.orientation_label}</span>
                          <span>{formatNumber(row.pieces_across)} prints</span>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="empty">
                    <strong>No saved calculations yet</strong>
                    Save a layout above to start the admin history.
                  </div>
                )}
              </div>
              <TablePagination
                page={historyPage.page}
                pageCount={historyPage.pageCount}
                total={historyPage.total}
                from={historyPage.from}
                to={historyPage.to}
                onPageChange={historyPage.setPage}
                showControls={historyPage.showControls}
              />
            </section>
          ) : null}
        </div>
      </div>
    </Layout>
  );
}
