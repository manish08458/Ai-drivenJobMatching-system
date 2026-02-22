const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');

// ...existing code and routes...

// Replace or add this handler for GET /api/candidate/profile/:candidateId
// router.get('/profile/:candidateId', requireAuth, async (req, res) => {
//   try {
//     const { candidateId } = req.params;
//     const requester = req.user; // set by requireAuth middleware
//     console.log('[candidate.route] GET /profile/:candidateId called by', requester?.id, requester?.role, 'param:', candidateId);

//     // If requester is recruiter -> allow lookup by candidateId param
//     let user;
//     if (requester && requester.role === 'recruiter') {
//       if (!candidateId || !mongoose.Types.ObjectId.isValid(candidateId)) {
//         return res.status(400).json({ success: false, message: 'Invalid candidateId' });
//       }
//       user = await User.findById(candidateId).select('-passwordHash');
//     } else {
//       // For candidate (or other roles) only allow fetching own profile
//       user = await User.findById(requester.id).select('-passwordHash');
//     }

//     if (!user || user.role !== 'candidate') {
//       return res.status(404).json({ success: false, message: 'Candidate not found' });
//     }

//     return res.json({ success: true, profile: user });
//   } catch (error) {
//     console.error('[candidate.route] Error fetching profile:', error);
//     return res.status(500).json({ success: false, message: 'Server error' });
//   }
// });

module.exports = router;
