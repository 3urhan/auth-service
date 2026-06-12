const config = require('../config/config');

// MongoDB Token Schema
const mongoose = require('mongoose');
const mongooseTokenSchema = new mongoose.Schema({
  token: {
    type: String,
    required: true,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: ['access', 'refresh'],
    required: true
  },
  expiresAt: {
    type: Date,
    required: true
  }
}, { timestamps: true });

mongooseTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const TokenModel = {
  async create({ token, userId, type, expiresAt }) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().token.create({
        data: { token, userId, type, expiresAt }
      });
    } else {
      const { mongoose } = require('../config/db');
      const Token = mongoose.get().model('Token', mongooseTokenSchema);
      return new Token({ token, userId, type, expiresAt }).save();
    }
  },

  async findByToken(token) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().token.findUnique({ where: { token } });
    } else {
      const { mongoose } = require('../config/db');
      const Token = mongoose.get().model('Token', mongooseTokenSchema);
      return Token.findOne({ token });
    }
  },

  async deleteByToken(token) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().token.delete({ where: { token } });
    } else {
      const { mongoose } = require('../config/db');
      const Token = mongoose.get().model('Token', mongooseTokenSchema);
      return Token.deleteOne({ token });
    }
  },

  async deleteExpiredTokens() {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().token.deleteMany({
        where: { expiresAt: { lt: new Date() } }
      });
    } else {
      const { mongoose } = require('../config/db');
      const Token = mongoose.get().model('Token', mongooseTokenSchema);
      return Token.deleteMany({ expiresAt: { $lt: new Date() } });
    }
  },

  async deleteUserTokens(userId) {
    if (config.dbProvider === 'mysql') {
      const { prisma } = require('../config/db');
      return prisma.get().token.deleteMany({
        where: { userId }
      });
    } else {
      const { mongoose } = require('../config/db');
      const Token = mongoose.get().model('Token', mongooseTokenSchema);
      return Token.deleteMany({ userId });
    }
  }
};

module.exports = TokenModel;