import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import api from '../utils/api';

function AdminDashboard({ onLogout, user, onNavigateToDsm }) {
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserTeam, setNewUserTeam] = useState('');
  const [grantAccess, setGrantAccess] = useState(true);
  const [filters, setFilters] = useState({
    userName: '',
    date: '',
    type: '',
  });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
    } else if (activeTab === 'entries') {
      fetchEntries();
    }
  }, [activeTab, filters]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await api.get('/admin/users');
      setUsers(response.data.users);
    } catch (error) {
      toast.error('Failed to fetch users', {
        position: 'top-right',
        autoClose: 3000,
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchEntries = async () => {
    try {
      setLoading(true);
      const params = {};
      if (filters.userName) params.userName = filters.userName;
      if (filters.date) params.date = filters.date;
      if (filters.type) params.type = filters.type;

      const response = await api.get('/admin/entries', { params });
      setEntries(response.data.entries);
    } catch (error) {
      toast.error('Failed to fetch entries', {
        position: 'top-right',
        autoClose: 3000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!newUserName.trim()) {
      toast.error('Please enter a user name', {
        position: 'top-right',
        autoClose: 2000,
      });
      return;
    }

    try {
      setLoading(true);
      await api.post('/admin/users', { 
        name: newUserName.trim(),
        email: newUserEmail.trim() || undefined,
        team: newUserTeam || undefined,
        grantAccess: grantAccess
      });
      toast.success(
        `User "${newUserName}" ${grantAccess ? 'added with access' : 'added without access'} successfully`, 
        {
          position: 'top-right',
          autoClose: 3000,
        }
      );
      setNewUserName('');
      setNewUserEmail('');
      setNewUserTeam('');
      setGrantAccess(true);
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add user', {
        position: 'top-right',
        autoClose: 3000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveUser = (userName) => {
    setShowDeleteConfirm(userName);
  };

  const confirmRemoveUser = async () => {
    const userName = showDeleteConfirm;
    if (!userName) return;

    try {
      setLoading(true);
      await api.delete(`/admin/users/${encodeURIComponent(userName)}`);
      toast.success(`User "${userName}" removed successfully`, {
        position: 'top-right',
        autoClose: 3000,
      });
      setShowDeleteConfirm(null);
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to remove user', {
        position: 'top-right',
        autoClose: 3000,
      });
    } finally {
      setLoading(false);
    }
  };

  const cancelRemoveUser = () => {
    setShowDeleteConfirm(null);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white p-4 md:p-6 lg:p-8 rounded-2xl shadow-md border border-gray-100 mb-4 md:mb-6">
          <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
            <div className="flex-1">
              <h1 className="text-2xl md:text-3xl font-bold mb-2 bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 bg-clip-text text-transparent">
                Admin Dashboard
              </h1>
              {user && (
                <p className="text-sm md:text-base text-gray-600">
                  Logged in as: <strong className="text-gray-900 font-semibold">{user.name}</strong>
                </p>
              )}
            </div>
            <div className="flex gap-3 items-center flex-shrink-0">
              {onNavigateToDsm && (
                <button
                  onClick={onNavigateToDsm}
                  className="px-4 md:px-6 py-2 bg-gray-100 text-gray-600 border-2 border-gray-200 rounded-lg text-sm md:text-base font-medium transition-all duration-200 flex items-center gap-2 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
                >
                  <span>DSM Form</span>
                </button>
              )}
              <button
                onClick={onLogout}
                className="px-4 md:px-6 py-2 bg-gray-100 text-gray-600 border-2 border-gray-200 rounded-lg text-sm md:text-base font-medium transition-all duration-200 flex items-center gap-2 hover:bg-red-500 hover:text-white hover:border-red-500 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden">
          <div className="flex border-b border-gray-200">
            <button
              onClick={() => setActiveTab('users')}
              className={`flex-1 px-6 py-4 text-sm md:text-base font-medium transition-colors ${
                activeTab === 'users'
                  ? 'bg-indigo-600 text-white border-b-2 border-indigo-600'
                  : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border-b-2 border-transparent'
              }`}
            >
              Users ({users.length})
            </button>
            <button
              onClick={() => setActiveTab('entries')}
              className={`flex-1 px-6 py-4 text-sm md:text-base font-medium transition-colors ${
                activeTab === 'entries'
                  ? 'bg-indigo-600 text-white border-b-2 border-indigo-600'
                  : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border-b-2 border-transparent'
              }`}
            >
              Entries ({entries.length})
            </button>
          </div>

          <div className="p-4 md:p-6 lg:p-8 space-y-6">
            {activeTab === 'users' && (
              <div className="space-y-6">
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4">Add New User</h2>
                  <form onSubmit={handleAddUser} className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="User name *"
                        className="flex-1 px-4 py-2.5 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-indigo-600 text-base"
                        disabled={loading}
                        required
                      />
                      <input
                        type="email"
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="Email (optional)"
                        className="flex-1 px-4 py-2.5 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-indigo-600 text-base"
                        disabled={loading}
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <select
                        value={newUserTeam}
                        onChange={(e) => setNewUserTeam(e.target.value)}
                        className="flex-1 px-4 py-2.5 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-indigo-600 text-base bg-white"
                        disabled={loading}
                      >
                        <option value="">Select Team (optional)</option>
                        <option value="sangam">Sangam</option>
                        <option value="payout">Payout</option>
                        <option value="qa">QA</option>
                        <option value="ai">AI</option>
                      </select>
                      <div className="flex items-center gap-3 sm:flex-1">
                        <label className="flex items-center gap-2 cursor-pointer whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={grantAccess}
                            onChange={(e) => setGrantAccess(e.target.checked)}
                            disabled={loading}
                            className="w-4 h-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 focus:ring-2"
                          />
                          <span className="text-sm text-gray-700">Grant access</span>
                        </label>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
                    >
                      {loading ? 'Adding...' : 'Add User'}
                    </button>
                  </form>
                </div>

                <div>
                  <h2 className="text-lg font-semibold text-gray-900 mb-4">All Users</h2>
                  {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {[1, 2, 3, 4, 5, 6].map((index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 animate-pulse"
                        >
                          <div className="h-5 bg-gray-200 rounded w-24"></div>
                          <div className="h-7 bg-gray-200 rounded w-16"></div>
                        </div>
                      ))}
                    </div>
                  ) : users.length === 0 ? (
                    <p className="text-gray-500 text-center py-8">No users found</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {users.map((userName, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200"
                        >
                          <span className="font-medium text-gray-900">{userName}</span>
                          <button
                            onClick={() => handleRemoveUser(userName)}
                            disabled={loading}
                            className="px-3 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'entries' && (
              <div className="space-y-6">
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4">Filters</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <input
                      type="text"
                      placeholder="Filter by user name"
                      value={filters.userName}
                      onChange={(e) => setFilters({ ...filters, userName: e.target.value })}
                      className="px-4 py-2.5 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-indigo-600 text-base"
                    />
                    <input
                      type="date"
                      placeholder="Filter by date"
                      value={filters.date}
                      onChange={(e) => setFilters({ ...filters, date: e.target.value })}
                      className="px-4 py-2.5 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-indigo-600 text-base"
                    />
                    <select
                      value={filters.type}
                      onChange={(e) => setFilters({ ...filters, type: e.target.value })}
                      className="px-4 py-2.5 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-indigo-600 text-base bg-white"
                    >
                      <option value="">All Types</option>
                      <option value="Focus Today">Focus Today</option>
                      <option value="Completed (Since Last Update)">Completed (Since Last Update)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilters({ userName: '', date: '', type: '' })}
                    className="mt-4 px-4 py-2.5 text-sm bg-white text-gray-700 border-2 border-gray-300 rounded-lg hover:bg-gray-50 hover:text-gray-900 hover:border-gray-400 transition-colors font-medium"
                  >
                    Clear Filters
                  </button>
                </div>

                <div>
                  <h2 className="text-lg font-semibold text-gray-900 mb-4">
                    All Entries ({entries.length})
                  </h2>
                  {loading ? (
                    <div className="space-y-4">
                      {[1, 2, 3, 4, 5].map((index) => (
                        <div
                          key={index}
                          className="p-4 bg-gray-50 rounded-lg border border-gray-200 animate-pulse"
                        >
                          <div className="flex flex-wrap items-center gap-2 mb-3">
                            <div className="h-5 bg-gray-200 rounded w-20"></div>
                            <div className="h-5 bg-gray-200 rounded w-24"></div>
                            <div className="h-5 bg-gray-200 rounded w-32"></div>
                          </div>
                          <div className="space-y-2">
                            <div className="h-4 bg-gray-200 rounded w-full"></div>
                            <div className="h-4 bg-gray-200 rounded w-5/6"></div>
                            <div className="h-4 bg-gray-200 rounded w-4/6"></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : entries.length === 0 ? (
                    <p className="text-gray-500 text-center py-8">No entries found</p>
                  ) : (
                    <div className="space-y-4">
                      {entries.map((entry, index) => (
                        <div
                          key={index}
                          className="p-4 bg-gray-50 rounded-lg border border-gray-200"
                        >
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="px-2 py-1 bg-indigo-600 text-white text-xs font-semibold rounded">
                              {entry.userName}
                            </span>
                            <span className="px-2 py-1 bg-gray-200 text-gray-700 text-xs font-medium rounded">
                              {entry.date}
                            </span>
                            <span className="px-2 py-1 bg-purple-100 text-purple-700 text-xs font-medium rounded">
                              {entry.type}
                            </span>
                          </div>
                          <p className="text-gray-900 whitespace-pre-wrap">{entry.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[1000] animate-fade-in">
          <div className="bg-white p-6 md:p-8 rounded-2xl shadow-2xl max-w-md w-[90%] animate-slide-up border border-gray-100">
            <h3 className="text-lg md:text-xl font-semibold text-gray-900 mb-2">Confirm Removal</h3>
            <p className="text-gray-700 mb-6">
              Are you sure you want to remove <strong>"{showDeleteConfirm}"</strong>? This will delete their column from the sheet.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={cancelRemoveUser}
                disabled={loading}
                className="px-4 md:px-6 py-2 bg-gray-100 text-gray-700 border-2 border-gray-300 rounded-lg text-sm md:text-base font-medium transition-all duration-200 hover:bg-gray-50 hover:border-gray-400 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRemoveUser}
                disabled={loading}
                className="px-4 md:px-6 py-2 bg-red-500 text-white border-none rounded-lg text-sm md:text-base font-semibold transition-all duration-200 hover:bg-red-600 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Removing...' : 'Yes, Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;

