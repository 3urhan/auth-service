const jwt = require('jsonwebtoken');

// Mock the models
jest.mock('../../../src/models/User', () => ({
  findById: jest.fn(),
}));

// Mock config
jest.mock('../../../src/config/config', () => ({
  dbProvider: 'mongodb',
  jwt: {
    secret: 'test-secret-key-for-testing',
    expiresIn: '1h',
    refreshExpiresIn: '24h',
  },
}));

const UserModel = require('../../../src/models/User');
const authMiddleware = require('../../../src/middlewares/authMiddleware');
const config = require('../../../src/config/config');

describe('Auth Middleware', () => {
  let mockReq;
  let mockRes;
  let mockNext;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockReq = {
      headers: {},
    };
    
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    
    mockNext = jest.fn();
  });

  describe('Authentication', () => {
    it('should call next() and set req.user for valid token (MongoDB)', async () => {
      const mockUser = {
        id: '507f1f77bcf86cd799439011',
        _id: { toString: () => '507f1f77bcf86cd799439011' },
        email: 'test@example.com',
        role: 'user',
      };

      const token = jwt.sign(
        { id: '507f1f77bcf86cd799439011', email: 'test@example.com', role: 'user' },
        config.jwt.secret
      );

      mockReq.headers.authorization = `Bearer ${token}`;
      UserModel.findById.mockResolvedValue(mockUser);

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(UserModel.findById).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
      expect(mockReq.user).toEqual({
        id: '507f1f77bcf86cd799439011',
        email: 'test@example.com',
        role: 'user',
      });
      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should return 401 when no authorization header', async () => {
      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'No token provided' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 when authorization header does not start with Bearer', async () => {
      mockReq.headers.authorization = 'Basic sometoken';

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'No token provided' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 for invalid token', async () => {
      mockReq.headers.authorization = 'Bearer invalid-token';

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid token' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 when user not found', async () => {
      const token = jwt.sign(
        { id: 'nonexistent-id', email: 'test@example.com', role: 'user' },
        config.jwt.secret
      );

      mockReq.headers.authorization = `Bearer ${token}`;
      UserModel.findById.mockResolvedValue(null);

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'User not found' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle empty bearer token', async () => {
      mockReq.headers.authorization = 'Bearer ';

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid token' });
    });

    it('should handle malformed authorization header', async () => {
      mockReq.headers.authorization = 'Bearer';

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      // Either 'No token provided' or 'Invalid token' is acceptable for malformed header
      expect(['No token provided', 'Invalid token']).toContain(mockRes.json.mock.calls[0][0].error);
    });
  });

  describe('Token Verification', () => {
    it('should accept valid JWT token', async () => {
      const mockUser = {
        id: 1,
        email: 'admin@example.com',
        role: 'admin',
      };

      const token = jwt.sign(
        { id: 1, email: 'admin@example.com', role: 'admin' },
        config.jwt.secret
      );

      mockReq.headers.authorization = `Bearer ${token}`;
      UserModel.findById.mockResolvedValue(mockUser);

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.user).toEqual({
        id: 1,
        email: 'admin@example.com',
        role: 'admin',
      });
      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject expired token', async () => {
      const token = jwt.sign(
        { id: '123', email: 'test@example.com', role: 'user' },
        config.jwt.secret,
        { expiresIn: '-1s' }
      );

      mockReq.headers.authorization = `Bearer ${token}`;

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid token' });
    });

    it('should reject token signed with different secret', async () => {
      const token = jwt.sign(
        { id: '123', email: 'test@example.com', role: 'user' },
        'different-secret'
      );

      mockReq.headers.authorization = `Bearer ${token}`;

      await authMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid token' });
    });
  });
});