import mysql from 'mysql2/promise';
import dbConfig from './dbConfig.js';

class DatabaseService {
    static async getConnection() {
        try {
            const connection = await mysql.createConnection(dbConfig);
            console.log('Successfully connected to MySQL database');
            return connection;
        } catch (error) {
            console.error('Database connection error:', error);
            throw new Error(`Database connection failed: ${error.message}`);
        }
    }

    static async initializeDatabase() {
        let connection;
        try {
            connection = await this.getConnection();
            
            // Create database if it doesn't exist
            await connection.query(`CREATE DATABASE IF NOT EXISTS ${dbConfig.database}`);
            await connection.query(`USE ${dbConfig.database}`);
            
            // Create students table
            await connection.query(`
                CREATE TABLE IF NOT EXISTS students (
                    id VARCHAR(50) PRIMARY KEY,
                    first_name VARCHAR(100) NOT NULL,
                    last_name VARCHAR(100) NOT NULL,
                    grade VARCHAR(20) NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )
            `);

            // Create attendance records table
            await connection.query(`
                CREATE TABLE IF NOT EXISTS attendance_records (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    student_id VARCHAR(50) NOT NULL,
                    date DATE NOT NULL,
                    status ENUM('present', 'absent', 'late') NOT NULL,
                    grade VARCHAR(20) NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                    UNIQUE KEY unique_attendance (student_id, date)
                )
            `);

            console.log('Database initialized successfully');
            return true;
        } catch (error) {
            console.error('Database initialization error:', error);
            throw new Error(`Failed to initialize database: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    // Student-related methods
    static async getStudents() {
        let connection;
        try {
            connection = await this.getConnection();
            const [rows] = await connection.query('SELECT * FROM students ORDER BY grade, first_name, last_name');
            return rows;
        } catch (error) {
            console.error('Error fetching students:', error);
            throw new Error(`Failed to fetch students: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    static async saveStudent(student) {
        let connection;
        try {
            connection = await this.getConnection();
            await connection.query(
                'INSERT INTO students (id, first_name, last_name, grade) VALUES (?, ?, ?, ?)',
                [student.id, student.firstName, student.lastName, student.grade]
            );
            console.log('Student saved successfully:', student);
            return true;
        } catch (error) {
            console.error('Error saving student:', error);
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Student ID already exists');
            }
            throw new Error(`Failed to save student: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    static async updateStudent(student) {
        let connection;
        try {
            connection = await this.getConnection();
            await connection.query(
                'UPDATE students SET first_name = ?, last_name = ?, grade = ? WHERE id = ?',
                [student.firstName, student.lastName, student.grade, student.id]
            );
            return true;
        } catch (error) {
            console.error('Error updating student:', error);
            throw new Error(`Failed to update student: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    static async deleteStudent(studentId) {
        let connection;
        try {
            connection = await this.getConnection();
            await connection.query('DELETE FROM students WHERE id = ?', [studentId]);
            return true;
        } catch (error) {
            console.error('Error deleting student:', error);
            throw new Error(`Failed to delete student: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    // Attendance-related methods
    static async getAttendanceRecords() {
        let connection;
        try {
            connection = await this.getConnection();
            const [rows] = await connection.query(`
                SELECT ar.*, s.first_name, s.last_name, s.grade 
                FROM attendance_records ar
                JOIN students s ON ar.student_id = s.id
                ORDER BY ar.date DESC, s.grade, s.first_name, s.last_name
            `);
            return rows;
        } catch (error) {
            console.error('Error fetching attendance records:', error);
            throw new Error(`Failed to fetch attendance records: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    static async getAttendanceByDateAndGrade(date, grade) {
        let connection;
        try {
            connection = await this.getConnection();
            const [rows] = await connection.query(
                'SELECT * FROM attendance_records WHERE date = ? AND grade = ?',
                [date, grade]
            );
            return rows;
        } catch (error) {
            console.error('Error fetching attendance by date and grade:', error);
            throw new Error(`Failed to fetch attendance by date and grade: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    static async saveAttendanceRecord(record) {
        let connection;
        try {
            connection = await this.getConnection();
            // Use REPLACE INTO to handle both insert and update
            await connection.query(
                'REPLACE INTO attendance_records (student_id, date, status, grade) VALUES (?, ?, ?, ?)',
                [record.studentId, record.date, record.status, record.grade]
            );
            return true;
        } catch (error) {
            console.error('Error saving attendance record:', error);
            throw new Error(`Failed to save attendance record: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }

    static async getAttendanceReport(filters) {
        let connection;
        try {
            connection = await this.getConnection();
            let query = `
                SELECT ar.*, s.first_name, s.last_name, s.grade
                FROM attendance_records ar
                JOIN students s ON ar.student_id = s.id
                WHERE 1=1
            `;
            const params = [];

            if (filters.studentId) {
                query += ' AND ar.student_id = ?';
                params.push(filters.studentId);
            }
            if (filters.grade) {
                query += ' AND ar.grade = ?';
                params.push(filters.grade);
            }
            if (filters.dateFrom) {
                query += ' AND ar.date >= ?';
                params.push(filters.dateFrom);
            }
            if (filters.dateTo) {
                query += ' AND ar.date <= ?';
                params.push(filters.dateTo);
            }

            query += ' ORDER BY ar.date DESC, s.grade, s.first_name, s.last_name';

            const [rows] = await connection.query(query, params);
            return rows;
        } catch (error) {
            console.error('Error generating attendance report:', error);
            throw new Error(`Failed to generate attendance report: ${error.message}`);
        } finally {
            if (connection) await connection.end();
        }
    }
}

export default DatabaseService;
