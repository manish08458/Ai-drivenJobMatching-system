import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
});

// Helper to read role-specific token based on current path (fallbacks)
const getTokenForRequest = () => {
  try {
    const path = window.location.pathname || '';
    const recruiterRaw = localStorage.getItem('recruiterAuth');
    const candidateRaw = localStorage.getItem('candidateAuth');

    if (path.startsWith('/recruiter') && recruiterRaw) return JSON.parse(recruiterRaw).token;
    if (path.startsWith('/candidate') && candidateRaw) return JSON.parse(candidateRaw).token;

    // Fallback preference: recruiter then candidate
    if (recruiterRaw) return JSON.parse(recruiterRaw).token;
    if (candidateRaw) return JSON.parse(candidateRaw).token;
  } catch (e) {
    // ignore parsing errors
  }
  return null;
};

// Add JWT token to requests (role-aware)
api.interceptors.request.use(
  (config) => {
    const token = getTokenForRequest();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401 errors (remove role-specific auth only)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401) {
      try {
        const path = window.location.pathname || '';
        if (path.startsWith('/recruiter')) {
          localStorage.removeItem('recruiterAuth');
        } else if (path.startsWith('/candidate')) {
          localStorage.removeItem('candidateAuth');
        } else {
          // if no clear path, try to remove whichever exists for current session preference
          if (localStorage.getItem('recruiterAuth')) localStorage.removeItem('recruiterAuth');
          if (localStorage.getItem('candidateAuth')) localStorage.removeItem('candidateAuth');
        }
      } catch (e) {
        // ignore
      }
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Jobs API
export const jobsAPI = {
  getAll: () => api.get('/jobs'),
  getById: (id) => api.get(`/jobs/${id}`),
  create: (data) => api.post('/jobs', data),
  update: (id, data) => api.put(`/jobs/${id}`, data),
  delete: (id) => api.delete(`/jobs/${id}`),
};

// Resumes API
export const resumesAPI = {
  getAll: () => api.get('/resumes'),
  getById: (id) => api.get(`/resumes/${id}`),
  upload: (formData) => api.post('/resumes/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  }),
  delete: (id) => api.delete(`/resumes/${id}`),
};

// Matches API
export const matchesAPI = {
  getByJob: (jobId) => api.get(`/matches/job/${jobId}`),
  getByResume: (resumeId) => api.get(`/matches/resume/${resumeId}`),
  getById: (id) => api.get(`/matches/${id}`),
  create: (data) => api.post('/matches', data),
  matchAll: (jobId) => api.post(`/matches/job/${jobId}/match-all`),
  updateFeedback: (id, data) => api.put(`/matches/${id}/feedback`, data),
  delete: (id) => api.delete(`/matches/${id}`),
};

// Auth API
export const authAPI = {
  signup: (data) => api.post('/auth/signup', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
};

// Applications API
export const applicationsAPI = {
  getMyApplications: () => api.get('/applications/me'),
  getMatchScore: (data) => api.post('/applications/match/score', data),
  apply: (data) => api.post('/applications/apply', data),
};

// Feedback API
export const feedbackAPI = {
  create: (data) => api.post('/feedback', data),
  getByJob: (jobId) => api.get(`/feedback/job/${jobId}`),
};

// Recruiter API
export const recruiterAPI = {
  getMyJobs: () => api.get('/recruiter/jobs'),
  getJobApplications: (jobId) => api.get(`/recruiter/jobs/${jobId}/applications`),
  searchCandidates: (params) => api.get('/recruiter/candidates/search', { params }),
  getCandidateJobMatch: (candidateId, jobId) => api.get(`/recruiter/candidates/${candidateId}/match/${jobId}`),
};

// Candidate Profile API
export const candidateAPI = {
  getProfile: () => api.get('/candidate/profile'),
  updateProfile: (data) => api.put('/candidate/profile', data),
  getCandidateProfile: (candidateId) => api.get(`/candidate/profile/${candidateId}`),
};

export default api;


