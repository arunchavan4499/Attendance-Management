import { STORAGE_KEYS } from './config.js';

class StorageService {
    static getFromStorage(key) {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : null;
    }

    static saveToStorage(key, data) {
        localStorage.setItem(key, JSON.stringify(data));
    }

    static getStudents() {
        return this.getFromStorage('students') || [];
    }

    static saveStudent(student) {
        const students = this.getStudents();
        students.push(student);
        this.saveToStorage('students', students);
        return true;
    }

    static getAttendanceRecords() {
        return this.getFromStorage('attendance') || [];
    }

    static getAttendanceByDateAndGrade(date, grade) {
        const records = this.getAttendanceRecords();
        return records.filter(r => r.date === date && r.grade === grade);
    }

    static saveAttendanceRecord(record) {
        try {
            const records = this.getAttendanceRecords();
            
            // Find if there's an existing record for this student on this date
            const index = records.findIndex(r => 
                r.studentId === record.studentId && 
                r.date === record.date
            );
            
            if (index !== -1) {
                // Update existing record
                records[index] = record;
            } else {
                // Add new record
                records.push(record);
            }
            
            // Save back to storage
            this.saveToStorage('attendance', records);
            
            console.log('Saved attendance record:', record);
            console.log('Total records in storage:', records.length);
            
            return true;
        } catch (error) {
            console.error('Error saving attendance record:', error);
            return false;
        }
    }

    static getAttendanceReport(filters) {
        const records = this.getAttendanceRecords();
        const students = this.getStudents();
        
        return records.filter(record => {
            let matches = true;
            
            if (filters.studentId) {
                matches = matches && record.studentId === filters.studentId;
            }
            if (filters.grade) {
                matches = matches && record.grade === filters.grade;
            }
            if (filters.dateFrom) {
                matches = matches && record.date >= filters.dateFrom;
            }
            if (filters.dateTo) {
                matches = matches && record.date <= filters.dateTo;
            }
            
            return matches;
        }).map(record => {
            const student = students.find(s => s.id === record.studentId);
            return {
                ...record,
                firstName: student ? student.firstName : 'Unknown',
                lastName: student ? student.lastName : 'Student'
            };
        });
    }
}

export default StorageService;
