const { PrismaClient } = require('@prisma/client');
const mongoose = require('mongoose');
const config = require('./config');

let prisma = null;
let mongoConnection = null;

const connectMySQL = async () => {
  if (!config.database.mysql.url) {
    throw new Error('MySQL DATABASE_URL not configured');
  }
  
  prisma = new PrismaClient({
    datasources: {
      db: {
        url: config.database.mysql.url
      }
    }
  });
  
  await prisma.$connect();
  console.log('✅ MySQL Database connected successfully');
  return prisma;
};

const connectMongoDB = async () => {
  if (!config.database.mongodb.uri) {
    throw new Error('MongoDB MONGODB_URI not configured');
  }
  
  mongoConnection = await mongoose.connect(config.database.mongodb.uri);
  console.log('✅ MongoDB Database connected successfully');
  return mongoConnection;
};

const connectDB = async () => {
  try {
    switch (config.dbProvider) {
      case 'mysql':
        return await connectMySQL();
      case 'mongodb':
        return await connectMongoDB();
      default:
        throw new Error(`Unknown database provider: ${config.dbProvider}`);
    }
  } catch (error) {
    console.error(`❌ Database connection failed: ${error.message}`);
    process.exit(1);
  }
};

const getPrisma = () => prisma;
const getMongoose = () => mongoose;
const getMongooseConnection = () => mongoConnection;

module.exports = { 
  prisma: { get: getPrisma },
  mongoose: { get: getMongoose, connection: getMongooseConnection },
  connectDB,
  config
};