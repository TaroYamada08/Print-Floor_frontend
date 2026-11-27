import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'https://pension-muskiness-viewpoint.ngrok-free.dev/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pf_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (api.defaults.baseURL?.includes('ngrok')) {
    config.headers['ngrok-skip-browser-warning'] = 'true';
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestAuthorization =
      error.config?.headers?.get?.('Authorization') ||
      error.config?.headers?.Authorization ||
      error.config?.headers?.authorization;
    const currentToken = localStorage.getItem('pf_token');

    if (
      error.response?.status === 401 &&
      currentToken &&
      requestAuthorization === `Bearer ${currentToken}`
    ) {
      localStorage.removeItem('pf_token');
      localStorage.removeItem('pf_user');
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
