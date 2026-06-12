const bcrypt = require('bcryptjs');
const config = require('../config/config');

// Lockout configuration
const LOCKOUT_CONFIG = {
  maxAttempts: 5,
  lockoutDurationMs: 15 * 60 * 1000, // 15 minutes
};

// MongoDB Schema (for Mongoose)
const mongooseSchema = new (require('mongoose').Schema)({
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
    select: false
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  failedLoginAttempts: {
    type: Number,
    default: 0
  },
  lockoutUntil: {
    type: Date,
    default: null
  }
}, { timestamps: true });

// Password Reset Schema
const passwordResetSchema = new (require('mongoose').Schema)({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  token: {
    type: String,
    required: true,
    unique: true
  },
  expiresAt: {
    type: Date,
    required: true
  }
}, { timestamps: true });

passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const UserModel = {
  async create({ email, password, role = 'user' }) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      const hashedPassword = await bcrypt.hash(password, config.saltRounds);
      return prisma.get().user.create({
        data: { email, password: hashedPassword, role }
      });
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      const hashedPassword = await bcrypt.hash(password, config.saltRounds);
      return new User({ email, password: hashedPassword, role }).save();
    }
  },

  async findByEmail(email) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().user.findUnique({ where: { email } });
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      return User.findOne({ email }).select('+password');
    }
  },

  async findById(id) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().user.findUnique({ where: { id: parseInt(id) } });
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      return User.findById(id);
    }
  },

  async updatePassword(id, newPassword) {
    const hashedPassword = await bcrypt.hash(newPassword, config.saltRounds);
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().user.update({
        where: { id: parseInt(id) },
        data: { password: hashedPassword }
      });
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      return User.findByIdAndUpdate(id, { password: hashedPassword });
    }
  },

  async verifyPassword(plainPassword, hashedPassword) {
    return bcrypt.compare(plainPassword, hashedPassword);
  },

  // Account Lockout Methods
  async checkLockout(email) {
    if (config.dbProvider === 'mysql') {
      // For MySQL, we'll implement lockout in a separate table
      return { locked: false, remainingMs: 0, lockedUntil: null };
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      const user = await User.findOne({ email });

      if (!user) return { locked: false, remainingMs: 0, lockedUntil: null };

      if (user.lockoutUntil && user.lockoutUntil > new Date()) {
        return {
          locked: true,
          remainingMs: user.lockoutUntil - new Date(),
          lockedUntil: user.lockoutUntil
        };
      }
      return { locked: false, remainingMs: 0, lockedUntil: null };
    }
  },

  async recordFailedLogin(email) {
    if (config.dbProvider === 'mysql') {
      // For MySQL, implement with separate lockout tracking
      return;
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      const user = await User.findOne({ email });

      if (!user) return;

      const attempts = (user.failedLoginAttempts || 0) + 1;
      const updates = { failedLoginAttempts: attempts };

      if (attempts >= LOCKOUT_CONFIG.maxAttempts) {
        updates.lockoutUntil = new Date(Date.now() + LOCKOUT_CONFIG.lockoutDurationMs);
      }

      await User.updateOne({ email }, { $set: updates });
    }
  },

  async clearFailedAttempts(email) {
    if (config.dbProvider === 'mysql') {
      return;
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      await User.updateOne(
        { email },
        { $set: { failedLoginAttempts: 0, lockoutUntil: null } }
      );
    }
  },

  // Password Reset Methods
  async createPasswordReset({ email, token, expiresAt }) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().passwordReset.create({
        data: { email, token, expiresAt }
      });
    } else {
      const { mongoose } = require('../config/db');
      const PasswordReset = mongoose.get().model('PasswordReset', passwordResetSchema);
      
      // Delete any existing reset tokens for this email
      await PasswordReset.deleteMany({ email });
      
      return new PasswordReset({ email, token, expiresAt }).save();
    }
  },

  async findPasswordReset(token) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().passwordReset.findUnique({ where: { token } });
    } else {
      const { mongoose } = require('../config/db');
      const PasswordReset = mongoose.get().model('PasswordReset', passwordResetSchema);
      return PasswordReset.findOne({ token });
    }
  },

  async deletePasswordReset(token) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().passwordReset.delete({ where: { token } });
    } else {
      const { mongoose } = require('../config/db');
      const PasswordReset = mongoose.get().model('PasswordReset', passwordResetSchema);
      return PasswordReset.deleteOne({ token });
    }
  },

  async updatePasswordByEmail(email, newPassword) {
    const hashedPassword = await bcrypt.hash(newPassword, config.saltRounds);
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().user.update({
        where: { email },
        data: { password: hashedPassword }
      });
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      return User.updateOne({ email }, { password: hashedPassword });
    }
  },

  // Admin Methods
  async findAll({ skip = 0, limit = 10 }) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().user.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' }
      });
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      return User.find().skip(skip).limit(limit).sort({ createdAt: -1 });
    }
  },

  async count() {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().user.count();
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      return User.countDocuments();
    }
  },

  async updateRole(id, role) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().user.update({
        where: { id: parseInt(id) },
        data: { role }
      });
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      return User.findByIdAndUpdate(id, { role }, { new: true });
    }
  },

  async delete(id) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      try {
        await prisma.get().user.delete({ where: { id: parseInt(id) } });
        return true;
      } catch {
        return false;
      }
    } else {
      const { mongoose } = require('../config/db');
      const User = mongoose.get().model('User', mongooseSchema);
      const result = await User.findByIdAndDelete(id);
      return !!result;
    }
  }
};

module.exports = UserModel;