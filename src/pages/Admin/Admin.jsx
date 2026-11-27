import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Power, PowerOff } from 'lucide-react';
import Layout from '../../components/Layout';
import TablePagination from '../../components/TablePagination';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import usePagination from '../../hooks/usePagination';
import api from '../../lib/api';

const EMPTY_FORM = {
  name: '',
  username: '',
  password: '',
  role: 'Designer',
};

const PAGE_SIZE = 10;
const ICON_SIZE = 14;

export default function Admin() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [machines, setMachines] = useState([]);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  const filteredUsers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((member) => {
      const haystack = [member.name, member.username, member.role, member.status]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [users, memberSearch]);

  const membersPage = usePagination(filteredUsers, PAGE_SIZE);
  const machinesPage = usePagination(machines, PAGE_SIZE);

  useEffect(() => {
    membersPage.setPage(1);
  }, [memberSearch, membersPage.setPage]);

  const load = async () => {
    const [{ data: userData }, { data: machineData }] = await Promise.all([
      api.get('/auth/users'),
      api.get('/machines'),
    ]);
    setUsers(userData);
    setMachines(machineData);
  };

  useEffect(() => {
    load().catch((err) => setError(err.response?.data?.message || 'Failed to load admin data'));
  }, []);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError('');
    setModal({ type: 'create' });
  };

  const openEdit = (member) => {
    setForm({
      name: member.name,
      username: member.username,
      password: '',
      role: member.role,
    });
    setFormError('');
    setModal({ type: 'edit', member });
  };

  const saveMember = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (modal.type === 'create') {
        await api.post('/auth/users', {
          name: form.name.trim(),
          username: form.username.trim(),
          password: form.password,
          role: form.role,
        });
        showToast(`${form.name.trim()} added.`);
      } else {
        const payload = {
          name: form.name.trim(),
          username: form.username.trim(),
          role: form.role,
        };
        if (form.password) payload.password = form.password;
        await api.put(`/auth/users/${modal.member._id}`, payload);
        showToast(`${form.name.trim()} updated.`);
      }
      setModal(null);
      await load();
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to save member';
      setFormError(message);
      showToast(message, true);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (member) => {
    const next = member.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await api.put(`/auth/users/${member._id}`, {
        status: next,
      });
      await load();
      showToast(
        next === 'Active'
          ? `${member.name} activated.`
          : `${member.name} deactivated.`
      );
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to update status';
      setError(message);
      showToast(message, true);
    }
  };

  return (
    <Layout crumb="Admin controls">
      <div className="admin-page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Administration</p>
            <h1>Admin controls</h1>
            <p>Manage team access and production equipment.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            ＋ Add member
          </button>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <div className="admin-grid">
          <section className="panel admin-panel admin-panel-members">
            <div className="panel-head">
              <div>
                <h2>Team members</h2>
                <p>Roles, access and account status.</p>
              </div>
              <label className="search admin-member-search">
                <input
                  className="field"
                  type="search"
                  placeholder="Search team members…"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  aria-label="Search team members"
                />
              </label>
            </div>
            <div className="table-wrap admin-panel-body admin-members-desktop">
              <table className="data-table admin-members-table">
                <colgroup>
                  <col className="admin-col-name" />
                  <col className="admin-col-username" />
                  <col className="admin-col-role" />
                  <col className="admin-col-status" />
                  <col className="admin-col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Username</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {membersPage.pageItems.map((member) => (
                    <tr key={member._id}>
                      <td>
                        <div className="admin-member-name">
                          <b>{member.name}</b>
                          {member._id === user?._id ? (
                            <small>Your account</small>
                          ) : (
                            <small className="admin-member-name-spacer" aria-hidden>
                              &nbsp;
                            </small>
                          )}
                        </div>
                      </td>
                      <td>{member.username}</td>
                      <td>{member.role}</td>
                      <td>
                        <span
                          className={`badge ${member.status === 'Active' ? 'printing' : 'inactive'}`}
                        >
                          {member.status}
                        </span>
                      </td>
                      <td>
                        <div className="actions">
                          <button
                            type="button"
                            className="btn btn-quiet btn-sm btn-icon-only"
                            title="Edit"
                            aria-label="Edit"
                            onClick={() => openEdit(member)}
                          >
                            <Pencil size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                          </button>
                          {member._id !== user?._id ? (
                            <button
                              type="button"
                              className="btn btn-quiet btn-sm btn-icon-only"
                              title={member.status === 'Active' ? 'Deactivate' : 'Activate'}
                              aria-label={
                                member.status === 'Active' ? 'Deactivate' : 'Activate'
                              }
                              onClick={() => toggleStatus(member)}
                            >
                              {member.status === 'Active' ? (
                                <PowerOff size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                              ) : (
                                <Power size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                              )}
                            </button>
                          ) : (
                            <span className="admin-action-spacer" aria-hidden />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filteredUsers.length ? (
                <div className="empty">
                  <strong>No team members found</strong>
                  {memberSearch.trim()
                    ? 'Try a different search.'
                    : 'Add a team member to get started.'}
                </div>
              ) : null}
            </div>
            <div className="admin-members-mobile admin-panel-body">
              {membersPage.pageItems.map((member) => (
                <article key={`m-${member._id}`} className="admin-member-card">
                  <div className="admin-member-card-top">
                    <div className="admin-member-name">
                      <b>{member.name}</b>
                      {member._id === user?._id ? <small>Your account</small> : null}
                      <small className="admin-member-username">{member.username}</small>
                    </div>
                    <span
                      className={`badge ${member.status === 'Active' ? 'printing' : 'inactive'}`}
                    >
                      {member.status}
                    </span>
                  </div>
                  <div className="admin-member-card-meta">
                    <span>{member.role}</span>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm btn-icon-only"
                      title="Edit"
                      aria-label="Edit"
                      onClick={() => openEdit(member)}
                    >
                      <Pencil size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                    </button>
                    {member._id !== user?._id ? (
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm btn-icon-only"
                        title={member.status === 'Active' ? 'Deactivate' : 'Activate'}
                        aria-label={member.status === 'Active' ? 'Deactivate' : 'Activate'}
                        onClick={() => toggleStatus(member)}
                      >
                        {member.status === 'Active' ? (
                          <PowerOff size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                        ) : (
                          <Power size={ICON_SIZE} strokeWidth={2.2} aria-hidden />
                        )}
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
              {!filteredUsers.length ? (
                <div className="empty">
                  <strong>No team members found</strong>
                  {memberSearch.trim()
                    ? 'Try a different search.'
                    : 'Add a team member to get started.'}
                </div>
              ) : null}
            </div>
            <TablePagination
              page={membersPage.page}
              pageCount={membersPage.pageCount}
              total={membersPage.total}
              from={membersPage.from}
              to={membersPage.to}
              onPageChange={membersPage.setPage}
              showControls={membersPage.showControls}
            />
          </section>

          <section className="panel admin-panel admin-panel-machines">
            <div className="panel-head">
              <div>
                <h2>Machine list</h2>
                <p>Active machines are available when designers assign jobs.</p>
              </div>
              <Link to="/machines" className="panel-link">
                Manage machines →
              </Link>
            </div>
            <div className="panel-body admin-panel-body">
              {machines.length === 0 ? (
                <div className="empty">
                  <strong>No machines yet</strong>
                  Add machines from the Machines page.
                </div>
              ) : (
                <div className="job-list">
                  {machinesPage.pageItems.map((machine) => (
                    <div key={machine._id} className="job-row">
                      <div>
                        <p className="job-title">{machine.name}</p>
                        <p className="job-sub">
                          {machine.description || 'Production Machine'}
                        </p>
                      </div>
                      <div />
                      <span
                        className={`badge ${machine.status === 'Active' ? 'printing' : 'inactive'}`}
                      >
                        {machine.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <TablePagination
              page={machinesPage.page}
              pageCount={machinesPage.pageCount}
              total={machinesPage.total}
              from={machinesPage.from}
              to={machinesPage.to}
              onPageChange={machinesPage.setPage}
              showControls={machinesPage.showControls}
            />
          </section>
        </div>
      </div>

      {modal ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setModal(null)}
        >
          <div
            className="modal"
            role="dialog"
            aria-labelledby="member-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2 id="member-modal-title">
                  {modal.type === 'create' ? 'Add team member' : 'Edit team member'}
                </h2>
                <p>
                  {modal.type === 'create'
                    ? 'Create a sign-in for a designer, operator or administrator.'
                    : 'Update their name, username, role, or set a new password.'}
                </p>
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

            <form className="modal-form" onSubmit={saveMember}>
              <div className="form-row">
                <label htmlFor="member-name">Display name *</label>
                <input
                  id="member-name"
                  className="field"
                  name="display_name"
                  required
                  placeholder={modal.type === 'create' ? 'Full name' : undefined}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div className="form-grid">
                <div className="form-row">
                  <label htmlFor="member-username">Username *</label>
                  <input
                    id="member-username"
                    className="field"
                    name="username"
                    minLength={3}
                    required
                    placeholder={modal.type === 'create' ? 'Login name' : undefined}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label htmlFor="member-role">Role *</label>
                  <select
                    id="member-role"
                    className="field"
                    name="role"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="Designer">Designer</option>
                    <option value="Operator">Operator</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <label htmlFor="member-password">
                  {modal.type === 'create' ? 'Temporary password *' : 'Set new password'}
                </label>
                <input
                  id="member-password"
                  className="field"
                  name="password"
                  type="password"
                  minLength={12}
                  required={modal.type === 'create'}
                  autoComplete="new-password"
                  placeholder={
                    modal.type === 'create'
                      ? 'At least 12 characters'
                      : 'Leave blank to keep current password'
                  }
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <span className="hint">
                  {modal.type === 'create'
                    ? 'Share this with the team member securely.'
                    : 'If set, they will be signed out and need to use the new password. Minimum 12 characters.'}
                </span>
              </div>

              {formError ? <p className="form-error">{formError}</p> : null}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => setModal(null)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {modal.type === 'create' ? 'Create account' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}
