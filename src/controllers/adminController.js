const UserModel = require('../models/User');
const logger = require('../utils/logger');

exports.getAllUsers = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const users = await UserModel.findAll({ skip, limit });
    const total = await UserModel.count();

    res.json({
      users: users.map(u => ({ id: u.id, email: u.email, role: u.role, createdAt: u.createdAt })),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getUserById = async (req, res, next) => {
  try {
    const user = await UserModel.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ 
      user: { id: user.id, email: user.email, role: user.role, createdAt: user.createdAt } 
    });
  } catch (error) {
    next(error);
  }
};

exports.updateUser = async (req, res, next) => {
  try {
    const { role } = req.body;
    const userId = req.params.id;

    // Prevent admin from demoting themselves
    if (req.user.id === userId && role !== req.user.role) {
      return res.status(400).json({ error: 'Cannot change your own role' });
    }

    const user = await UserModel.updateRole(userId, role);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    logger.info(`Admin updated user ${userId} role to ${role}`);
    res.json({ 
      message: 'User updated successfully',
      user: { id: user.id, email: user.email, role: user.role }
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteUser = async (req, res, next) => {
  try {
    const userId = req.params.id;

    // Prevent admin from deleting themselves
    if (req.user.id === userId) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    const deleted = await UserModel.delete(userId);
    
    if (!deleted) {
      return res.status(404).json({ error: 'User not found' });
    }

    logger.info(`Admin deleted user ${userId}`);
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    next(error);
  }
};