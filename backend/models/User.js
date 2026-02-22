const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
  },
  role: {
    type: String,
    enum: ['recruiter', 'candidate'],
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },

  // New candidate profile fields (optional, backward compatible)
  candidatePhone: {
    type: String,
    default: '',
  },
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
  secondaryPreferredJobLocation: {
    type: String,
    default: '',
  },
  experience: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
  },
  coreExperience: {
    type: String,
    default: '',
  },
  expectation: {
    type: String,
    default: '',
  },
  profileCompletedAt: {
    type: Date,
    default: null,
  },
});

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('passwordHash')) {
    return next();
  }
  try {
    const salt = await bcrypt.genSalt(10);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

module.exports = mongoose.model('User', userSchema);

