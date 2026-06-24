import express from 'express';
import cors from 'cors';
import DatabaseService from './database/databaseService.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.'));

// Initialize database before starting the server
async function initializeApp() {
    try {
        await DatabaseService.initializeDatabase();
        console.log('Database initialization complete');

        // Start server after database is initialized
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Failed to initialize application:', error);
        process.exit(1);
    }
}

// API Routes for Students
app.get('/api/students', async (req, res) => {
    try {
        const students = await DatabaseService.getStudents();
        res.json(students);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/students', async (req, res) => {
    try {
        const success = await DatabaseService.saveStudent(req.body);
        if (success) {
            res.json({ message: 'Student added successfully' });
        } else {
            res.status(400).json({ error: 'Failed to add student' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/students/:id', async (req, res) => {
    try {
        const success = await DatabaseService.updateStudent({ ...req.body, id: req.params.id });
        if (success) {
            res.json({ message: 'Student updated successfully' });
        } else {
            res.status(400).json({ error: 'Failed to update student' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/students/:id', async (req, res) => {
    try {
        const success = await DatabaseService.deleteStudent(req.params.id);
        if (success) {
            res.json({ message: 'Student deleted successfully' });
        } else {
            res.status(400).json({ error: 'Failed to delete student' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API Routes for Attendance
app.get('/api/attendance', async (req, res) => {
    try {
        const records = await DatabaseService.getAttendanceRecords();
        res.json(records);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/attendance/date/:date/grade/:grade', async (req, res) => {
    try {
        const records = await DatabaseService.getAttendanceByDateAndGrade(
            req.params.date,
            req.params.grade
        );
        res.json(records);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/attendance', async (req, res) => {
    try {
        const success = await DatabaseService.saveAttendanceRecord(req.body);
        if (success) {
            res.json({ message: 'Attendance saved successfully' });
        } else {
            res.status(400).json({ error: 'Failed to save attendance' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/attendance/report', async (req, res) => {
    try {
        const records = await DatabaseService.getAttendanceReport(req.body);
        res.json(records);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Initialize the application
initializeApp();
