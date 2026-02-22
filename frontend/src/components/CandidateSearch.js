import React, { useState, useEffect } from 'react';
import {
  Card,
  Form,
  Button,
  Badge,
  Alert,
  Modal,
  Row,
  Col,
  Spinner,
} from 'react-bootstrap';
import { recruiterAPI } from '../services/api';

function CandidateSearch({ selectedJob }) {
  const [searchParams, setSearchParams] = useState({
    candidateName: '',
    primarySkills: '',
    secondarySkills: '',
    candidateLocation: '',
    preferredJobLocation: '',
    experienceMin: '',
    experienceMax: '',
    coreExperience: '',
    expectation: '',
  });

  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);

  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [matchDetails, setMatchDetails] = useState(null);
  const [showMatchModal, setShowMatchModal] = useState(false);
  const [matchLoading, setMatchLoading] = useState(false);

  const handleParamChange = (e) => {
    const { name, value } = e.target;
    setSearchParams({ ...searchParams, [name]: value });
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    setSearching(true);
    setError('');
    setSearched(true);

    try {
      // Build query params, excluding empty fields
      const params = {};
      Object.keys(searchParams).forEach(key => {
        if (searchParams[key] && searchParams[key].trim()) {
          params[key] = searchParams[key].trim();
        }
      });

      const response = await recruiterAPI.searchCandidates(params);
      if (response.data.success) {
        setResults(response.data.data || []);
        if (response.data.data?.length === 0) {
          setError('No candidates found matching your criteria.');
        }
      } else {
        setError('Search failed. Please try again.');
      }
    } catch (err) {
      setError('Failed to search candidates: ' + (err.response?.data?.message || err.message));
    } finally {
      setSearching(false);
    }
  };

  const handleViewMatch = async (candidate) => {
    if (!selectedJob) {
      setError('Please select a job first to view match details');
      return;
    }

    setSelectedCandidate(candidate);
    setMatchLoading(true);
    setError('');

    try {
      const response = await recruiterAPI.getCandidateJobMatch(candidate._id, selectedJob._id);
      if (response.data.success) {
        setMatchDetails(response.data.matching);
        setShowMatchModal(true);
      } else {
        setError('Failed to load match details');
      }
    } catch (err) {
      setError('Failed to load match details: ' + (err.response?.data?.message || err.message));
    } finally {
      setMatchLoading(false);
    }
  };

  const handleClearFilters = () => {
    setSearchParams({
      candidateName: '',
      primarySkills: '',
      secondarySkills: '',
      candidateLocation: '',
      preferredJobLocation: '',
      experienceMin: '',
      experienceMax: '',
      coreExperience: '',
      expectation: '',
    });
    setResults([]);
    setSearched(false);
    setError('');
  };

  return (
    <>
      {error && (
        <Alert variant="danger" dismissible onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Search Panel */}
      <Card className="mb-4">
        <Card.Header>
          <h5 className="mb-0">Step 2: Search & Filter Candidates</h5>
        </Card.Header>
        <Card.Body>
          <Form onSubmit={handleSearch}>
            <Row className="g-3">
              {/* Name Search */}
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Candidate Name</Form.Label>
                  <Form.Control
                    type="text"
                    name="candidateName"
                    placeholder="e.g., John Doe"
                    value={searchParams.candidateName}
                    onChange={handleParamChange}
                  />
                </Form.Group>
              </Col>

              {/* Primary Skills */}
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Primary Skills</Form.Label>
                  <Form.Control
                    type="text"
                    name="primarySkills"
                    placeholder="e.g., React, Node.js, Python"
                    value={searchParams.primarySkills}
                    onChange={handleParamChange}
                  />
                  <Form.Text className="text-muted">Comma-separated</Form.Text>
                </Form.Group>
              </Col>

              {/* Secondary Skills */}
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Secondary Skills</Form.Label>
                  <Form.Control
                    type="text"
                    name="secondarySkills"
                    placeholder="e.g., MongoDB, AWS"
                    value={searchParams.secondarySkills}
                    onChange={handleParamChange}
                  />
                  <Form.Text className="text-muted">Comma-separated</Form.Text>
                </Form.Group>
              </Col>

              {/* Current Location */}
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Current Location</Form.Label>
                  <Form.Control
                    type="text"
                    name="candidateLocation"
                    placeholder="e.g., San Francisco, CA"
                    value={searchParams.candidateLocation}
                    onChange={handleParamChange}
                  />
                </Form.Group>
              </Col>

              {/* Preferred Job Location */}
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Preferred Job Location</Form.Label>
                  <Form.Control
                    type="text"
                    name="preferredJobLocation"
                    placeholder="e.g., New York, Remote"
                    value={searchParams.preferredJobLocation}
                    onChange={handleParamChange}
                  />
                </Form.Group>
              </Col>

              {/* Min Experience */}
              <Col md={3}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Min Experience (yrs)</Form.Label>
                  <Form.Control
                    type="number"
                    name="experienceMin"
                    min="0"
                    max="100"
                    placeholder="0"
                    value={searchParams.experienceMin}
                    onChange={handleParamChange}
                  />
                </Form.Group>
              </Col>

              {/* Max Experience */}
              <Col md={3}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Max Experience (yrs)</Form.Label>
                  <Form.Control
                    type="number"
                    name="experienceMax"
                    min="0"
                    max="100"
                    placeholder="100"
                    value={searchParams.experienceMax}
                    onChange={handleParamChange}
                  />
                </Form.Group>
              </Col>

              {/* Core Experience Domain */}
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Core Experience Domain</Form.Label>
                  <Form.Control
                    type="text"
                    name="coreExperience"
                    placeholder="e.g., Full Stack Development"
                    value={searchParams.coreExperience}
                    onChange={handleParamChange}
                  />
                </Form.Group>
              </Col>

              {/* Expectation */}
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="small fw-bold">Salary/Role Expectation</Form.Label>
                  <Form.Control
                    type="text"
                    name="expectation"
                    placeholder="e.g., $120k-150k or Senior Developer"
                    value={searchParams.expectation}
                    onChange={handleParamChange}
                  />
                </Form.Group>
              </Col>
            </Row>

            {/* Search & Clear Buttons */}
            <div className="mt-4 d-flex gap-2">
              <Button
                variant="primary"
                type="submit"
                disabled={searching}
              >
                {searching ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Searching...
                  </>
                ) : (
                  'Search Candidates'
                )}
              </Button>
              <Button
                variant="secondary"
                type="button"
                onClick={handleClearFilters}
              >
                Clear All Filters
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>

      {/* Results Section */}
      {searched && (
        <Card>
          <Card.Header className="bg-light">
            <h5 className="mb-0">
              Step 3: Search Results
              {!searching && results.length > 0 && (
                <Badge bg="primary" className="ms-2">
                  {results.length} found
                </Badge>
              )}
            </h5>
          </Card.Header>
          <Card.Body>
            {searching ? (
              <div className="text-center py-5">
                <Spinner animation="border" role="status" className="mb-2" />
                <p className="text-muted">Searching candidates...</p>
              </div>
            ) : results.length === 0 ? (
              <Alert variant="info" className="mb-0">
                No candidates found matching your criteria. Try adjusting your filters.
              </Alert>
            ) : (
              <div className="candidates-list">
                {results.map((candidate) => (
                  <Card key={candidate._id} className="mb-3">
                    <Card.Body>
                      <Row>
                        <Col md={6}>
                          <h6 className="mb-1">{candidate.name}</h6>
                          <p className="text-muted small mb-2">{candidate.email}</p>
                          {candidate.candidatePhone && (
                            <p className="text-muted small">📞 {candidate.candidatePhone}</p>
                          )}
                        </Col>
                        <Col md={6} className="text-end">
                          <Button
                            size="sm"
                            variant="outline-primary"
                            onClick={() => handleViewMatch(candidate)}
                            disabled={!selectedJob || matchLoading}
                          >
                            {matchLoading ? 'Loading...' : 'View Match'}
                          </Button>
                        </Col>
                      </Row>

                      <hr className="my-2" />

                      <Row className="g-2 small">
                        {/* Skills */}
                        {candidate.primarySkills?.length > 0 && (
                          <Col xs={12} md={6}>
                            <div>
                              <strong>Primary Skills:</strong>
                              <div className="mt-1">
                                {candidate.primarySkills.slice(0, 3).map((skill, idx) => (
                                  <Badge key={idx} bg="info" className="me-1 mb-1">
                                    {skill}
                                  </Badge>
                                ))}
                                {candidate.primarySkills.length > 3 && (
                                  <Badge bg="light" text="dark">
                                    +{candidate.primarySkills.length - 3}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </Col>
                        )}

                        {/* Experience */}
                        {candidate.experience > 0 && (
                          <Col xs={12} md={6}>
                            <div>
                              <strong>Experience:</strong>
                              <p className="mb-0">{candidate.experience} years</p>
                            </div>
                          </Col>
                        )}

                        {/* Location */}
                        {candidate.preferredJobLocation && (
                          <Col xs={12} md={6}>
                            <div>
                              <strong>📍 Preferred Location:</strong>
                              <p className="mb-0">{candidate.preferredJobLocation}</p>
                            </div>
                          </Col>
                        )}

                        {/* Core Experience */}
                        {candidate.coreExperience && (
                          <Col xs={12} md={6}>
                            <div>
                              <strong>Core Domain:</strong>
                              <p className="mb-0" title={candidate.coreExperience}>
                                {candidate.coreExperience.substring(0, 40)}
                                {candidate.coreExperience.length > 40 && '...'}
                              </p>
                            </div>
                          </Col>
                        )}
                      </Row>
                    </Card.Body>
                  </Card>
                ))}
              </div>
            )}
          </Card.Body>
        </Card>
      )}

      {/* Match Details Modal */}
      <Modal show={showMatchModal} onHide={() => setShowMatchModal(false)} size="lg" centered>
        <Modal.Header closeButton className="bg-light">
          <Modal.Title>
            Match Analysis: {selectedCandidate?.name} → {selectedJob?.title}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {matchDetails && (
            <>
              {/* Match Score Display */}
              <div className="mb-4 p-4 bg-gradient rounded text-center border-2">
                <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#0d6efd' }}>
                  {matchDetails.basicMatchScore}%
                </div>
                <small className="text-muted">Overall Match Score</small>

                <Row className="mt-3 g-2">
                  <Col xs={6}>
                    <div className="small">
                      <strong>Skills:</strong> {matchDetails.skillMatchScore}%
                    </div>
                  </Col>
                  <Col xs={6}>
                    <div className="small">
                      <Badge bg={matchDetails.locationMatch ? 'success' : 'warning'}>
                        Location: {matchDetails.locationMatch ? '✓ Match' : '✗ No Match'}
                      </Badge>
                    </div>
                  </Col>
                </Row>
              </div>

              {/* Matched Skills */}
              {matchDetails.matchedSkills?.length > 0 && (
                <div className="mb-3">
                  <h6 className="text-success">
                    ✓ Matched Skills ({matchDetails.matchedSkills.length})
                  </h6>
                  <div>
                    {matchDetails.matchedSkills.map((skill, idx) => (
                      <Badge key={idx} bg="success" className="me-2 mb-2">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing Skills */}
              {matchDetails.missingSkills?.length > 0 && (
                <div className="mb-3">
                  <h6 className="text-danger">
                    ✗ Missing Skills ({matchDetails.missingSkills.length})
                  </h6>
                  <div>
                    {matchDetails.missingSkills.map((skill, idx) => (
                      <Badge key={idx} bg="danger" className="me-2 mb-2">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Experience Match */}
              <div className="mb-3">
                <h6>Experience</h6>
                <p className="mb-1">
                  <strong>Candidate:</strong> {selectedCandidate?.experience || 0} years
                </p>
                <p className="mb-0">
                  <strong>Required:</strong> {matchDetails.jobExperience || 0} years
                  {matchDetails.experienceMatch && (
                    <Badge bg="success" className="ms-2">✓ Meets requirement</Badge>
                  )}
                  {!matchDetails.experienceMatch && (
                    <Badge bg="warning" className="ms-2">⚠ Below requirement</Badge>
                  )}
                </p>
              </div>

              {/* Candidate Details */}
              <div className="p-3 bg-light rounded">
                <h6>Candidate Profile Summary</h6>
                <small>
                  {selectedCandidate?.candidatePhone && (
                    <p className="mb-1"><strong>Phone:</strong> {selectedCandidate.candidatePhone}</p>
                  )}
                  {selectedCandidate?.coreExperience && (
                    <p className="mb-1"><strong>Core:</strong> {selectedCandidate.coreExperience}</p>
                  )}
                  {selectedCandidate?.expectation && (
                    <p className="mb-0"><strong>Expectation:</strong> {selectedCandidate.expectation}</p>
                  )}
                </small>
              </div>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowMatchModal(false)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}

export default CandidateSearch;
