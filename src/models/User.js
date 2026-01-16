const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: [true, 'Please provide an email'],
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: [true, 'Please provide a password'],
    minlength: 8,
    select: false // SECURITY: Never return password by default
  },
  role: {
    type: String,
    enum: ['user', 'admin'], // RESTRICTION: Only these values allowed
    default: 'user'
  }
});

// This makes MongoDB behave strictly!
module.exports = mongoose.model('User', userSchema);