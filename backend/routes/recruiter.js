const express = require('express');
const router = express.Router();
const Job = require('../models/Job');
const User = require('../models/User');
const Application = require('../models/Application');
const Feedback = require('../models/Feedback');
const Resume = require('../models/Resume');
const { requireAuth, requireRole } = require('../middleware/auth');

// Get recruiter's own jobs
router.get('/jobs', requireAuth, requireRole('recruiter'), async (req, res) => {
  try {
    const jobs = await Job.find({ recruiterId: req.user._id }).sort({ createdAt: -1 });
    res.json(jobs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET job applications with candidate profile data
router.get('/jobs/:jobId/applications', requireAuth, requireRole('recruiter'), async (req, res) => {
  try {
    const { jobId } = req.params;

    // Get applications for this job with populated candidate data
    const applications = await Application.find({ jobId })
      .populate({
        path: 'candidateId',
        select: 'name email candidatePhone primarySkills secondarySkills candidateLocation preferredJobLocation experience coreExperience expectation profileCompletedAt',
      })
      .populate('resumeId', 'fileName')
      .sort({ matchScore: -1, createdAt: -1 });

    // Fetch additional feedback for each application
    const applicationsWithFeedback = await Promise.all(
      applications.map(async (app) => {
        const feedbacks = await Feedback.find({
          jobId,
          candidateId: app.candidateId._id,
        }).sort({ createdAt: -1 });

        return {
          ...app.toObject(),
          feedbacks,
        };
      })
    );

    res.json(applicationsWithFeedback);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET all candidates with advanced search and filtering
router.get('/candidates', requireAuth, requireRole('recruiter'), async (req, res) => {
  try {
    const {
      candidateName,
      primarySkills,
      secondarySkills,
      candidateLocation,
      preferredJobLocation,
      experienceMin,
      experienceMax,
      coreExperience,
      expectation,
      limit = 50,
      skip = 0,
    } = req.query;

    // Build MongoDB query
    const query = { role: 'candidate' };

    // Text search on name
    if (candidateName) {
      query.name = { $regex: candidateName, $options: 'i' };
    }

    // Primary skills filter (match any)
    if (primarySkills) {
      const skillsArray = Array.isArray(primarySkills)
        ? primarySkills
        : primarySkills.split(',').map(s => s.trim());
      query.primarySkills = { $in: skillsArray };
    }

    // Secondary skills filter (match any)
    if (secondarySkills) {
      const skillsArray = Array.isArray(secondarySkills)
        ? secondarySkills
        : secondarySkills.split(',').map(s => s.trim());
      query.secondarySkills = { $in: skillsArray };
    }

    // Location filters
    if (candidateLocation) {
      query.candidateLocation = { $regex: candidateLocation, $options: 'i' };
    }
    if (preferredJobLocation) {
      query.preferredJobLocation = { $regex: preferredJobLocation, $options: 'i' };
    }

    // Experience range filter
    if (experienceMin !== undefined || experienceMax !== undefined) {
      query.experience = {};
      if (experienceMin !== undefined) {
        query.experience.$gte = parseInt(experienceMin);
      }
      if (experienceMax !== undefined) {
        query.experience.$lte = parseInt(experienceMax);
      }
    }

    // Core experience text search
    if (coreExperience) {
      query.coreExperience = { $regex: coreExperience, $options: 'i' };
    }

    // Expectation text search
    if (expectation) {
      query.expectation = { $regex: expectation, $options: 'i' };
    }

    // Execute query with pagination
    const candidates = await User.find(query)
      .select('-passwordHash')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ createdAt: -1 });

    // Get total count for pagination
    const total = await User.countDocuments(query);

    res.json({
      success: true,
      data: candidates,
      pagination: {
        total,
        limit: parseInt(limit),
        skip: parseInt(skip),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET candidate profile with match score against a specific job
router.get('/candidates/:candidateId/match/:jobId', requireAuth, requireRole('recruiter'), async (req, res) => {
  try {
    const { candidateId, jobId } = req.params;

    // Get candidate
    const candidate = await User.findById(candidateId).select('-passwordHash');
    if (!candidate || candidate.role !== 'candidate') {
      return res.status(404).json({ success: false, message: 'Candidate not found' });
    }

    // Get job
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    // Calculate basic skill matching (for display purposes)
    const jobSkills = job.skillsRequired || [];
    const candidatePrimarySkills = candidate.primarySkills || [];
    const candidateSecondarySkills = candidate.secondarySkills || [];

    const matchedSkills = jobSkills.filter(skill =>
      candidatePrimarySkills.includes(skill) || candidateSecondarySkills.includes(skill)
    );

    const missingSkills = jobSkills.filter(skill =>
      !candidatePrimarySkills.includes(skill) && !candidateSecondarySkills.includes(skill)
    );

    const matchScore = jobSkills.length > 0
      ? Math.round((matchedSkills.length / jobSkills.length) * 100)
      : 0;

    // Check location match
    const locationMatch =
      job.location &&
      (candidate.preferredJobLocation?.toLowerCase().includes(job.location.toLowerCase()) ||
        candidate.preferredJobLocation?.toLowerCase() === 'remote' ||
        job.location.toLowerCase() === 'remote');

    // Check experience match
    const experienceMatch =
      candidate.experience >= (job.experience || 0);

    res.json({
      success: true,
      candidate: {
        ...candidate.toObject(),
      },
      job: {
        _id: job._id,
        title: job.title,
        location: job.location,
        skillsRequired: jobSkills,
        experience: job.experience,
      },
      matching: {
        basicMatchScore: matchScore,
        matchedSkills,
        missingSkills,
        locationMatch,
        experienceMatch,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET search candidates with dynamic filtering
router.get('/candidates/search', requireAuth, requireRole('recruiter'), async (req, res) => {
  try {
    const {
      candidateName,
      primarySkills,
      secondarySkills,
      candidateLocation,
      preferredJobLocation,
      experienceMin,
      experienceMax,
      coreExperience,
      expectation,
      limit = 50,
      skip = 0,
    } = req.query;

    // Build MongoDB query
    const query = { role: 'candidate' };

    // Text search on name (case-insensitive)
    if (candidateName && candidateName.trim()) {
      query.name = { $regex: candidateName.trim(), $options: 'i' };
    }

    // Primary skills filter (match any)
    if (primarySkills) {
      const skillsArray = Array.isArray(primarySkills)
        ? primarySkills
        : primarySkills.split(',').map(s => s.trim()).filter(s => s);
      if (skillsArray.length > 0) {
        query.primarySkills = { $in: skillsArray };
      }
    }

    // Secondary skills filter (match any)
    if (secondarySkills) {
      const skillsArray = Array.isArray(secondarySkills)
        ? secondarySkills
        : secondarySkills.split(',').map(s => s.trim()).filter(s => s);
      if (skillsArray.length > 0) {
        query.secondarySkills = { $in: skillsArray };
      }
    }

    // Location filters
    if (candidateLocation && candidateLocation.trim()) {
      query.candidateLocation = { $regex: candidateLocation.trim(), $options: 'i' };
    }

    if (preferredJobLocation && preferredJobLocation.trim()) {
      query.preferredJobLocation = { $regex: preferredJobLocation.trim(), $options: 'i' };
    }

    // Experience range filter
    if (experienceMin !== undefined || experienceMax !== undefined) {
      query.experience = {};
      if (experienceMin !== undefined && experienceMin !== '') {
        query.experience.$gte = parseInt(experienceMin, 10);
      }
      if (experienceMax !== undefined && experienceMax !== '') {
        query.experience.$lte = parseInt(experienceMax, 10);
      }
    }

    // Core experience text search
    if (coreExperience && coreExperience.trim()) {
      query.coreExperience = { $regex: coreExperience.trim(), $options: 'i' };
    }

    // Expectation text search
    if (expectation && expectation.trim()) {
      query.expectation = { $regex: expectation.trim(), $options: 'i' };
    }

    // Execute query with pagination
    const candidates = await User.find(query)
      .select('-passwordHash')
      .limit(parseInt(limit, 10))
      .skip(parseInt(skip, 10))
      .sort({ profileCompletedAt: -1, createdAt: -1 });

    // Get total count for pagination
    const total = await User.countDocuments(query);

    res.json({
      success: true,
      data: candidates,
      pagination: {
        total,
        limit: parseInt(limit, 10),
        skip: parseInt(skip, 10),
        pages: Math.ceil(total / parseInt(limit, 10)),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET candidate with job match score
router.get('/candidates/:candidateId/match/:jobId', requireAuth, requireRole('recruiter'), async (req, res) => {
  try {
    const { candidateId, jobId } = req.params;

    // Get candidate
    const candidate = await User.findById(candidateId).select('-passwordHash');
    if (!candidate || candidate.role !== 'candidate') {
      return res.status(404).json({ success: false, message: 'Candidate not found' });
    }

    // Get job
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    // Check for existing application
    const application = await Application.findOne({ candidateId, jobId });

    // Calculate skill matching
    const jobSkills = job.skillsRequired || [];
    const candidatePrimarySkills = candidate.primarySkills || [];
    const candidateSecondarySkills = candidate.secondarySkills || [];

    const matchedSkills = jobSkills.filter(skill =>
      candidatePrimarySkills.includes(skill) || candidateSecondarySkills.includes(skill)
    );

    const missingSkills = jobSkills.filter(skill =>
      !candidatePrimarySkills.includes(skill) && !candidateSecondarySkills.includes(skill)
    );

    const skillMatchScore = jobSkills.length > 0
      ? Math.round((matchedSkills.length / jobSkills.length) * 100)
      : 0;

    // Check location match
    const locationMatch =
      job.location &&
      (candidate.preferredJobLocation?.toLowerCase().includes(job.location.toLowerCase()) ||
        candidate.preferredJobLocation?.toLowerCase() === 'remote' ||
        job.location.toLowerCase() === 'remote');

    // Check experience match
    const experienceMatch = candidate.experience >= (job.experienceRequired || 0);

    // Overall basic match score (before AI)
    let basicMatchScore = skillMatchScore;
    if (locationMatch) basicMatchScore = Math.min(100, basicMatchScore + 10);
    if (experienceMatch) basicMatchScore = Math.min(100, basicMatchScore + 10);

    res.json({
      success: true,
      candidate: candidate.toObject(),
      job: {
        _id: job._id,
        title: job.title,
        location: job.location,
        skillsRequired: jobSkills,
        experienceRequired: job.experienceRequired,
      },
      matching: {
        basicMatchScore,
        skillMatchScore,
        matchedSkills,
        missingSkills,
        locationMatch,
        experienceMatch,
        hasApplied: !!application,
        aiScore: application?.matchScore || null,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;


