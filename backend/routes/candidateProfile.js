const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET candidate's own profile
router.get('/profile', requireAuth, requireRole('candidate'), async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-passwordHash');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    res.json({
      success: true,
      profile: user,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST create candidate profile
router.post('/profile', requireAuth, requireRole('candidate'), async (req, res) => {
  try {
    const {
      candidatePhone,
      primarySkills,
      secondarySkills,
      candidateLocation,
      preferredJobLocation,
      secondaryPreferredJobLocation,
      experience,
      coreExperience,
      expectation,
    } = req.body;

    // Validate phone
    if (candidatePhone && !/^[\d\s+\-()]+$/.test(candidatePhone)) {
      return res.status(400).json({ success: false, message: 'Invalid phone format' });
    }

    // Validate experience
    if (experience !== undefined && (experience < 0 || experience > 100)) {
      return res.status(400).json({ success: false, message: 'Experience must be 0-100' });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        candidatePhone: candidatePhone || '',
        primarySkills: Array.isArray(primarySkills) ? primarySkills : [],
        secondarySkills: Array.isArray(secondarySkills) ? secondarySkills : [],
        candidateLocation: candidateLocation || '',
        preferredJobLocation: preferredJobLocation || '',
        secondaryPreferredJobLocation: secondaryPreferredJobLocation || '',
        experience: experience || 0,
        coreExperience: coreExperience || '',
        expectation: expectation || '',
        profileCompletedAt: new Date(),
      },
      { new: true, runValidators: true }
    ).select('-passwordHash');

    res.status(201).json({
      success: true,
      profile: user,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// PUT update candidate profile
router.put('/profile', requireAuth, requireRole('candidate'), async (req, res) => {
  try {
    const {
      candidatePhone,
      primarySkills,
      secondarySkills,
      candidateLocation,
      preferredJobLocation,
      secondaryPreferredJobLocation,
      experience,
      coreExperience,
      expectation,
    } = req.body;

    // Validate phone
    if (candidatePhone && !/^[\d\s+\-()]+$/.test(candidatePhone)) {
      return res.status(400).json({ success: false, message: 'Invalid phone format' });
    }

    // Validate experience
    if (experience !== undefined && (experience < 0 || experience > 100)) {
      return res.status(400).json({ success: false, message: 'Experience must be 0-100' });
    }

    const updateData = {};
    if (candidatePhone !== undefined) updateData.candidatePhone = candidatePhone;
    if (Array.isArray(primarySkills)) updateData.primarySkills = primarySkills;
    if (Array.isArray(secondarySkills)) updateData.secondarySkills = secondarySkills;
    if (candidateLocation !== undefined) updateData.candidateLocation = candidateLocation;
    if (preferredJobLocation !== undefined) updateData.preferredJobLocation = preferredJobLocation;
    if (secondaryPreferredJobLocation !== undefined) updateData.secondaryPreferredJobLocation = secondaryPreferredJobLocation;
    if (experience !== undefined) updateData.experience = experience;
    if (coreExperience !== undefined) updateData.coreExperience = coreExperience;
    if (expectation !== undefined) updateData.expectation = expectation;

    updateData.profileCompletedAt = new Date();

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updateData,
      { new: true, runValidators: true }
    ).select('-passwordHash');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({
      success: true,
      profile: user,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// GET candidate profile by ID (for recruiters)
// router.get('/profile/:candidateId', requireAuth, async (req, res) => {
//   try {
//     const user = await User.findById(req.params.candidateId).select(
//       'name email candidatePhone primarySkills secondarySkills candidateLocation preferredJobLocation secondaryPreferredJobLocation experience coreExperience expectation'
//     );

//     if (!user || user.role !== 'candidate') {
//       return res.status(404).json({ success: false, message: 'Candidate not found' });
//     }

//     res.json({
//       success: true,
//       profile: user,
//     });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// });

// New: GET /api/candidate/:candidateId
// Purpose: return candidate profile by MongoDB _id (defensive, minimal, non-breaking)
router.get('/:candidateId', requireAuth, async (req, res) => {
  try {
    const { candidateId } = req.params;
    console.log('[candidateProfile] GET /:candidateId called with:', candidateId);

    if (!candidateId) {
      console.warn('[candidateProfile] Missing candidateId in params');
      return res.status(400).json({ success: false, message: 'candidateId parameter is required' });
    }

    if (!mongoose.Types.ObjectId.isValid(candidateId)) {
      console.warn('[candidateProfile] Invalid ObjectId format:', candidateId);
      return res.status(400).json({ success: false, message: 'Invalid candidateId format' });
    }

    const user = await User.findById(candidateId).select('-passwordHash');
    console.log('[candidateProfile] DB lookup result for', candidateId, '=>', !!user);

    if (!user || user.role !== 'candidate') {
      return res.status(404).json({ success: false, message: 'Candidate not found' });
    }

    return res.json({ success: true, profile: user });
  } catch (error) {
    console.error('[candidateProfile] Error in GET /:candidateId', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});
router.get('/profile/:candidateId', requireAuth, async (req, res) => {
  try {
    const { candidateId } = req.params;
    const requester = req.user; // set by requireAuth middleware
    console.log('[candidate.route] GET /profile/:candidateId called by', requester?.id, requester?.role, 'param:', candidateId);

    // If requester is recruiter -> allow lookup by candidateId param
    let user;
    if (requester && requester.role === 'recruiter') {
      if (!candidateId || !mongoose.Types.ObjectId.isValid(candidateId)) {
        return res.status(400).json({ success: false, message: 'Invalid candidateId' });
      }
      user = await User.findById(candidateId).select('-passwordHash');
    } else {
      // For candidate (or other roles) only allow fetching own profile
      user = await User.findById(requester.id).select('-passwordHash');
    }

    if (!user || user.role !== 'candidate') {
      return res.status(404).json({ success: false, message: 'Candidate not found' });
    }

    return res.json({ success: true, profile: user });
  } catch (error) {
    console.error('[candidate.route] Error fetching profile:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
