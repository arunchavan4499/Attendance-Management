import dotenv from 'dotenv';
dotenv.config();

// Database configuration
const dbConfig = {
    host: 'localhost',
    user: 'root',
    password: 'arun8747', // Add your MySQL password here
    database: 'attendance_system',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

export default dbConfig;
