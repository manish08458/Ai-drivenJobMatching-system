const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
  },
  company: {
    type: String,
    required: true,
  },
  location: {
    type: String,
    default: '',
  },
  description: {
    type: String,
    required: true,
  },
  requirements: {
    type: String,
    default: '',
  },
  skillsRequired: {
    type: [String],
    default: [],
  },
  recruiterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  // New fields for candidate matching
  primarySkills: {
    type: [String],
    default: [],
  },
  secondarySkills: {
    type: [String],
    default: [],
  },
  candidateLocation: {
    type: String,
    default: '',
  },
  preferredJobLocation: {
    type: String,
    default: '',
  },
  experienceRequired: {
    type: Number,
    default: 0,
    min: 0,
  },
  coreExperience: {
    type: String,
    default: '',
  },
  expectation: {
    type: String,
    default: '',
  },
});

module.exports = mongoose.model('Job', jobSchema);

