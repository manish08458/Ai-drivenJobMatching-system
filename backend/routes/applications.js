const express = require('express');
const router = express.Router();
const Application = require('../models/Application');
const Job = require('../models/Job');
const Resume = require('../models/Resume');
const Match = require('../models/Match');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const { matchCandidateToJob } = require('../services/claudeService');

// In-memory map to dedupe concurrent match computations per job-resume pair
const pendingMatches = new Map();

// Get candidate's own applications
router.get('/me', requireAuth, requireRole('candidate'), async (req, res) => {
  try {
    // load candidate applications with job+resume populated
    const applications = await Application.find({ candidateId: req.user._id })
      .populate('jobId', 'title company location')
      .populate('resumeId', 'fileName')
      .sort({ createdAt: -1 });

    // Identify orphaned applications (job missing) and keep valid ones
    const orphanIds = [];
    const validApplications = [];

    applications.forEach(app => {
      if (!app.jobId || !app.jobId._id) {
        orphanIds.push(app._id);
      } else {
        validApplications.push(app);
      }
    });

    // Remove orphaned applications from DB to prevent stale UI entries
    if (orphanIds.length > 0) {
      await Application.deleteMany({ _id: { $in: orphanIds } });
    }

    res.json(validApplications);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get match score for a job (candidate only)
router.post('/match/score', requireAuth, requireRole('candidate'), async (req, res) => {
  try {
    const { jobId, resumeId } = req.body;

    if (!jobId || !resumeId) {
      return res.status(400).json({ error: 'jobId and resumeId are required' });
    }

    const job = await Job.findById(jobId);
    const resume = await Resume.findById(resumeId);

    if (!job || !resume) {
      return res.status(404).json({ error: 'Job or Resume not found' });
    }

    // Check if resume belongs to candidate
    if (resume.candidateId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You can only use your own resumes' });
    }

    // If the candidate already applied, return cached application (existing behavior)
    const existingApp = await Application.findOne({ jobId, candidateId: req.user._id });
    if (existingApp && !req.body.force) {
      return res.json({
        score: existingApp.matchScore,
        matchedSkills: existingApp.matchedSkills,
        missingSkills: existingApp.missingSkills,
        highlights: existingApp.highlights,
        reasoningSummary: existingApp.highlights.join(' '),
      });
    }

    // Check Match collection for an existing match (cache)
    const existingMatch = await Match.findOne({ jobId, resumeId });
    if (existingMatch && !req.body.force) {
      return res.json({
        score: existingMatch.matchScore,
        matchedSkills: existingMatch.matchingSkills || [],
        missingSkills: existingMatch.missingSkills || [],
        highlights: (Array.isArray(existingMatch.highlights) ? existingMatch.highlights : (existingMatch.highlights ? [existingMatch.highlights] : [])),
        reasoningSummary: existingMatch.aiAnalysis || '',
      });
    }
    
    // Dedupe concurrent computations for same job-resume
    const key = `${jobId}_${resumeId}`;
    if (pendingMatches.has(key)) {
      // Await the in-flight computation and return its result when done
      const result = await pendingMatches.get(key);
      return res.json({
        score: result.score,
        matchedSkills: result.matchedSkills || [],
        missingSkills: result.missingSkills || [],
        highlights: result.highlights || [],
        reasoningSummary: result.reasoningSummary || '',
      });
    }

    // Start computation and store promise in pending map
    const computationPromise = (async () => {
      try {
        // Get feedback summary for this job (if any) — existing behavior
        const Feedback = require('../models/Feedback');
        const feedbacks = await Feedback.find({ jobId })
          .sort({ createdAt: -1 })
          .limit(10)
          .populate('candidateId', 'name');
        
        let feedbackSummary = '';
        if (feedbacks.length > 0) {
          const feedbackTexts = feedbacks.map(f => 
            `Recruiter ${f.verdict === 'good' ? 'accepted' : 'rejected'} candidate: ${f.notes || 'No notes'}`
          );
          feedbackSummary = feedbackTexts.join('\n');
        }

        // Fetch candidate user profile
        const candidateUser = await User.findById(req.user._id);

        // Build enhanced input by appending profile data to resumeText
        let enhancedResumeText = resume.resumeText || '';

        if (candidateUser) {
          const profileSummary = [];
          if (candidateUser.primarySkills?.length) {
            profileSummary.push(`Primary Skills: ${candidateUser.primarySkills.join(', ')}`);
          }
          if (candidateUser.secondarySkills?.length) {
            profileSummary.push(`Secondary Skills: ${candidateUser.secondarySkills.join(', ')}`);
          }
          if (candidateUser.experience > 0) {
            profileSummary.push(`Experience: ${candidateUser.experience} years`);
          }
          if (candidateUser.coreExperience) {
            profileSummary.push(`Core Experience: ${candidateUser.coreExperience}`);
          }
          if (candidateUser.preferredJobLocation) {
            profileSummary.push(`Preferred Location: ${candidateUser.preferredJobLocation}`);
          }
          if (candidateUser.expectation) {
            profileSummary.push(`Expectation: ${candidateUser.expectation}`);
          }

          if (profileSummary.length > 0) {
            enhancedResumeText = enhancedResumeText + '\n\n' + profileSummary.join('\n');
          }
        }

        // Normalize job data to ensure arrays
        const normalizedJob = {
          ...job.toObject(),
          skillsRequired: Array.isArray(job.skillsRequired) 
            ? job.skillsRequired 
            : (job.skillsRequired ? job.skillsRequired.split(',').map(s => s.trim()).filter(s => s) : []),
          primarySkills: Array.isArray(job.primarySkills)
            ? job.primarySkills
            : (job.primarySkills ? job.primarySkills.split(',').map(s => s.trim()).filter(s => s) : []),
          secondarySkills: Array.isArray(job.secondarySkills)
            ? job.secondarySkills
            : (job.secondarySkills ? job.secondarySkills.split(',').map(s => s.trim()).filter(s => s) : []),
        };

        // Call matching service (AI)
        const matchResult = await matchCandidateToJob({
          job: normalizedJob,
          resumeText: enhancedResumeText,
          feedbackSummary,
        });

        // Persist to Match collection for future reuse (non-destructive)
        const newMatch = new Match({
          jobId,
          resumeId,
          matchScore: matchResult.score || 0,
          matchingSkills: matchResult.matchedSkills || [],
          missingSkills: matchResult.missingSkills || [],
          aiAnalysis: matchResult.reasoningSummary || '',
          highlightedText: Array.isArray(matchResult.highlights) ? matchResult.highlights.join('\n\n') : (matchResult.highlights || ''),
        });
        await newMatch.save();

        return matchResult;
      } finally {
        // cleanup is handled by outer finally when promise resolves/rejects
      }
    })();

    pendingMatches.set(key, computationPromise);

    try {
      const matchResult = await computationPromise;
      return res.json(matchResult);
    } finally {
      pendingMatches.delete(key);
    }
  } catch (error) {
    console.error('Match score error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Apply to a job (candidate only)
router.post('/apply', requireAuth, requireRole('candidate'), async (req, res) => {
  try {
    const { jobId, resumeId } = req.body;

    if (!jobId || !resumeId) {
      return res.status(400).json({ error: 'jobId and resumeId are required' });
    }

    // Check if already applied
    const existingApp = await Application.findOne({ jobId, candidateId: req.user._id });
    if (existingApp) {
      return res.status(400).json({ error: 'You have already applied to this job' });
    }

    const job = await Job.findById(jobId);
    const resume = await Resume.findById(resumeId);

    if (!job || !resume) {
      return res.status(404).json({ error: 'Job or Resume not found' });
    }

    // Check if resume belongs to candidate
    if (resume.candidateId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You can only use your own resumes' });
    }

    // Get feedback summary for this job (if any)
    const Feedback = require('../models/Feedback');
    const feedbacks = await Feedback.find({ jobId })
      .sort({ createdAt: -1 })
      .limit(10);
    
    let feedbackSummary = '';
    if (feedbacks.length > 0) {
      const feedbackTexts = feedbacks.map(f => 
        `Recruiter ${f.verdict === 'good' ? 'accepted' : 'rejected'} candidate: ${f.notes || 'No notes'}`
      );
      feedbackSummary = feedbackTexts.join('\n');
    }

    // Fetch candidate user profile
    const candidateUser = await User.findById(req.user._id);

    // Build enhanced input by appending profile data to resumeText
    let enhancedResumeText = resume.resumeText || '';

    if (candidateUser) {
      const profileSummary = [];
      if (candidateUser.primarySkills?.length) {
        profileSummary.push(`Primary Skills: ${candidateUser.primarySkills.join(', ')}`);
      }
      if (candidateUser.secondarySkills?.length) {
        profileSummary.push(`Secondary Skills: ${candidateUser.secondarySkills.join(', ')}`);
      }
      if (candidateUser.experience > 0) {
        profileSummary.push(`Experience: ${candidateUser.experience} years`);
      }
      if (candidateUser.coreExperience) {
        profileSummary.push(`Core Experience: ${candidateUser.coreExperience}`);
      }
      if (candidateUser.preferredJobLocation) {
        profileSummary.push(`Preferred Location: ${candidateUser.preferredJobLocation}`);
      }
      if (candidateUser.expectation) {
        profileSummary.push(`Expectation: ${candidateUser.expectation}`);
      }

      if (profileSummary.length > 0) {
        enhancedResumeText = enhancedResumeText + '\n\n' + profileSummary.join('\n');
      }
    }

    // Normalize job data to ensure arrays
    const normalizedJob = {
      ...job.toObject(),
      skillsRequired: Array.isArray(job.skillsRequired) 
        ? job.skillsRequired 
        : (job.skillsRequired ? job.skillsRequired.split(',').map(s => s.trim()).filter(s => s) : []),
      primarySkills: Array.isArray(job.primarySkills)
        ? job.primarySkills
        : (job.primarySkills ? job.primarySkills.split(',').map(s => s.trim()).filter(s => s) : []),
      secondarySkills: Array.isArray(job.secondarySkills)
        ? job.secondarySkills
        : (job.secondarySkills ? job.secondarySkills.split(',').map(s => s.trim()).filter(s => s) : []),
    };

    // Calculate match score
    const matchResult = await matchCandidateToJob({
      job: normalizedJob,
      resumeText: enhancedResumeText,
      feedbackSummary,
    });

    // Create application
    const application = new Application({
      jobId,
      candidateId: req.user._id,
      resumeId,
      matchScore: matchResult.score,
      matchedSkills: matchResult.matchedSkills,
      missingSkills: matchResult.missingSkills,
      highlights: matchResult.highlights,
      status: 'applied',
    });

    await application.save();
    
    // Populate before sending
    await application.populate('jobId', 'title company location');
    await application.populate('resumeId', 'fileName');
    
    res.status(201).json(application);
  } catch (error) {
    console.error('Apply error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ error: 'You have already applied to this job' });
    }
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

