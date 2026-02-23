import React, { useState, useEffect } from 'react';
import { Container, Card, Button, Form, Table, Badge, Alert, Modal, Row, Col, Tabs, Tab, ProgressBar, Spinner } from 'react-bootstrap';
import { jobsAPI, recruiterAPI, feedbackAPI, candidateAPI } from '../services/api';
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
function RecruiterPortal() {
  const [jobs, setJobs] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [showJobForm, setShowJobForm] = useState(false);
  const [showApplicantsModal, setShowApplicantsModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [feedbackData, setFeedbackData] = useState({
    verdict: 'good',
    notes: '',
  });
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    requirements: '',
    skills: '',
    company: '',
    location: '',
    jobLocations: [],
    experience: 0,
    expectation: '',
  });
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [candidateProfile, setCandidateProfile] = useState(null);
  const [newJobLocation, setNewJobLocation] = useState('');
  const [expError, setExpError] = useState('');

  useEffect(() => {
    loadJobs();
  }, []);

  const loadJobs = async () => {
    try {
      const response = await recruiterAPI.getMyJobs();
      setJobs(response.data);
    } catch (err) {
      setError('Failed to load jobs: ' + err.message);
    }
  };

  const loadApplicants = async (jobId) => {
    try {
      const response = await recruiterAPI.getJobApplications(jobId);
      setApplicants(response.data);
    } catch (err) {
      setError('Failed to load applicants: ' + err.message);
    }
  };

  const loadCandidateProfile = async (candidateId) => {
	if (!candidateId) {
		setProfileError('Candidate ID is missing. Cannot load profile.');
		setProfileLoading(false);
		return;
	}
	const idString = String(candidateId).trim();
	if (idString === '' || idString === 'undefined' || idString === 'null') {
		setProfileError('Invalid candidate ID. Cannot load profile.');
		setProfileLoading(false);
		return;
	}
	const isValidObjectId = /^[a-f\d]{24}$/i.test(idString);
	if (!isValidObjectId) {
		setProfileError('Invalid candidate ID format. Please try again.');
		setProfileLoading(false);
		return;
	}

	setProfileLoading(true);
	setProfileError('');
	setCandidateProfile(null);

	const normalizeProfile = (data) => {
		if (!data) return null;
		if (data.success && data.profile) return data.profile;
		if (data._id) return data;
		if (data.data && data.data._id) return data.data;
		return null;
	};

	// First attempt: fetch with Authorization header (ensures JWT sent)
	try {
		// read token from recruiterAuth (recruiter-only action)
		const raw = localStorage.getItem('recruiterAuth');
		if (!raw) {
			console.warn('loadCandidateProfile: no recruiterAuth found in localStorage');
			setProfileError('Authentication required. Please login as recruiter.');
			setProfileLoading(false);
			return;
		}
		let parsed;
		try {
			parsed = JSON.parse(raw);
		} catch (e) {
			console.warn('loadCandidateProfile: recruiterAuth parse error', e);
			setProfileError('Authentication required. Please login as recruiter.');
			setProfileLoading(false);
			return;
		}
		const token = parsed?.token;
		if (!token) {
			console.warn('loadCandidateProfile: recruiterAuth missing token');
			setProfileError('Authentication required. Please login as recruiter.');
			setProfileLoading(false);
			return;
		}

		const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

		// masked log to confirm header is being sent (avoid printing raw token)
		console.log('Fetching candidate profile:', `${API_URL}/candidate/profile/${idString}`, 'with Authorization header (masked)');

		const resp = await fetch(`/api/candidate/profile/${idString}`, {
			method: 'GET',
			headers,
			// NOTE: do NOT include credentials here to avoid requiring Access-Control-Allow-Credentials on the server
			// credentials: 'include',
		});

		if (resp.ok) {
			const data = await resp.json();
			const profileData = normalizeProfile(data);
			if (profileData && profileData._id) {
				// ensure coreExperience is available regardless of variant naming used by backend
				const core =
					profileData.coreExperience ||
					profileData.coreExperienceDomain ||
					profileData.experienceDomain ||
					profileData.core_experience ||
					profileData.experience?.domain ||
					'';
				profileData.coreExperience = core || '';
				setCandidateProfile(profileData);
				setProfileError('');
				setProfileLoading(false);
				return;
			}
		} else {
			// Log status for debugging and allow axios fallback below to run
			console.warn('loadCandidateProfile: fetch returned non-OK status', resp.status);
		}
	} catch (err) {
		// network / CORS errors end up here; try axios fallback below
		console.warn('loadCandidateProfile: primary fetch failed', err);
	}

	// Fallback: try existing candidateAPI (keeps existing behavior if service handles auth)
	try {
		const resp2 = await candidateAPI.getCandidateProfile(idString);
		if (resp2?.status === 200) {
			const profileData = normalizeProfile(resp2.data);
			if (profileData && profileData._id) {
				// normalize coreExperience as above for fallback path
				const core =
					profileData.coreExperience ||
					profileData.coreExperienceDomain ||
					profileData.experienceDomain ||
					profileData.core_experience ||
					profileData.experience?.domain ||
					'';
				profileData.coreExperience = core || '';
				setCandidateProfile(profileData);
				setProfileError('');
				setProfileLoading(false);
				return;
			}
		}
	} catch (err) {
		// ignore and show error below
		console.warn('loadCandidateProfile: candidateAPI fallback failed', err);
	}

	setProfileError('Candidate profile not found. The candidate may have been deleted or the ID is incorrect.');
	setProfileLoading(false);
  };

  // helper: normalize string for location comparison
  const _norm = (s = '') => String(s || '').replace(/,/g, '').trim().toLowerCase();

  // Return first exact matched job location name (original text) when candidate's preferred or secondary preferred matches it.
  const getExactMatchedLocation = (candidate, job) => {
    if (!job) return null;
    const jobLocations = Array.isArray(job.jobLocations) && job.jobLocations.length > 0
      ? job.jobLocations
      : (job.location ? [job.location] : []);
    if (!jobLocations.length) return null;

    const preferredList = candidate?.preferredJobLocation
      ? String(candidate.preferredJobLocation).split(',').map(p => _norm(p)).filter(Boolean)
      : [];
    const secondaryList = candidate?.secondaryPreferredJobLocation
      ? String(candidate.secondaryPreferredJobLocation).split(',').map(p => _norm(p)).filter(Boolean)
      : [];

    for (const jl of jobLocations) {
      const jn = _norm(jl);
      if (preferredList.includes(jn)) return jl.trim();
    }
    for (const jl of jobLocations) {
      const jn = _norm(jl);
      if (secondaryList.includes(jn)) return jl.trim();
    }
    return null;
  };

  const getLocationMatch = (candidate, job) => {
    // Preserve old return values for scoring code (Matched / Partial / Not Matched)
    if (!job) return 'Unknown';

    // Determine list of job locations (array preferred)
    const jobLocations = Array.isArray(job.jobLocations) && job.jobLocations.length > 0
      ? job.jobLocations
      : (job.location ? [job.location] : []);

    // 1) Exact preferred/secondary match => Matched
    const exact = getExactMatchedLocation(candidate, job);
    if (exact) return 'Matched';

    // 2) Partial: candidate currentLocation loosely matches job location (substring/contains)
    const candCurrent = _norm(candidate?.candidateLocation || '');
    if (candCurrent) {
      for (const jl of jobLocations) {
        const jn = _norm(jl);
        if (!jn) continue;
        if (candCurrent.includes(jn) || jn.includes(candCurrent)) {
          return 'Partial';
        }
      }
    }

    // 3) no match
    return 'Not Matched';
  };

  const getLocationMatchColor = (status) => {
    switch (status) {
      case 'Matched':
        return 'success';
      case 'Partial':
        return 'warning';
      default:
        return 'danger';
    }
  };

  // helpers to extract resume-based data (robust to different shapes)
const _arrFrom = (v) => {
	if (!v) return [];
	if (Array.isArray(v)) return v;
	if (typeof v === 'string') return v.split(',').map(s => s.trim()).filter(Boolean);
	return [];
};

const extractResumeSkills = (app) => {
	// prefer explicit resume fields; fall back to parsed resume under candidate if available
	return (
		_arrFrom(app?.resumeSkills)
		.concat(_arrFrom(app?.resume?.skills))
		.concat(_arrFrom(app?.resumeId?.skills))
		.concat(_arrFrom(app?.parsedResume?.skills))
		.concat(_arrFrom(app?.candidateId?.parsedResume?.skills))
	)
		.map(s => String(s).trim())
		.filter(Boolean);
};

const extractResumeExperience = (app) => {
	const candidates = [
		app?.resumeExperience,
		app?.resume?.experience,
		app?.resumeId?.experience,
		app?.parsedResume?.experience,
		app?.candidateId?.parsedResume?.experience,
		app?.candidateId?.resumeExperience,
	];
	for (const v of candidates) {
		const n = Number(v);
		if (!Number.isNaN(n) && isFinite(n)) return Math.max(0, Math.round(n));
	}
	return 0;
};

const extractResumeText = (app) => {
	return String(
		app?.resumeText ||
		app?.resume?.text ||
		app?.resumeId?.text ||
		app?.parsedResume?.text ||
		app?.candidateId?.parsedResume?.text ||
		''
	).toLowerCase();
};

  // compute match score using only resume data (skills, experience, resume text relevance)
  // eslint-disable-next-line no-unused-vars -- reserved for client-side fallback when backend score missing
  const computeMatchScore = (app) => {
	const job = selectedJob;
	if (!job || !app) return 0;

	// required skills from job (normalize)
	const reqSkills = Array.isArray(job.skillsRequired)
		? job.skillsRequired.map(s => String(s).trim()).filter(Boolean)
		: (job.skillsRequired ? String(job.skillsRequired).split(',').map(s => s.trim()).filter(Boolean) : []);
	if (reqSkills.length === 0 && !job.description) {
		// no way to evaluate from resume -> return 0 (conservative)
		return 0;
	}

	// resume-derived data
	const resumeSkills = extractResumeSkills(app).map(s => s.toLowerCase());
	const resumeExp = extractResumeExperience(app);
	const resumeText = extractResumeText(app);

	// 1) Skills score: fraction of required skills present in resume skills
	let skillScore = 0;
	if (reqSkills.length > 0) {
		const matched = reqSkills.filter(rs => resumeSkills.includes(String(rs).toLowerCase())).length;
		skillScore = Math.round((matched / reqSkills.length) * 100);
	}

	// 2) Experience score: based on resume experience vs job required experience
	const jobExp = job.experience || job.experienceRequired || 0;
	let experienceScore = 0;
	if (jobExp === 0) experienceScore = 100;
	else if (resumeExp >= jobExp) experienceScore = 100;
	else experienceScore = Math.max(0, Math.round((resumeExp / jobExp) * 100));

	// 3) Description relevance: simple keyword overlap between job.description and resume text
	let descScore = 0;
	if (job.description && resumeText) {
		const tokens = Array.from(new Set(job.description.toLowerCase()
			.replace(/[^\w\s]/g, ' ')
			.split(/\s+/)
			.filter(t => t.length > 2)));
		if (tokens.length > 0) {
			let matched = 0;
			for (const t of tokens) {
				if (resumeText.includes(t)) matched += 1;
			}
			descScore = Math.round((matched / tokens.length) * 100);
		}
	}

	// weights: skills 0.6, experience 0.25, description 0.15
	const final = Math.round(skillScore * 0.6 + experienceScore * 0.25 + descScore * 0.15);
	return Math.max(0, Math.min(100, final));
};

  const handleAddJobLocation = () => {
    if (!newJobLocation.trim()) return;
    const locationToAdd = newJobLocation.trim();
    
    if (formData.jobLocations.includes(locationToAdd)) {
      setError('This location is already added.');
      return;
    }
    
    if (formData.jobLocations.length >= 4) {
      setError('Maximum 4 job locations allowed.');
      return;
    }
    
    setFormData({
      ...formData,
      jobLocations: [...formData.jobLocations, locationToAdd],
    });
    setNewJobLocation('');
  };

  const handleRemoveJobLocation = (location) => {
    setFormData({
      ...formData,
      jobLocations: formData.jobLocations.filter(loc => loc !== location),
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    // validate experience min/max if provided
    const minVal = formData.experienceMin === '' ? null : Number(formData.experienceMin);
    const maxVal = formData.experienceMax === '' ? null : Number(formData.experienceMax);
    if ((minVal !== null && (Number.isNaN(minVal) || minVal < 0 || minVal > 50)) ||
        (maxVal !== null && (Number.isNaN(maxVal) || maxVal < 0 || maxVal > 50))) {
      setExpError('Experience values must be numbers between 0 and 50.');
      setLoading(false);
      return;
    }
    if (minVal !== null && maxVal !== null && minVal > maxVal) {
      setExpError('Min experience cannot be greater than Max experience.');
      setLoading(false);
      return;
    }
    // build payload (keep original formData intact but add requiredExperience string)
    const payload = { ...formData };
    if (minVal !== null || maxVal !== null) {
      const minFinal = minVal !== null ? minVal : maxVal;
      const maxFinal = maxVal !== null ? maxVal : minVal;
      const reqRange = `${minFinal}-${(maxFinal !== null ? maxFinal : minFinal)}`;
      payload.requiredExperience = reqRange;
      // keep backward compat numeric experience - pick min if available, else max
      payload.experience = minFinal ?? (maxFinal ?? payload.experience);
    }
    try {
      // Send jobLocations with form data; backend will use first location or handle array
      await jobsAPI.create(payload);
      setSuccess('Job posted successfully!');
      setFormData({
        title: '',
        description: '',
        requirements: '',
        skills: '',
        company: '',
        location: '',
        jobLocations: [],
        experience: 0,
        experienceMin: '',
        experienceMax: '',
        expectation: '',
      });
      setNewJobLocation('');
      setShowJobForm(false);
      loadJobs();
    } catch (err) {
      setError('Failed to create job: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleViewApplicants = async (job) => {
    setSelectedJob(job);
    await loadApplicants(job._id);
    setShowApplicantsModal(true);
  };

  const handleViewProfile = async (candidateOrId) => {
    console.log('handleViewProfile clicked ->', candidateOrId);

    // Resolve candidateId and applicant object
    let candidateId = null;
    let appObj = null;

    if (!candidateOrId) {
      setError('Invalid applicant data.');
      return;
    }

    if (typeof candidateOrId === 'string') {
      candidateId = candidateOrId;
      // try to find the applicant object from applicants list
      appObj = applicants.find(a => {
        const cid = a?.candidateId?._id || a?.candidateId;
        return cid === candidateId || a._id === candidateId;
      }) || null;
    } else if (typeof candidateOrId === 'object') {
      // passed full applicant object
      appObj = candidateOrId;
      candidateId = (candidateOrId.candidateId && (candidateOrId.candidateId._1d || candidateOrId.candidateId._id)) || candidateOrId.candidateId || candidateOrId._id;
      // fallback: try to extract string id fields
      if (candidateOrId.candidateId && typeof candidateOrId.candidateId === 'object' && candidateOrId.candidateId._id) {
        candidateId = candidateOrId.candidateId._id;
      } else if (!candidateId && candidateOrId._id) {
        candidateId = candidateOrId._id;
      }
    }

    // final validation
    if (!candidateId || typeof candidateId !== 'string' || candidateId.trim() === '') {
      console.warn('handleViewProfile: could not resolve candidateId, appObj:', appObj, 'input:', candidateOrId);
      setError('Invalid candidate ID.');
      return;
    }

    // set selectedCandidate for modal context (use found appObj or minimal object)
    if (appObj) setSelectedCandidate(appObj);
    else setSelectedCandidate({ candidateId: { _id: candidateId } });

    setShowProfileModal(true);
    console.log('Calling loadCandidateProfile for id:', candidateId);
    await loadCandidateProfile(candidateId);
  };

  // eslint-disable-next-line no-unused-vars -- used when wiring "Give feedback" button to modal
  const handleOpenFeedback = async (app) => {
    if (!app || !app.candidateId) {
      setError('Invalid candidate data. Cannot provide feedback.');
      return;
    }
    setSelectedCandidate(app);
    setShowFeedbackModal(true);
  };

  const handleSubmitFeedback = async () => {
    if (!selectedJob || !selectedCandidate) return;
    setLoading(true);
    setError('');
    try {
      await feedbackAPI.create({
        jobId: selectedJob._id,
        candidateId: selectedCandidate.candidateId._id,
        verdict: feedbackData.verdict,
        notes: feedbackData.notes,
      });
      setSuccess('Feedback submitted successfully!');
      setShowFeedbackModal(false);
      setFeedbackData({ verdict: 'good', notes: '' });
      await loadApplicants(selectedJob._id);
    } catch (err) {
      setError('Failed to submit feedback: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (jobId) => {
    if (window.confirm('Are you sure you want to delete this job?')) {
      try {
        await jobsAPI.delete(jobId);
        loadJobs();
      } catch (err) {
        setError('Failed to delete job: ' + err.message);
      }
    }
  };

  // New helper: prefer backend-provided resume match fields and safely coerce to integer%
const getApplicantScore = (app) => {
	// Common fields that may contain the resume match percentage
	const raw =
		app?.matchScore ??
		app?.score ??
		app?.resumeScore ??
		app?.finalScore ??
		app?.match?.score ??
		app?.matchingScore;
	const n = Number(raw);
	if (!Number.isNaN(n) && isFinite(n)) return Math.round(n);
	// Fallback: 0 (safe)
	return 0;
};

  return (
    <Container>
      {/* UI-only: subtle hover, spacing, modal animation, and progress animation */}
      <style>{`
        /* Row hover: light background, pointer, subtle shadow */
        .table tbody tr:hover {
          background-color: #f8fafc;
          cursor: pointer;
          box-shadow: 0 3px 10px rgba(12, 38, 63, 0.04);
        }
        /* Slightly increased cell padding for breathing room */
        .table tbody td { padding: 0.85rem 0.75rem; }

        /* Smooth width transition for progress bars */
        .progress-bar { transition: width .6s ease-in-out, background-color .2s ease; }

        /* Modal open/close smoothness (fade + scale) */
        .modal .modal-dialog { transition: transform .18s ease, opacity .18s ease; transform: translateY(-8px) scale(.995); opacity: 0; }
        .modal.show .modal-dialog { transform: translateY(0) scale(1); opacity: 1; }

        /* Primary Skills (table) — muted indigo, white text, rounded, subtle hover */
        .modal.show .table .badge.bg-info {
          background-color: #3b4a8a !important; /* muted indigo (enterprise) */
          color: #ffffff !important;
          border-radius: 0.75rem !important;
          padding: 0.35rem 0.6rem !important;
          box-shadow: inset 0 -1px 0 rgba(0,0,0,0.06);
          transition: background-color .12s ease, opacity .12s ease, transform .12s ease;
        }
        .modal.show .table .badge.bg-info:hover {
          background-color: #2e3a6b !important;
          opacity: 0.95;
          transform: translateY(-1px);
        }
      `}</style>

      <h1 className="mb-4">Recruiter Dashboard</h1>

      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert variant="success" dismissible onClose={() => setSuccess('')}>{success}</Alert>}

      <Tabs className="mb-4">
        <Tab eventKey="jobs" title="Job Postings">
          <Card className="mb-4">
            <Card.Header>
              <h3>{showJobForm ? 'Post New Job' : 'Job Postings'}</h3>
            </Card.Header>
            <Card.Body>
              {!showJobForm ? (
                <Button onClick={() => setShowJobForm(true)} variant="primary" className="mb-3">
                  + Post New Job
                </Button>
              ) : (
                <Form onSubmit={handleSubmit}>
                  <h5 className="mb-3">Basic Job Information</h5>

                  <Form.Group className="mb-3">
                    <Form.Label>Job Title *</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      required
                    />
                  </Form.Group>

                  <Form.Group className="mb-3">
                    <Form.Label>Company *</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      required
                    />
                  </Form.Group>

                  <Form.Group className="mb-3">
                    <Form.Label>Location</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.location}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    />
                  </Form.Group>

                  <Form.Group className="mb-3">
                    <Form.Label>Job Description *</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={5}
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      required
                    />
                  </Form.Group>

                  <Form.Group className="mb-3">
                    <Form.Label>Requirements (comma-separated)</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.requirements}
                      onChange={(e) => setFormData({ ...formData, requirements: e.target.value })}
                      placeholder="e.g., 3+ years experience, Bachelor's degree"
                    />
                  </Form.Group>

                  <Form.Group className="mb-4">
                    <Form.Label>Required Skills (comma-separated) *</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.skills}
                      onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
                      placeholder="e.g., JavaScript, React, Node.js, MongoDB"
                      required
                    />
                  </Form.Group>

                  <hr />

                  <h5 className="mb-3">Job Locations</h5>

                  <Form.Group className="mb-4">
                    <Form.Label>Job Locations</Form.Label>
                    <Row className="g-2">
                      <Col xs={9}>
                        <Form.Control
                          type="text"
                          placeholder="e.g. Delhi, Bangalore, Gurgaon"
                          value={newJobLocation}
                          onChange={(e) => setNewJobLocation(e.target.value)}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddJobLocation();
                            }
                          }}
                        />
                      </Col>
                      <Col xs={3}>
                        <Button
                          variant="outline-primary"
                          onClick={handleAddJobLocation}
                          className="w-100"
                        >
                          Add
                        </Button>
                      </Col>
                    </Row>
                    {formData.jobLocations?.length > 0 && (
                      <div className="mt-2">
                        {formData.jobLocations.map((location) => (
                          <Badge key={location} bg="primary" className="me-2 mb-2">
                            {location}
                            <button
                              type="button"
                              onClick={() => handleRemoveJobLocation(location)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#fff',
                                cursor: 'pointer',
                                marginLeft: '6px',
                              }}
                            >
                              ×
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </Form.Group>

                  <hr />

                  <h5 className="mb-3">Additional Details</h5>

                  <Form.Group className="mb-3">
                    <Form.Label>Required Experience (years)</Form.Label>
                    <Row className="g-2">
                      <Col xs={6}>
                        <Form.Control
                          type="number"
                          min="0"
                          max="50"
                          value={formData.experienceMin}
                          onChange={(e) => {
                            const v = e.target.value === '' ? '' : Math.max(0, Math.min(50, parseInt(e.target.value) || 0));
                            setFormData({ ...formData, experienceMin: v });
                            setExpError('');
                          }}
                          placeholder="Min (e.g., 0)"
                        />
                      </Col>
                      <Col xs={6}>
                        <Form.Control
                          type="number"
                          min="0"
                          max="50"
                          value={formData.experienceMax}
                          onChange={(e) => {
                            const v = e.target.value === '' ? '' : Math.max(0, Math.min(50, parseInt(e.target.value) || 0));
                            setFormData({ ...formData, experienceMax: v });
                            setExpError('');
                          }}
                          placeholder="Max (e.g., 5)"
                        />
                      </Col>
                    </Row>
                    {expError && <div className="text-danger small mt-1">{expError}</div>}
                  </Form.Group>

                  <Form.Group className="mb-4">
                    <Form.Label>Salary</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.expectation}
                      onChange={(e) => setFormData({ ...formData, expectation: e.target.value })}
                      placeholder="e.g. 800000 - 1000000"
                    />
                  </Form.Group>

                  <div className="d-flex gap-2">
                    <Button type="submit" variant="primary" disabled={loading}>
                      {loading ? 'Posting...' : 'Post Job'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setShowJobForm(false);
                        setFormData({
                          title: '',
                          description: '',
                          requirements: '',
                          skills: '',
                          company: '',
                          location: '',
                          jobLocations: [],
                          experience: 0,
                          experienceMin: '',
                          experienceMax: '',
                          expectation: '',
                        });
                        setNewJobLocation('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </Form>
              )}
            </Card.Body>
          </Card>

          <section className="mb-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h3 className="mb-0">Posted Jobs</h3>
              <div className="text-muted small">{jobs.length} posted</div>
            </div>

            {jobs.length === 0 ? (
              <Card>
                <Card.Body>
                  <p className="text-muted mb-0">No jobs posted yet. Click "Post New Job" to add one.</p>
                </Card.Body>
              </Card>
            ) : (
              <Row className="g-3">
                {jobs.map((job) => (
                  <Col key={job._id} xs={12} md={6} lg={4}>
                    <Card className="job-card h-100">
                      <Card.Body className="d-flex flex-column">
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <div>
                            <Card.Title className="mb-1">{job.title}</Card.Title>
                            <Card.Subtitle className="text-muted small">{job.company} • {job.location || 'N/A'}</Card.Subtitle>
                          </div>
                          <div className="text-end">
                            <div className="small text-muted">{new Date(job.createdAt).toLocaleDateString()}</div>
                          </div>
                        </div>

                        <div className="mb-3">
                          {job.skillsRequired?.map((skill, idx) => (
                            <Badge key={idx} bg="light" text="dark" className="me-1 skill-pill">
                              {skill}
                            </Badge>
                          ))}
                        </div>

                        <div className="mt-auto d-flex gap-2 job-actions">
                          <Button size="sm" variant="outline-info" onClick={() => handleViewApplicants(job)}>
                            View Applicants
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => handleDelete(job._id)}>
                            Delete
                          </Button>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </section>
        </Tab>
      </Tabs>

      {/* Matching Candidates List Modal */}
      <Modal show={showApplicantsModal} onHide={() => setShowApplicantsModal(false)} size="xl" centered>
        <Modal.Header closeButton>
          <Modal.Title>
            Matching Candidates for {selectedJob?.title}
            {applicants.length > 0 && <Badge bg="primary" className="ms-2">{applicants.length}</Badge>}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {applicants.length === 0 ? (
            <Alert variant="info" className="mb-0">No applicants yet.</Alert>
          ) : (
            <div className="table-responsive">
              <Table hover className="mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Candidate Name</th>
                    <th>Primary Skills</th>
                    <th>Experience</th>
                    <th>Location Match</th>
                    <th>Match Score</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {applicants
                    .map(app => ({ app, score: getApplicantScore(app) }))
                    .sort((a, b) => b.score - a.score)
                    .map(({ app, score }) => {
                      const matchedLoc = getExactMatchedLocation(app.candidateId, selectedJob);
                      if (matchedLoc) {
                        // exact match found: show location name in green badge
                        return (
                          <tr key={app._id}>
                            <td>
                              <div>
                                <strong>{app.candidateId?.name || 'N/A'}</strong>
                                <br />
                                <small className="text-muted">{app.candidateId?.email || 'N/A'}</small>
                              </div>
                            </td>
                            <td>
                              {(app.candidateId?.primarySkills || []).slice(0, 3).map((skill, idx) => (
                                <Badge key={idx} bg="info" className="me-1 mb-1">{skill}</Badge>
                              ))}
                              {app.candidateId?.primarySkills?.length > 3 && (
                                <Badge bg="light" text="dark">+{app.candidateId.primarySkills.length - 3}</Badge>
                              )}
                            </td>
                            <td>{app.candidateId?.experience || 0} yrs</td>
                            <td><Badge bg="success" title={`Matched location: ${matchedLoc}`}>{matchedLoc}</Badge></td>
                            <td style={{ minWidth: 140 }}>
                              <div className="mb-1"><strong>{score}%</strong></div>
                              <ProgressBar title="AI Match Score based on skills, experience & location" now={score} variant={score >= 70 ? 'success' : score >= 50 ? 'warning' : 'danger'} style={{ height: '8px' }} />
                            </td>
                            <td>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  const cid = app?.candidateId?._id || app?.candidateId || app._id;
                                  console.log('View Profile button clicked for app:', app, 'resolved cid:', cid);
                                  handleViewProfile(cid);
                                }}
                              >
                                View Profile
                              </Button>
                            </td>
                          </tr>
                        );
                      }

                      // No exact match: display Partial or Not Matched accordingly
                      const locationMatch = getLocationMatch(app.candidateId, selectedJob);
                      const locationColor = getLocationMatchColor(locationMatch);
                      return (
                        <tr key={app._id}>
                          <td>
                            <div>
                              <strong>{app.candidateId?.name || 'N/A'}</strong>
                              <br />
                              <small className="text-muted">{app.candidateId?.email || 'N/A'}</small>
                            </div>
                          </td>
                          <td>
                            {(app.candidateId?.primarySkills || []).slice(0, 3).map((skill, idx) => (
                              <Badge key={idx} bg="info" className="me-1 mb-1">{skill}</Badge>
                            ))}
                            {app.candidateId?.primarySkills?.length > 3 && (
                              <Badge bg="light" text="dark">+{app.candidateId.primarySkills.length - 3}</Badge>
                            )}
                          </td>
                          <td>{app.candidateId?.experience || 0} yrs</td>
                          <td><Badge bg={locationColor} title={locationMatch === 'Partial' ? 'Partial match' : 'Not matched'}>{locationMatch}</Badge></td>
                          <td style={{ minWidth: 140 }}>
                            <div className="mb-1"><strong>{score}%</strong></div>
                            <ProgressBar title="AI Match Score based on skills, experience & location" now={score} variant={score >= 70 ? 'success' : score >= 50 ? 'warning' : 'danger'} style={{ height: '8px' }} />
                          </td>
                          <td>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                const cid = app?.candidateId?._id || app?.candidateId || app._id;
                                console.log('View Profile button clicked for app:', app, 'resolved cid:', cid);
                                handleViewProfile(cid);
                              }}
                            >
                              View Profile
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </Table>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowApplicantsModal(false)}>Close</Button>
        </Modal.Footer>
      </Modal>

      {/* Candidate Profile Modal */}
      <Modal show={showProfileModal} onHide={() => setShowProfileModal(false)} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title>Candidate Profile: {selectedCandidate?.candidateId?.name || 'Unknown'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {profileLoading ? (
            <div className="text-center py-5">
              <Spinner animation="border" role="status" className="mb-3" />
              <p className="text-muted">Loading candidate profile...</p>
            </div>
          ) : profileError ? (
            <Alert variant="danger">{profileError}</Alert>
          ) : candidateProfile ? (
            <>
              <div className="mb-4 p-3 bg-light rounded">
                <Row>
                  <Col md={8}>
                    <h5 className="mb-2">{candidateProfile.name}</h5>
                    <p className="mb-1"><strong>Email:</strong> {candidateProfile.email}</p>
                    {candidateProfile.candidatePhone && <p className="mb-1"><strong>Phone:</strong> {candidateProfile.candidatePhone}</p>}
                  </Col>
                  <Col md={4} className="text-end">
                    <div className="mb-2">
                      <div className="display-6 text-primary">{getApplicantScore(selectedCandidate) ?? 0}</div>
                      <small className="text-muted">Match Score</small>
                    </div>
                  </Col>
                </Row>
              </div>

              <div className="mb-3">
                <strong>Primary Skills:</strong>
                <div className="mt-2">
                  {candidateProfile.primarySkills?.map((s,i) => <Badge key={i} bg="success" className="me-1 mb-1">{s}</Badge>)}
                </div>
              </div>

              <div className="mb-3">
                <strong>Secondary Skills:</strong>
                <div className="mt-2">
                  {candidateProfile.secondarySkills?.map((s,i) => <Badge key={i} bg="secondary" className="me-1 mb-1">{s}</Badge>)}
                </div>
              </div>

              <p><strong>Experience:</strong> {candidateProfile.experience || 0} years</p>
              <p><strong>Core Experience / Domain:</strong> {candidateProfile.coreExperience ? candidateProfile.coreExperience : 'Not Provided'}</p>
              {candidateProfile.candidateLocation && <p><strong>Current Location:</strong> {candidateProfile.candidateLocation}</p>}
              {candidateProfile.preferredJobLocation && <p><strong>Preferred Location:</strong> {candidateProfile.preferredJobLocation}</p>}
              {candidateProfile.expectation && <p><strong>Expectation:</strong> {candidateProfile.expectation}</p>}
              {candidateProfile.resume && (
                <p><strong>Resume:</strong> <a href={candidateProfile.resume.url || '#'} target="_blank" rel="noreferrer">{candidateProfile.resume.fileName || 'View'}</a></p>
              )}
            </>
          ) : (
            <Alert variant="warning">No candidate profile available.</Alert>
          )}
        </Modal.Body>
      </Modal>

      {/* Feedback Modal */}
      <Modal show={showFeedbackModal} onHide={() => setShowFeedbackModal(false)} size="md" centered>
        <Modal.Header closeButton>
          <Modal.Title>Feedback for {selectedCandidate?.candidateId?.name}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group className="mb-3">
              <Form.Label><strong>Verdict *</strong></Form.Label>
              <Form.Select value={feedbackData.verdict} onChange={(e) => setFeedbackData({ ...feedbackData, verdict: e.target.value })}>
                <option value="good">✓ Good Match</option>
                <option value="bad">✗ Bad Match</option>
              </Form.Select>
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label><strong>Notes</strong></Form.Label>
              <Form.Control as="textarea" rows={4} value={feedbackData.notes} onChange={(e) => setFeedbackData({ ...feedbackData, notes: e.target.value })} placeholder="Add any notes about this candidate..." />
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowFeedbackModal(false)}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmitFeedback} disabled={loading}>{loading ? 'Submitting...' : 'Submit Feedback'}</Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
}

export default RecruiterPortal;
