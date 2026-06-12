const app = require('./src/app');
const config = require('./src/config/config');
const { connectDB } = require('./src/config/db');
const logger = require('./src/utils/logger');

const startServer = async () => {
  try {
    await connectDB();
    
    app.listen(config.port, () => {
      logger.info(`Server running on port ${config.port} in ${config.nodeEnv} mode`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();