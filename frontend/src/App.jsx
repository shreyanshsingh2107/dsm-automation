import { useState, useEffect } from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import LoginPage from './pages/LoginPage';
import DsmFormPage from './pages/DsmFormPage';
import AdminDashboard from './pages/AdminDashboard';
import { getToken, setToken, removeToken } from './utils/auth';
import api from './utils/api';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [currentPage, setCurrentPage] = useState('dsm');

  useEffect(() => {
    const token = getToken();
    if (token) {
      fetchUser();
    } else {
      setLoading(false);
    }
  }, []);

  const fetchUser = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data);
      setIsAuthenticated(true);
    } catch (error) {
      removeToken();
      setIsAuthenticated(false);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (token) => {
    setToken(token);
    fetchUser();
  };

  const handleLogout = () => {
    removeToken();
    setIsAuthenticated(false);
    setUser(null);
    setCurrentPage('dsm');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">
        <div className="max-w-6xl mx-auto">
          <div className="bg-white p-4 md:p-6 lg:p-8 rounded-2xl shadow-md border border-gray-100 mb-4 md:mb-6 animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
          </div>
          <div className="bg-white p-4 md:p-6 lg:p-8 rounded-2xl shadow-lg border border-gray-100 animate-pulse">
            <div className="space-y-4">
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              <div className="h-12 bg-gray-200 rounded"></div>
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              <div className="h-12 bg-gray-200 rounded"></div>
              <div className="h-4 bg-gray-200 rounded w-1/3"></div>
              <div className="h-24 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {isAuthenticated ? (
        <>
          {currentPage === 'dsm' ? (
            <DsmFormPage 
              onLogout={handleLogout} 
              user={user}
              onNavigateToAdmin={() => setCurrentPage('admin')}
            />
          ) : (
            <AdminDashboard 
              onLogout={handleLogout} 
              user={user}
              onNavigateToDsm={() => setCurrentPage('dsm')}
            />
          )}
        </>
      ) : (
        <LoginPage onLogin={handleLogin} />
      )}
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
      />
    </div>
  );
}

export default App;

