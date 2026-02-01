import { useState, useEffect } from 'react';

function LoginPage({ onLogin }) {
  const [error, setError] = useState('');

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token');
    const errorParam = urlParams.get('error');

    if (errorParam) {
      setError(errorParam);
      return;
    }

    if (token) {
      onLogin(token);
      window.history.replaceState({}, document.title, '/');
    }
  }, [onLogin]);

  const handleGoogleLogin = () => {
    const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001';
    window.location.href = `${backendUrl}/auth/google`;
  };

  return (
    <div className="flex justify-center items-center min-h-screen p-4 md:p-6 bg-gradient-to-br from-indigo-600 via-purple-600 to-purple-700 relative overflow-hidden">
      <div className="absolute -top-1/2 -right-1/2 w-[200%] h-[200%] bg-radial-gradient animate-pulse-slow"></div>
      <div className="bg-white p-6 md:p-8 lg:p-10 rounded-2xl shadow-2xl text-center w-full max-w-sm md:max-w-md lg:min-w-[400px] relative z-10 backdrop-blur-sm border border-white/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)]">
        <h1 className="text-2xl md:text-3xl font-bold mb-2 bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 bg-clip-text text-transparent">
          DSM Automation
        </h1>
        <p className="text-gray-600 text-sm md:text-base mb-6 md:mb-8 font-normal">
          Daily Status Meeting Submission
        </p>
        
        {error && (
          <div className="bg-red-50 text-red-700 p-4 rounded-lg mb-4 md:mb-6 text-sm md:text-base border border-red-200 animate-slide-down">
            {error}
          </div>
        )}
        
        <button 
          onClick={handleGoogleLogin} 
          className="flex items-center justify-center gap-4 w-full p-3 md:p-4 bg-white border-2 border-gray-200 rounded-lg text-base font-medium text-gray-900 cursor-pointer transition-all duration-200 relative overflow-hidden hover:border-indigo-600 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm group"
        >
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-r from-transparent via-indigo-600/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-300"></div>
          <svg 
            width="18" 
            height="18" 
            viewBox="0 0 18 18" 
            fill="none"
            className="transition-transform duration-150 group-hover:scale-110 relative z-10"
          >
            <path
              d="M17.64 9.20454C17.64 8.56636 17.5827 7.95272 17.4764 7.36363H9V10.845H13.8436C13.635 11.97 13.0009 12.9231 12.0477 13.5613V15.8195H15.9564C17.1582 14.2527 17.64 12.2727 17.64 9.20454Z"
              fill="#4285F4"
            />
            <path
              d="M9 18C11.43 18 13.467 17.1941 14.9564 15.8195L12.0477 13.5613C11.2418 14.1013 10.2109 14.4204 9 14.4204C6.65454 14.4204 4.67182 12.8372 3.96409 10.71H0.957275V13.0418C2.43818 15.9831 5.48182 18 9 18Z"
              fill="#34A853"
            />
            <path
              d="M3.96409 10.71C3.78409 10.17 3.68182 9.59318 3.68182 9C3.68182 8.40681 3.78409 7.83 3.96409 7.29V4.95818H0.957273C0.347727 6.17318 0 7.54772 0 9C0 10.4523 0.347727 11.8268 0.957273 13.0418L3.96409 10.71Z"
              fill="#FBBC05"
            />
            <path
              d="M9 3.57955C10.3214 3.57955 11.5077 4.03364 12.4405 4.92545L15.0218 2.34409C13.4632 0.891818 11.4259 0 9 0C5.48182 0 2.43818 2.01682 0.957275 4.95818L3.96409 7.29C4.67182 5.16273 6.65454 3.57955 9 3.57955Z"
              fill="#EA4335"
            />
          </svg>
          <span className="relative z-10">Sign in with Google</span>
        </button>
      </div>
    </div>
  );
}

export default LoginPage;

