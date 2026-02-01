import { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import api from '../utils/api';
import { initializePushNotifications, subscribeToPushNotifications, isSubscribed, unsubscribeFromPushNotifications, arrayBufferToBase64, getServiceWorkerRegistration } from '../utils/pushNotifications';

function DsmFormPage({ onLogout, user: propUser, onNavigateToAdmin }) {
  const [user, setUser] = useState(propUser || null);
  const [date, setDate] = useState('');
  const [type, setType] = useState('Focus Today');
  const [entries, setEntries] = useState(['']);
  const [loading, setLoading] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [submittedDates, setSubmittedDates] = useState(new Set());
  const [hasExistingData, setHasExistingData] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  const [isTypeDropdownOpen, setIsTypeDropdownOpen] = useState(false);
  const [pushNotificationEnabled, setPushNotificationEnabled] = useState(false);
  
  const userFetchedRef = useRef(false);
  const existingDataFetchingRef = useRef(false);
  const lastFetchKeyRef = useRef('');

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    setDate(today);

    if (propUser) {
      setUser(propUser);
      userFetchedRef.current = true;
    } else if (!userFetchedRef.current) {
      userFetchedRef.current = true;
      fetchUser();
    }
  }, [propUser]);

  useEffect(() => {
    if (user) {
      initializePushNotifications().then(async (initialized) => {
        if (initialized) {
          try {
            const subscribed = await isSubscribed();
            
            if (!subscribed) {
              const success = await subscribeToPushNotifications(api);
              setPushNotificationEnabled(success);
              if (success) {
                console.log('Auto-subscribed to push notifications');
              } else {
                console.warn('Failed to auto-subscribe to push notifications');
              }
            } else {
              setPushNotificationEnabled(true);
              try {
                const reg = await getServiceWorkerRegistration();
                const existingSub = await reg.pushManager.getSubscription();
                if (existingSub) {
                  await api.post('/notifications/subscribe', {
                    endpoint: existingSub.endpoint,
                    keys: {
                      p256dh: arrayBufferToBase64(existingSub.getKey('p256dh')),
                      auth: arrayBufferToBase64(existingSub.getKey('auth')),
                    },
                  });
                  console.log('Subscription verified with backend');
                }
              } catch (error) {
                console.warn('Failed to verify subscription with backend:', error);
              }
            }
          } catch (error) {
            console.error('Error initializing push notifications:', error);
          }
        }
      });
    }
  }, [user]);

  useEffect(() => {
    if (date && type && user) {
      const fetchKey = `${date}-${type}`;
      if (fetchKey !== lastFetchKeyRef.current && !existingDataFetchingRef.current) {
        lastFetchKeyRef.current = fetchKey;
        fetchExistingData();
      }
    } else {
      setEntries(['']);
      setHasExistingData(false);
      lastFetchKeyRef.current = '';
    }
  }, [date, type, user]);

  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isTypeDropdownOpen && dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsTypeDropdownOpen(false);
      }
    };

    if (isTypeDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [isTypeDropdownOpen]);

  const fetchUser = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data);
    } catch (error) {
      console.error('Failed to fetch user:', error);
      if (error.response?.status === 401) {
        onLogout();
      }
    }
  };

  const fetchExistingData = useCallback(async () => {
    if (!date || !type) return;
    
    if (existingDataFetchingRef.current) return;
    
    existingDataFetchingRef.current = true;
    setLoadingExisting(true);

    try {
      const response = await api.get('/dsm/existing', {
        params: { date, type },
      });

      if (response.data?.text) {
        const text = response.data.text;
        const parsedEntries = text
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.length > 0)
          .map(line => {
            return line.replace(/^[-•*]\s+/, '').trim();
          });
        
        if (parsedEntries.length > 0) {
          setEntries(parsedEntries);
          setHasExistingData(true);
        } else {
          setEntries(['']);
          setHasExistingData(false);
        }
      } else {
        setEntries(['']);
        setHasExistingData(false);
      }
    } catch (error) {
      if (error.response?.status === 404 || error.response?.status === 400) {
        setEntries(['']);
        setHasExistingData(false);
      } else {
        console.error('Failed to fetch existing data:', error);
        toast.error('Failed to load existing data', {
          position: 'top-right',
          autoClose: 3000,
        });
        setEntries(['']);
        setHasExistingData(false);
      }
    } finally {
      setLoadingExisting(false);
      existingDataFetchingRef.current = false;
    }
  }, [date, type]);

  const addEntry = () => {
    setEntries([...entries, '']);
  };

  const deleteEntry = (index) => {
    if (entries.length > 1) {
      setShowDeleteConfirm(index);
    } else {
      toast.warning('At least one entry is required', {
        position: 'top-right',
        autoClose: 2000,
      });
    }
  };

  const confirmDeleteEntry = (index) => {
    const newEntries = entries.filter((_, i) => i !== index);
    setEntries(newEntries);
    setShowDeleteConfirm(null);
    toast.success('Entry deleted', {
      position: 'top-right',
      autoClose: 2000,
    });
  };

  const cancelDelete = () => {
    setShowDeleteConfirm(null);
  };

  const updateEntry = (index, value) => {
    const newEntries = [...entries];
    newEntries[index] = value;
    setEntries(newEntries);
  };

  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const handleDragStart = (e, index) => {
    if (e.target.tagName === 'INPUT' || e.target.closest('button')) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', index.toString());
    setDraggedIndex(index);
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDragEnd = (e) => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDrop = (e, dropIndex) => {
    e.preventDefault();
    const dragIndex = parseInt(e.dataTransfer.getData('text/html'), 10);
    
    if (dragIndex !== dropIndex && dragIndex !== null && dropIndex !== null) {
      const newEntries = [...entries];
      const draggedItem = newEntries[dragIndex];
      newEntries.splice(dragIndex, 1);
      newEntries.splice(dropIndex, 0, draggedItem);
      setEntries(newEntries);
    }
    
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const nonEmptyEntries = entries.filter(entry => entry.trim().length > 0);
    
    if (nonEmptyEntries.length === 0) {
      toast.error('Please enter at least one update entry', {
        position: 'top-right',
        autoClose: 3000,
      });
      return;
    }

    const combinedText = nonEmptyEntries.map(entry => `- ${entry.trim()}`).join('\n');

    setLoading(true);

    try {
      await api.post('/dsm/submit', {
        date,
        type,
        text: combinedText.trim(),
      });

      toast.success('DSM update submitted successfully!', {
        position: 'top-right',
        autoClose: 3000,
      });
      
      setHasExistingData(false);
      const submissionKey = `${date}-${type}`;
      setSubmittedDates(new Set([...submittedDates, submissionKey]));
      
      setTimeout(() => {
        fetchExistingData();
      }, 500);
    } catch (error) {
      const errorMessage = error.response?.data?.message || error.message || 'Failed to submit DSM update';
      toast.error(errorMessage, {
        position: 'top-right',
        autoClose: 4000,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto mb-4 md:mb-6 flex flex-col md:flex-row md:justify-between md:items-center gap-4 md:gap-6 bg-white p-4 md:p-6 lg:p-8 rounded-2xl shadow-md border border-gray-100 transition-shadow duration-200 hover:shadow-lg">
        <div className="flex-1">
          <h1 className="text-2xl md:text-3xl font-bold mb-2 bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 bg-clip-text text-transparent">
            DSM Submission
          </h1>
          {user && (
            <div className="flex flex-col gap-1">
              <p className="text-sm md:text-base text-gray-600">
                Logged in as: <strong className="text-gray-900 font-semibold">{user.name}</strong> ({user.email})
              </p>
              {user.isAdmin && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold text-purple-700 bg-purple-100 rounded-md w-fit mt-1">
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  Admin
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex gap-3 md:gap-4 items-center flex-shrink-0">
          {user?.isAdmin && onNavigateToAdmin && (
            <button
              onClick={onNavigateToAdmin}
              className="px-4 md:px-6 py-2 bg-indigo-600 text-white border-2 border-indigo-600 rounded-lg text-sm md:text-base font-medium transition-all duration-200 flex items-center gap-2 hover:bg-indigo-700 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span>Admin Dashboard</span>
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              if (pushNotificationEnabled) {
                await unsubscribeFromPushNotifications(api);
                setPushNotificationEnabled(false);
                toast.info('Push notifications disabled', {
                  position: 'top-right',
                  autoClose: 2000,
                });
              } else {
                const success = await subscribeToPushNotifications(api);
                setPushNotificationEnabled(success);
                if (success) {
                  toast.success('Push notifications enabled!', {
                    position: 'top-right',
                    autoClose: 3000,
                  });
                }
              }
            }}
            className={`w-10 h-10 md:w-11 md:h-11 bg-gray-100 border-2 border-gray-200 rounded-lg text-xl flex items-center justify-center transition-all duration-200 p-0 hover:bg-gray-50 hover:border-indigo-600 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 ${pushNotificationEnabled ? 'bg-indigo-50 border-indigo-600 text-indigo-600' : ''}`}
            title={pushNotificationEnabled ? 'Disable notifications' : 'Enable notifications'}
          >
            {pushNotificationEnabled ? '🔔' : '🔕'}
          </button>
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

      <div className="max-w-6xl mx-auto bg-white p-4 md:p-6 lg:p-8 rounded-2xl shadow-lg border border-gray-100 transition-shadow duration-200 hover:shadow-xl">
        <form onSubmit={handleSubmit} className="flex flex-col gap-6 md:gap-8">
          <div className="flex flex-col gap-2">
            <label htmlFor="date" className="text-xs uppercase font-semibold text-gray-900 tracking-wide">Date</label>
            <input
              type="date"
              id="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="px-4 md:px-6 py-3 md:py-4 border-2 border-gray-200 rounded-lg text-base font-sans transition-all duration-200 bg-white text-gray-900 focus:outline-none focus:border-indigo-600 focus:shadow-[0_0_0_3px_rgb(238,242,255)] focus:-translate-y-0.5 hover:border-indigo-600"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="type" className="text-xs uppercase font-semibold text-gray-900 tracking-wide">Type</label>
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                id="type"
                className="w-full px-4 md:px-6 py-3 md:py-4 border-2 border-gray-200 rounded-lg text-base font-sans bg-white text-gray-900 cursor-pointer flex items-center justify-between transition-all duration-200 text-left hover:border-indigo-600 focus:outline-none focus:border-indigo-600 focus:shadow-[0_0_0_3px_rgb(238,242,255)]"
                onClick={() => setIsTypeDropdownOpen(!isTypeDropdownOpen)}
                aria-expanded={isTypeDropdownOpen}
                aria-haspopup="listbox"
              >
                <span>{type}</span>
                <svg
                  className={`w-4 h-4 transition-transform duration-200 text-gray-500 flex-shrink-0 ml-4 ${isTypeDropdownOpen ? 'rotate-180' : ''}`}
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M4 6L8 10L12 6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {isTypeDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-[999] bg-transparent"
                    onClick={() => setIsTypeDropdownOpen(false)}
                  />
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border-2 border-gray-200 rounded-lg shadow-lg z-[1000] overflow-hidden animate-slide-down">
                    <button
                      type="button"
                      className={`w-full px-4 md:px-6 py-3 md:py-4 border-none bg-transparent text-gray-900 text-base font-sans text-left cursor-pointer transition-all duration-150 block hover:bg-gray-50 hover:text-indigo-600 ${type === 'Focus Today' ? 'bg-indigo-50 text-indigo-600 font-semibold' : ''}`}
                      onClick={() => {
                        setType('Focus Today');
                        setIsTypeDropdownOpen(false);
                      }}
                    >
                      Focus Today
                    </button>
                    <button
                      type="button"
                      className={`w-full px-4 md:px-6 py-3 md:py-4 border-none bg-transparent text-gray-900 text-base font-sans text-left cursor-pointer transition-all duration-150 block hover:bg-gray-50 hover:text-indigo-600 ${type === 'Completed (Since Last Update)' ? 'bg-indigo-50 text-indigo-600 font-semibold' : ''}`}
                      onClick={() => {
                        setType('Completed (Since Last Update)');
                        setIsTypeDropdownOpen(false);
                      }}
                    >
                      Completed (Since Last Update)
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs uppercase font-semibold text-gray-900 tracking-wide">
              Update Entries
              {hasExistingData && !loadingExisting && (
                <span className="text-green-600 text-xs font-medium ml-2 normal-case">(Existing data loaded)</span>
              )}
            </label>
            
            <div className="flex flex-col gap-4">
              {loadingExisting ? (
                [1, 2, 3].map((skeletonIndex) => (
                  <div key={skeletonIndex} className="animate-pulse">
                    <div className="h-12 bg-gray-200 rounded-lg"></div>
                  </div>
                ))
              ) : (
                entries.map((entry, index) => (
                <div
                  key={index}
                  className={`flex flex-col gap-2 cursor-move transition-all duration-200 rounded-lg p-1 -m-1 relative hover:bg-gray-50 ${draggedIndex === index ? 'opacity-50 scale-[0.98] cursor-grabbing' : ''} ${dragOverIndex === index ? 'border-t-2 border-indigo-600 pt-3 bg-indigo-50 before:content-[""] before:absolute before:top-0 before:left-0 before:right-0 before:h-0.5 before:bg-indigo-600 before:rounded-sm' : ''}`}
                  draggable={entries.length > 1}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragLeave={handleDragLeave}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                >
                  <div className="flex gap-4 items-center">
                    {entries.length > 1 && (
                      <button
                        type="button"
                        className="w-8 h-8 bg-transparent border-2 border-gray-200 rounded text-gray-400 cursor-grab flex items-center justify-center transition-all duration-200 flex-shrink-0 p-0 active:cursor-grabbing hover:bg-gray-100 hover:border-indigo-600 hover:text-indigo-600 hover:scale-105"
                        title="Drag to reorder"
                        aria-label="Drag to reorder"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M6 4H10M6 8H10M6 12H10"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    )}
                    <input
                      type="text"
                      value={entry}
                      onChange={(e) => updateEntry(index, e.target.value)}
                      placeholder={`Enter entry ${index + 1}...`}
                      className="flex-1 px-4 md:px-6 py-3 md:py-4 border-2 border-gray-200 rounded-lg text-base font-sans transition-all duration-200 bg-white text-gray-900 pointer-events-auto focus:outline-none focus:border-indigo-600 focus:shadow-[0_0_0_3px_rgb(238,242,255)] focus:-translate-y-0.5 hover:border-indigo-600 disabled:bg-gray-100 disabled:cursor-wait disabled:opacity-70"
                      disabled={loadingExisting}
                    />
                    {entries.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteEntry(index)}
                        className="w-9 h-9 bg-gray-100 text-gray-600 border-2 border-gray-200 rounded-lg text-2xl font-light cursor-pointer flex items-center justify-center transition-all duration-200 flex-shrink-0 leading-none hover:bg-red-500 hover:text-white hover:border-red-500 hover:-translate-y-0.5 hover:scale-105 hover:shadow-md active:translate-y-0 active:scale-100"
                        title="Delete this entry"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
                ))
              )}
              
              {showDeleteConfirm !== null && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[1000] animate-fade-in">
                  <div className="bg-white p-8 md:p-12 rounded-2xl shadow-2xl max-w-sm w-[90%] animate-slide-up border border-gray-100">
                    <p className="m-0 mb-8 text-lg text-gray-900 text-center font-medium">Delete this entry?</p>
                    <div className="flex gap-4 justify-center">
                      <button
                        type="button"
                        onClick={() => confirmDeleteEntry(showDeleteConfirm)}
                        className="px-6 md:px-8 py-3 md:py-4 bg-red-500 text-white border-none rounded-lg text-base font-semibold cursor-pointer transition-all duration-200 shadow-sm hover:bg-red-600 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
                      >
                        Yes, Delete
                      </button>
                      <button
                        type="button"
                        onClick={cancelDelete}
                        className="px-6 md:px-8 py-3 md:py-4 bg-gray-100 text-gray-600 border-2 border-gray-200 rounded-lg text-base font-medium cursor-pointer transition-all duration-200 hover:bg-gray-50 hover:border-gray-300 hover:-translate-y-0.5 active:translate-y-0"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}
              
              <button
                type="button"
                onClick={addEntry}
                className="px-4 md:px-6 py-3 md:py-4 bg-gray-100 text-gray-900 border-2 border-gray-200 rounded-lg text-sm md:text-base font-medium cursor-pointer transition-all duration-200 self-start flex items-center gap-2 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={loadingExisting}
              >
                + Add Entry
              </button>
            </div>
          </div>

          <div className="flex justify-center md:justify-start">
            <button
              type="submit"
              disabled={loading}
              className="w-full md:w-auto px-4 md:px-8 py-3 md:py-4 bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 text-white border-none rounded-lg text-base font-semibold cursor-pointer transition-all duration-200 shadow-md relative overflow-hidden hover:-translate-y-0.5 hover:shadow-lg hover:from-indigo-500 hover:via-indigo-400 hover:to-purple-500 active:translate-y-0 disabled:bg-gray-300 disabled:text-gray-500 disabled:cursor-not-allowed disabled:shadow-none disabled:transform-none before:content-[''] before:absolute before:top-0 before:-left-full before:w-full before:h-full before:bg-gradient-to-r before:from-transparent before:via-white/20 before:to-transparent hover:before:left-full before:transition-[left] before:duration-300"
            >
              {loading ? 'Submitting...' : 'Submit Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default DsmFormPage;

