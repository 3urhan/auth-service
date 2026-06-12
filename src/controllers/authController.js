const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const UserModel = require('../models/User');
const TokenModel = require('../models/Token');
const config = require('../config/config');
const logger = require('../utils/logger');

const getUserId = (user) => {
  return config.dbProvider === 'mysql' ? user.id : user._id.toString();
};

const generateTokens = (user) => {
  const userId = getUserId(user);
  const accessToken = jwt.sign(
    { id: userId, email: user.email, role: user.role },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
  
  const refreshToken = jwt.sign(
    { id: userId, type: 'refresh' },
    config.jwt.secret,
    { expiresIn: config.jwt.refreshExpiresIn }
  );

  return { accessToken, refreshToken };
};

exports.register = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const existingUser = await UserModel.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const user = await UserModel.create({ email, password });
    const { accessToken, refreshToken } = generateTokens(user);
    const userId = getUserId(user);

    await TokenModel.create({
      token: refreshToken,
      userId: userId,
      type: 'refresh',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    logger.info(`User registered: ${email}`);
    res.status(201).json({
      message: 'Registration successful',
      user: { id: userId, email: user.email, role: user.role },
      accessToken,
      refreshToken
    });
  } catch (error) {
    next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Check for account lockout
    const lockStatus = await UserModel.checkLockout(email);
    if (lockStatus.locked) {
      const remainingMinutes = Math.ceil(lockStatus.remainingMs / 60000);
      return res.status(423).json({ 
        error: `Account locked. Try again in ${remainingMinutes} minute(s).`,
        lockedUntil: lockStatus.lockedUntil
      });
    }

    const user = await UserModel.findByEmail(email);
    if (!user) {
      await UserModel.recordFailedLogin(email);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isValidPassword = await UserModel.verifyPassword(password, user.password);
    if (!isValidPassword) {
      await UserModel.recordFailedLogin(email);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Clear failed attempts on successful login
    await UserModel.clearFailedAttempts(email);

    const { accessToken, refreshToken } = generateTokens(user);
    const userId = getUserId(user);

    await TokenModel.create({
      token: refreshToken,
      userId: userId,
      type: 'refresh',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    logger.info(`User logged in: ${email}`);
    res.json({
      message: 'Login successful',
      user: { id: userId, email: user.email, role: user.role },
      accessToken,
      refreshToken
    });
  } catch (error) {
    next(error);
  }
};

exports.logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    
    if (refreshToken) {
      await TokenModel.deleteByToken(refreshToken);
    }

    logger.info(`User logged out`);
    res.json({ message: 'Logout successful' });
  } catch (error) {
    next(error);
  }
};

exports.refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token required' });
    }

    const tokenDoc = await TokenModel.findByToken(refreshToken);
    if (!tokenDoc || new Date(tokenDoc.expiresAt) < new Date()) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const decoded = jwt.verify(refreshToken, config.jwt.secret);
    const user = await UserModel.findById(decoded.id);

    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    await TokenModel.deleteByToken(refreshToken);
    const tokens = generateTokens(user);
    const userId = getUserId(user);

    await TokenModel.create({
      token: tokens.refreshToken,
      userId: userId,
      type: 'refresh',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    res.json(tokens);
  } catch (error) {
    next(error);
  }
};

// Password Reset - Forgot Password
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await UserModel.findByEmail(email);
    if (!user) {
      // Don't reveal if user exists for security
      return res.json({ message: 'If email exists, reset instructions will be sent' });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await UserModel.createPasswordReset({ email, token: hashedToken, expiresAt });

    // TODO: Send email with reset token (integrate with email service)
    // For now, return the token in response (remove in production)
    logger.info(`Password reset requested for: ${email}`);
    
    res.json({ 
      message: 'If email exists, reset instructions will be sent',
      // Remove this in production - just for testing
      resetToken: resetToken 
    });
  } catch (error) {
    next(error);
  }
};

// Password Reset - Reset Password
exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({ error: 'Token and new password are required' });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const resetData = await UserModel.findPasswordReset(hashedToken);

    if (!resetData || new Date(resetData.expiresAt) < new Date()) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    // Update user password
    await UserModel.updatePasswordByEmail(resetData.email, password);
    
    // Delete used reset token
    await UserModel.deletePasswordReset(hashedToken);

    logger.info(`Password reset completed for: ${resetData.email}`);
    res.json({ message: 'Password reset successful. Please login with your new password.' });
  } catch (error) {
    next(error);
  }
};