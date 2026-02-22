import React, { useState, useEffect } from 'react';
import { Container, Card, Form, Button, Alert, Badge, InputGroup } from 'react-bootstrap';
import { candidateAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';

function CandidateProfile() {
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    candidatePhone: '',
    primarySkills: [],
    secondarySkills: [],
    candidateLocation: '',
    preferredJobLocation: '',
    secondaryPreferredJobLocation: '',
    experience: 0,
    coreExperience: '',
    expectation: '',
  });
  const [newPrimarySkill, setNewPrimarySkill] = useState('');
  const [newSecondarySkill, setNewSecondarySkill] = useState('');
  const [primaryError, setPrimaryError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const response = await candidateAPI.getProfile();
      if (response.data.success) {
        const profile = response.data.profile;
        setFormData({
          candidatePhone: profile.candidatePhone || '',
          primarySkills: profile.primarySkills || [],
          secondarySkills: profile.secondarySkills || [],
          candidateLocation: profile.candidateLocation || '',
          preferredJobLocation: profile.preferredJobLocation || '',
          secondaryPreferredJobLocation: profile.secondaryPreferredJobLocation || '',
          experience: profile.experience || 0,
          coreExperience: profile.coreExperience || '',
          expectation: profile.expectation || '',
        });
      }
    } catch (err) {
      setError('Failed to load profile: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleAddPrimarySkill = () => {
    if (!newPrimarySkill.trim()) return;
    const skillToAdd = newPrimarySkill.trim();
    if (!formData.primarySkills.includes(skillToAdd)) {
      setFormData({ ...formData, primarySkills: [...formData.primarySkills, skillToAdd] });
    }
    setNewPrimarySkill('');
    setPrimaryError('');
  };

  const handleAddSecondarySkill = () => {
    if (!newSecondarySkill.trim()) return;
    const skillToAdd = newSecondarySkill.trim();
    if (!formData.secondarySkills.includes(skillToAdd)) {
      setFormData({ ...formData, secondarySkills: [...formData.secondarySkills, skillToAdd] });
    }
    setNewSecondarySkill('');
  };

  const handleRemoveSkill = (skill, type) => {
    if (type === 'primary') {
      setFormData({ ...formData, primarySkills: formData.primarySkills.filter(s => s !== skill) });
    } else {
      setFormData({ ...formData, secondarySkills: formData.secondarySkills.filter(s => s !== skill) });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    // Validation: at least one primary skill required (candidate-side)
    if (!formData.primarySkills || formData.primarySkills.length === 0) {
      setPrimaryError('Please add at least one primary skill.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await candidateAPI.updateProfile(formData);
      if (response.data.success) {
        setSuccess('Profile updated successfully!');
        setPrimaryError('');
      }
    } catch (err) {
      setError('Failed to update profile: ' + (err.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Container className="text-center mt-5"><p>Loading profile...</p></Container>;
  }

  return (
    <Container className="py-4">
      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert variant="success" dismissible onClose={() => setSuccess('')}>{success}</Alert>}

      <Card className="glass-card">
        <Card.Header>
          <h3 className="mb-0">My Profile</h3>
        </Card.Header>
        <Card.Body>
          <Form onSubmit={handleSubmit}>
            {/* Basic Info */}
            <h5 className="mb-3">Basic Information</h5>

            <Form.Group className="mb-3">
              <Form.Label>Full Name <span className="text-danger">*</span></Form.Label>
              <Form.Control type="text" value={user?.name || ''} disabled />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Email <span className="text-danger">*</span></Form.Label>
              <Form.Control type="email" value={user?.email || ''} disabled />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Phone Number <span className="text-danger">*</span></Form.Label>
              <Form.Control
                type="tel"
                value={formData.candidatePhone}
                onChange={(e) => setFormData({ ...formData, candidatePhone: e.target.value })}
                placeholder="e.g., +91 9876543210"
              />
            </Form.Group>

            <hr />

            {/* Skills */}
            <h5 className="mb-3">Skills</h5>

            <Form.Group className="mb-3">
              <Form.Label>Primary Skills <span className="text-danger">*</span></Form.Label>
              <InputGroup className="mb-2">
                <Form.Control
                  placeholder="Enter primary skill (e.g., React)"
                  value={newPrimarySkill}
                  onChange={(e) => setNewPrimarySkill(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPrimarySkill();
                    }
                  }}
                />
                <Button variant="outline-primary" onClick={handleAddPrimarySkill}>Add</Button>
              </InputGroup>
              {primaryError && <div className="text-danger small mb-2">{primaryError}</div>}
              {formData.primarySkills.length > 0 && (
                <div className="mb-3">
                  {formData.primarySkills.map((skill) => (
                    <Badge key={skill} bg="success" className="me-2 mb-2">
                      {skill}
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill, 'primary')}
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

            <Form.Group className="mb-3">
              <Form.Label>Secondary Skills (optional)</Form.Label>
              <InputGroup className="mb-2">
                <Form.Control
                  placeholder="Enter secondary skill (e.g., Docker)"
                  value={newSecondarySkill}
                  onChange={(e) => setNewSecondarySkill(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSecondarySkill();
                    }
                  }}
                />
                <Button variant="outline-secondary" onClick={handleAddSecondarySkill}>Add</Button>
              </InputGroup>
              {formData.secondarySkills.length > 0 && (
                <div className="mb-3">
                  {formData.secondarySkills.map((skill) => (
                    <Badge key={skill} bg="secondary" className="me-2 mb-2">
                      {skill}
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill, 'secondary')}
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

            {/* Experience */}
            <h5 className="mb-3">Experience</h5>

            <Form.Group className="mb-3">
              <Form.Label>Years of Experience</Form.Label>
              <Form.Control
                type="number"
                min="0"
                max="100"
                value={formData.experience}
                onChange={(e) =>
                  setFormData({ ...formData, experience: parseInt(e.target.value) || 0 })
                }
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Core Experience / Domain</Form.Label>
              <Form.Control
                type="text"
                value={formData.coreExperience}
                onChange={(e) => setFormData({ ...formData, coreExperience: e.target.value })}
                placeholder="e.g., Full Stack Web Development"
              />
            </Form.Group>

            <hr />

            {/* Locations */}
            <h5 className="mb-3">Location Preferences</h5>

            <Form.Group className="mb-3">
              <Form.Label>Current Location</Form.Label>
              <Form.Control
                type="text"
                value={formData.candidateLocation}
                onChange={(e) => setFormData({ ...formData, candidateLocation: e.target.value })}
                placeholder="e.g., Delhi, India"
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Preferred Job Location</Form.Label>
              <Form.Control
                type="text"
                value={formData.preferredJobLocation}
                onChange={(e) => setFormData({ ...formData, preferredJobLocation: e.target.value })}
                placeholder="e.g., Bengaluru, India"
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Secondary Preferred Location</Form.Label>
              <Form.Control
                type="text"
                value={formData.secondaryPreferredJobLocation}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    secondaryPreferredJobLocation: e.target.value,
                  })
                }
                placeholder="e.g., Gurugram, India"
              />
            </Form.Group>

            <hr />

            {/* Expectations */}
            <h5 className="mb-3">Job Expectations</h5>

            <Form.Group className="mb-3">
              <Form.Label>Salary / Role Expectation</Form.Label>
              <Form.Control
                type="text"
                value={formData.expectation}
                onChange={(e) => setFormData({ ...formData, expectation: e.target.value })}
                placeholder="e.g., 12–14 LPA CTC or Senior Developer"
              />
            </Form.Group>

            <div className="d-flex gap-2">
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile'}
              </Button>
              <Button variant="secondary" onClick={loadProfile} type="button">
                Reset
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}

export default CandidateProfile;
