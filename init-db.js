import DatabaseService from './database/databaseService.js';

async function initializeDatabase() {
    try {
        await DatabaseService.initializeDatabase();
        console.log('Database initialized successfully');
        process.exit(0);
    } catch (error) {
        console.error('Failed to initialize database:', error);
        process.exit(1);
    }
}

initializeDatabase();
