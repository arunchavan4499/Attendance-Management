// API Service for backend communication
const ApiService = {
    baseUrl: 'http://localhost:3000/api',
    
    async fetchFromApi(endpoint, options = {}) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);

            console.log(`Making request to ${endpoint}`, options); // Debug log

            const response = await fetch(`${this.baseUrl}${endpoint}`, {
                ...options,
                signal: controller.signal,
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers
                }
            });

            clearTimeout(timeoutId);
            
            let data;
            const contentType = response.headers.get("content-type");
            if (contentType && contentType.includes("application/json")) {
                try {
                    data = await response.json();
                } catch (e) {
                    console.error('Failed to parse JSON response:', e);
                    throw new Error('Invalid response from server');
                }
            } else {
                const text = await response.text();
                console.error('Unexpected response type:', contentType, 'Response:', text);
                throw new Error('Unexpected response from server');
            }
            
            if (!response.ok) {
                const errorMessage = data?.error || 'API request failed';
                console.error('API error:', errorMessage, data);
                throw new Error(errorMessage);
            }
            
            return data;
        } catch (error) {
            console.error('API Error:', error, error.stack);
            if (error.name === 'AbortError') {
                throw new Error('Server is not responding. Please try again.');
            }
            if (!navigator.onLine) {
                throw new Error('No internet connection. Please check your network.');
            }
            if (error.message === 'Failed to fetch') {
                throw new Error('Cannot connect to server. Please make sure the server is running.');
            }
            throw error;
        }
    },

    retryCount: 0,
    maxRetries: 3,

    async retryOperation(operation) {
        let lastError;
        
        for (let i = 0; i <= this.maxRetries; i++) {
            try {
                if (i > 0) {
                    // Wait before retrying (exponential backoff)
                    await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000));
                }
                return await operation();
            } catch (error) {
                lastError = error;
                if (error.message.includes('Cannot connect to server') ||
                    error.message.includes('Server is not responding')) {
                    continue; // Retry on connection errors
                }
                throw error; // Don't retry on other errors
            }
        }
        throw lastError;
    },

    async getStudents() {
        return this.retryOperation(async () => {
            try {
                const response = await this.fetchFromApi('/students');
                console.log('API Response:', response); // Debug log
                if (!Array.isArray(response)) {
                    console.error('Invalid response format:', response);
                    return [];
                }
                return response.map(student => ({
                    id: student.id,
                    firstName: student.first_name || student.firstName,
                    lastName: student.last_name || student.lastName,
                    grade: student.grade
                }));
            } catch (error) {
                console.error('Error fetching students:', error);
                throw error;
            }
        });
    },

    async saveStudent(student) {
        return this.retryOperation(async () => {
            try {
                const response = await this.fetchFromApi('/students', {
                    method: 'POST',
                    body: JSON.stringify(student)
                });
                if (response.error) {
                    throw new Error(response.error);
                }
                return true;
            } catch (error) {
                console.error('Error saving student:', error);
                throw error;
            }
        });
    },

    async updateStudent(student) {
        try {
            await this.fetchFromApi(`/students/${student.id}`, {
                method: 'PUT',
                body: JSON.stringify(student)
            });
            return true;
        } catch (error) {
            console.error('Error updating student:', error);
            return false;
        }
    },

    async deleteStudent(studentId) {
        try {
            await this.fetchFromApi(`/students/${studentId}`, {
                method: 'DELETE'
            });
            return true;
        } catch (error) {
            console.error('Error deleting student:', error);
            return false;
        }
    },

    async getAttendanceRecords() {
        try {
            const response = await this.fetchFromApi('/attendance');
            return response;
        } catch (error) {
            console.error('Error fetching attendance records:', error);
            return [];
        }
    },

    async getAttendanceByDateAndGrade(date, grade) {
        try {
            console.log('Fetching attendance for date:', date, 'grade:', grade); // Debug log
            const response = await this.fetchFromApi(`/attendance/date/${date}/grade/${grade}`);
            console.log('Raw attendance response:', response); // Debug log

            if (!Array.isArray(response)) {
                console.error('Invalid attendance response format:', response);
                return [];
            }

            return response.map(record => {
                console.log('Processing record:', record); // Debug log
                return {
                    student_id: record.student_id || record.studentId,
                    status: record.status || 'present',
                    date: record.date,
                    grade: record.grade
                };
            });
        } catch (error) {
            console.error('Error fetching attendance by date and grade:', error);
            return [];
        }
    },

    async saveAttendanceRecord(record) {
        try {
            await this.fetchFromApi('/attendance', {
                method: 'POST',
                body: JSON.stringify(record)
            });
            return true;
        } catch (error) {
            console.error('Error saving attendance record:', error);
            return false;
        }
    },

    async getAttendanceReport(filters) {
        try {
            const response = await this.fetchFromApi('/attendance/report', {
                method: 'POST',
                body: JSON.stringify(filters)
            });
            return response;
        } catch (error) {
            console.error('Error getting attendance report:', error);
            return [];
        }
    }
};

// Student Management
class StudentManager {
    constructor() {
        this.students = [];
        this.initializeEventListeners();
        this.loadStudents();
        this.isLoading = false;
    }

    setLoading(loading) {
        this.isLoading = loading;
        const submitButtons = document.querySelectorAll('button[type="submit"]');
        submitButtons.forEach(button => {
            button.disabled = loading;
            button.textContent = loading ? 'Loading...' : button.getAttribute('data-original-text') || 'Submit';
            if (!loading && !button.getAttribute('data-original-text')) {
                button.setAttribute('data-original-text', button.textContent);
            }
        });
    }    async loadStudents() {
        try {
            this.setLoading(true);
            const response = await ApiService.getStudents();
            this.students = Array.isArray(response) ? response : [];
            
            // Map the response to ensure consistent property names
            this.students = this.students.map(student => ({
                id: student.id,
                firstName: student.first_name || student.firstName,
                lastName: student.last_name || student.lastName,
                grade: student.grade
            }));
            
            console.log('Loaded students:', this.students); // Debug log
            this.updateStudentList();
            this.updateGradeFilters();
            this.updateDashboardStats(); // Make sure stats are updated after loading
        } catch (error) {
            console.error('Error loading students:', error);
            this.showAlert('student-alert', 'Failed to load students: ' + error.message, 'error');
        } finally {
            this.setLoading(false);
        }
    }

    initializeEventListeners() {
        // Add Student Form
        document.getElementById('add-student-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.addStudent();
        });

        // Edit Student Form
        document.getElementById('edit-student-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.updateStudent();
        });

        // Search and Filter
        document.getElementById('student-search').addEventListener('input', () => this.filterStudents());
        document.getElementById('grade-filter').addEventListener('change', () => this.filterStudents());

        // Modal Close Button
        document.querySelector('.close').addEventListener('click', () => {
            document.getElementById('edit-modal').style.display = 'none';
        });

        // Make the class methods available globally
        window.studentManager = {
            editStudent: (id) => this.editStudent(id),
            deleteStudent: (id) => this.deleteStudent(id)
        };
    }

    validateStudent(student) {
        const errors = [];
        
        // Check for empty or whitespace-only values
        if (!student.id?.trim()) errors.push('Student ID is required');
        if (!student.firstName?.trim()) errors.push('First name is required');
        if (!student.lastName?.trim()) errors.push('Last name is required');
        if (!student.grade?.trim()) errors.push('Grade is required');

        // Check for valid format of student ID (alphanumeric)
        if (!/^[a-zA-Z0-9]+$/.test(student.id)) {
            errors.push('Student ID must contain only letters and numbers');
        }

        // Check lengths
        if (student.id?.length > 50) errors.push('Student ID is too long (maximum 50 characters)');
        if (student.firstName?.length > 100) errors.push('First name is too long (maximum 100 characters)');
        if (student.lastName?.length > 100) errors.push('Last name is too long (maximum 100 characters)');
        if (student.grade?.length > 20) errors.push('Grade is too long (maximum 20 characters)');

        return errors;
    }

    async addStudent() {
        try {
            this.setLoading(true);
            
            const studentId = document.getElementById('student-id').value.trim();
            const firstName = document.getElementById('first-name').value.trim();
            const lastName = document.getElementById('last-name').value.trim();
            const grade = document.getElementById('grade').value.trim();

            const newStudent = { id: studentId, firstName, lastName, grade };
            
            // Validate the student data
            const validationErrors = this.validateStudent(newStudent);
            if (validationErrors.length > 0) {
                this.showAlert('student-alert', 'Validation errors: ' + validationErrors.join(', '), 'error');
                return;
            }

            // Check for duplicate student ID
            if (this.students.some(s => s.id === studentId)) {
                this.showAlert('student-alert', 'Student ID already exists!', 'error');
                return;
            }

            console.log('Attempting to save student:', newStudent); // Debug log
            const success = await ApiService.saveStudent(newStudent);
            
            if (success) {
                console.log('Student saved successfully'); // Debug log
                await this.loadStudents(); // Reload the full list
                document.getElementById('add-student-form').reset();
                this.showAlert('student-alert', 'Student added successfully!', 'success');
            } else {
                this.showAlert('student-alert', 'Failed to add student', 'error');
            }
        } catch (error) {
            console.error('Error adding student:', error);
            this.showAlert('student-alert', 'Error adding student: ' + error.message, 'error');
        } finally {
            this.setLoading(false);
        }
    }

    async updateStudent() {
        try {
            const studentId = document.getElementById('edit-student-id').value;
            const firstName = document.getElementById('edit-first-name').value;
            const lastName = document.getElementById('edit-last-name').value;
            const grade = document.getElementById('edit-grade').value;

            const updatedStudent = { id: studentId, firstName, lastName, grade };
            const success = await ApiService.updateStudent(updatedStudent);

            if (success) {
                await this.loadStudents();
                document.getElementById('edit-modal').style.display = 'none';
                this.showAlert('student-alert', 'Student updated successfully!', 'success');
            } else {
                this.showAlert('student-alert', 'Failed to update student', 'error');
            }
        } catch (error) {
            this.showAlert('student-alert', 'Error updating student: ' + error.message, 'error');
        }
    }

    async deleteStudent(studentId) {
        if (confirm('Are you sure you want to delete this student?')) {
            try {
                const success = await ApiService.deleteStudent(studentId);
                if (success) {
                    await this.loadStudents();
                    this.showAlert('student-alert', 'Student deleted successfully!', 'success');
                } else {
                    this.showAlert('student-alert', 'Failed to delete student', 'error');
                }
            } catch (error) {
                this.showAlert('student-alert', 'Error deleting student: ' + error.message, 'error');
            }
        }
    }

    editStudent(studentId) {
        const student = this.students.find(s => s.id === studentId);
        if (student) {
            document.getElementById('edit-student-id').value = student.id;
            document.getElementById('edit-first-name').value = student.firstName;
            document.getElementById('edit-last-name').value = student.lastName;
            document.getElementById('edit-grade').value = student.grade;
            document.getElementById('edit-modal').style.display = 'block';
        }
    }

    updateStudentList() {
        const tbody = document.getElementById('students-list');
        if (!tbody) {
            console.error('Students list table body not found');
            return;
        }
        
        tbody.innerHTML = '';

        if (!this.students || this.students.length === 0) {
            const row = document.createElement('tr');
            row.innerHTML = '<td colspan="4" class="text-center">No students found</td>';
            tbody.appendChild(row);
            return;
        }

        this.students.forEach(student => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${this.escapeHtml(student.id)}</td>
                <td>${this.escapeHtml(student.first_name || student.firstName)} ${this.escapeHtml(student.last_name || student.lastName)}</td>
                <td>${this.escapeHtml(student.grade)}</td>
                <td>
                    <button onclick="studentManager.editStudent('${this.escapeHtml(student.id)}')" class="btn-edit">Edit</button>
                    <button onclick="studentManager.deleteStudent('${this.escapeHtml(student.id)}')" class="btn-delete">Delete</button>
                </td>
            `;
            tbody.appendChild(row);
        });

        this.updateDashboardStats();
        this.updateGradeFilters();
    }

    escapeHtml(unsafe) {
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    updateGradeFilters() {
        if (!this.students) return;
        
        const grades = [...new Set(this.students.map(s => s.grade))].filter(Boolean).sort();
        console.log('Available grades:', grades); // Debug log

        const gradeFilters = [
            document.getElementById('grade-filter'),
            document.getElementById('class-select'),
            document.getElementById('report-grade')
        ];

        gradeFilters.forEach(select => {
            if (select) {
                const currentValue = select.value;
                select.innerHTML = '<option value="">All Grades</option>';
                grades.forEach(grade => {
                    const option = document.createElement('option');
                    option.value = grade;
                    option.textContent = grade;
                    if (grade === currentValue) {
                        option.selected = true;
                    }
                    select.appendChild(option);
                });
            }
        });
    }

    filterStudents() {
        if (!this.students) return;
        
        const searchTerm = document.getElementById('student-search').value.toLowerCase();
        const gradeFilter = document.getElementById('grade-filter').value;
        
        console.log('Filtering students:', { searchTerm, gradeFilter }); // Debug log

        const filteredStudents = this.students.filter(student => {
            const matchesSearch = (
                student.id.toLowerCase().includes(searchTerm) ||
                student.firstName.toLowerCase().includes(searchTerm) ||
                student.lastName.toLowerCase().includes(searchTerm)
            );
            const matchesGrade = !gradeFilter || student.grade === gradeFilter;
            return matchesSearch && matchesGrade;
        });

        const tbody = document.getElementById('students-list');
        tbody.innerHTML = '';

        if (filteredStudents.length === 0) {
            const row = document.createElement('tr');
            row.innerHTML = '<td colspan="4">No students found</td>';
            tbody.appendChild(row);
            return;
        }

        filteredStudents.forEach(student => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${this.escapeHtml(student.id)}</td>
                <td>${this.escapeHtml(student.firstName)} ${this.escapeHtml(student.lastName)}</td>
                <td>${this.escapeHtml(student.grade)}</td>
                <td>
                    <button onclick="studentManager.editStudent('${this.escapeHtml(student.id)}')" class="btn-edit">Edit</button>
                    <button onclick="studentManager.deleteStudent('${this.escapeHtml(student.id)}')" class="btn-delete">Delete</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    }

    showAlert(elementId, message, type) {
        const alert = document.getElementById(elementId);
        if (!alert) return;
        
        // Clear any existing timeout
        if (this.alertTimeout) {
            clearTimeout(this.alertTimeout);
        }
        
        alert.textContent = message;
        alert.className = `alert ${type}`;
        
        // Keep error messages visible longer
        const timeout = type === 'error' ? 5000 : 3000;
        
        this.alertTimeout = setTimeout(() => {
            if (alert) {
                alert.textContent = '';
                alert.className = 'alert';
            }
        }, timeout);
    }

    updateDashboardStats() {
        document.getElementById('total-students').textContent = this.students.length;
    }
}

// Attendance Management
class AttendanceManager {
    constructor() {
        this.attendanceRecords = [];
        this.initializeEventListeners();
        this.loadAttendanceRecords();
    }

    async loadAttendanceRecords() {
        try {
            this.attendanceRecords = await ApiService.getAttendanceRecords();
            this.updateDashboardStats();
        } catch (error) {
            this.showAlert('attendance-alert', 'Failed to load attendance records', 'error');
        }
    }

    initializeEventListeners() {
        document.getElementById('mark-attendance-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveAttendance();
        });

        document.getElementById('class-select').addEventListener('change', () => {
            this.loadAttendanceList();
        });

        document.getElementById('attendance-date').addEventListener('change', () => {
            this.loadAttendanceList();
        });

        // Report filters
        document.getElementById('filter-reports').addEventListener('click', () => {
            this.generateReport();
        });

        // Quick action buttons
        document.getElementById('take-attendance-btn').addEventListener('click', () => {
            document.querySelector('[data-tab="attendance"]').click();
        });

        document.getElementById('view-reports-btn').addEventListener('click', () => {
            document.querySelector('[data-tab="reports"]').click();
        });

        document.getElementById('add-student-btn').addEventListener('click', () => {
            document.querySelector('[data-tab="students"]').click();
        });
    }

    async loadAttendanceList() {
        try {
            const date = document.getElementById('attendance-date').value;
            const grade = document.getElementById('class-select').value;
            
            if (!date || !grade) {
                this.showAlert('attendance-alert', 'Please select both date and grade', 'error');
                return;
            }

            console.log('Loading attendance for date:', date, 'grade:', grade); // Debug log

            const records = await ApiService.getAttendanceByDateAndGrade(date, grade);
            console.log('Attendance records:', records); // Debug log

            const students = studentManager.students.filter(s => s.grade === grade);
            console.log('Filtered students:', students); // Debug log

            if (students.length === 0) {
                this.showAlert('attendance-alert', 'No students found in this grade', 'error');
                return;
            }

            const tbody = document.getElementById('attendance-list');
            if (!tbody) {
                console.error('Attendance list table body not found');
                return;
            }
            tbody.innerHTML = '';

            students.forEach(student => {
                const record = records.find(r => r.student_id === student.id || r.studentId === student.id);
                const status = record ? record.status : 'present';
                
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${this.escapeHtml(student.id)}</td>
                    <td>${this.escapeHtml(student.firstName)} ${this.escapeHtml(student.lastName)}</td>
                    <td>                        <select name="status-${this.escapeHtml(student.id)}" class="status-select">
                            <option value="present" ${status === 'present' ? 'selected' : ''}>Present</option>
                            <option value="absent" ${status === 'absent' ? 'selected' : ''}>Absent</option>
                        </select>
                    </td>
                `;
                tbody.appendChild(row);
            });

            // Add CSS for status colors
            const style = document.createElement('style');
            style.textContent = `
                .status-select {
                    padding: 5px;
                    border-radius: 4px;
                    border: 1px solid #ccc;
                }                .status-select option[value="present"] { 
                    color: green; 
                    font-weight: bold;
                }
                .status-select option[value="absent"] { 
                    color: red; 
                    font-weight: bold;
                }
            `;
            document.head.appendChild(style);

        } catch (error) {
            console.error('Error loading attendance list:', error);
            this.showAlert('attendance-alert', 'Error loading attendance list: ' + error.message, 'error');
        }
    }

    async saveAttendance() {
        try {
            const date = document.getElementById('attendance-date').value;
            const grade = document.getElementById('class-select').value;
            
            if (!date || !grade) {
                this.showAlert('attendance-alert', 'Please select both date and grade', 'error');
                return;
            }

            const students = studentManager.students.filter(s => s.grade === grade);
            if (students.length === 0) {
                this.showAlert('attendance-alert', 'No students found in this grade', 'error');
                return;
            }

            let success = true;
            let savedCount = 0;
            let errorMessages = [];

            for (const student of students) {
                const statusSelect = document.querySelector(`select[name="status-${student.id}"]`);
                if (!statusSelect) {
                    console.error(`Status select not found for student ${student.id}`);
                    continue;
                }

                const status = statusSelect.value;
                const record = {
                    studentId: student.id,
                    date: date,
                    status: status,
                    grade: grade
                };

                try {
                    console.log('Saving attendance record:', record); // Debug log
                    const recordSuccess = await ApiService.saveAttendanceRecord(record);
                    if (recordSuccess) {
                        savedCount++;
                    } else {
                        success = false;
                        errorMessages.push(`Failed to save attendance for student ${student.id}`);
                    }
                } catch (error) {
                    console.error(`Error saving attendance for student ${student.id}:`, error);
                    success = false;
                    errorMessages.push(`Error saving attendance for student ${student.id}: ${error.message}`);
                }
            }

            if (success) {
                await this.loadAttendanceRecords();
                this.showAlert('attendance-alert', `Attendance saved successfully for ${savedCount} students!`, 'success');
            } else {
                const errorMessage = errorMessages.length > 0 ? 
                    `Errors: ${errorMessages.join(', ')}` : 
                    `Saved ${savedCount} out of ${students.length} records. Some records failed to save.`;
                this.showAlert('attendance-alert', errorMessage, 'error');
            }
        } catch (error) {
            console.error('Error saving attendance:', error);
            this.showAlert('attendance-alert', 'Error saving attendance: ' + error.message, 'error');
        }
    }

    async generateReport() {
        try {
            const filters = {
                studentId: document.getElementById('report-student').value,
                grade: document.getElementById('report-grade').value,
                dateFrom: document.getElementById('report-date-from').value,
                dateTo: document.getElementById('report-date-to').value
            };

            if (!filters.dateFrom || !filters.dateTo) {
                this.showAlert('attendance-alert', 'Please select both start and end dates', 'error');
                return;
            }

            const records = await ApiService.getAttendanceReport(filters);
            if (!records || records.length === 0) {
                this.showAlert('attendance-alert', 'No attendance records found for the selected criteria', 'info');
                return;
            }

            this.displayReportResults(records);
        } catch (error) {
            console.error('Error generating report:', error);
            this.showAlert('attendance-alert', 'Error generating report: ' + error.message, 'error');
        }
    }

    displayReportResults(records) {
        const tbody = document.getElementById('reports-list');
        tbody.innerHTML = '';

        records.forEach(record => {
            const student = studentManager.students.find(s => s.id === record.studentId);
            if (student) {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${this.escapeHtml(record.date)}</td>
                    <td>${this.escapeHtml(student.id)}</td>
                    <td>${this.escapeHtml(student.firstName)} ${this.escapeHtml(student.lastName)}</td>
                    <td>${this.escapeHtml(record.grade)}</td>
                    <td><span class="status-${record.status}">${this.escapeHtml(record.status)}</span></td>
                `;
                tbody.appendChild(row);
            }
        });

        this.generateReportSummary(records);
    }    generateReportSummary(records) {
        let totalPresent = 0;
        let totalAbsent = 0;
        let total = records.length;

        records.forEach(record => {
            switch (record.status) {
                case 'present': totalPresent++; break;
                case 'absent': totalAbsent++; break;
            }
        });
        const summary = document.getElementById('report-summary');
        summary.innerHTML = `
            <h3>Summary</h3>
            <p>Present: ${totalPresent} (${((totalPresent/total)*100).toFixed(1)}%)</p>
            <p>Absent: ${totalAbsent} (${((totalAbsent/total)*100).toFixed(1)}%)</p>
        `;
    }    updateDashboardStats() {
        // Update only total students count
        document.getElementById('total-students').textContent = studentManager.students.length;
    }

    showAlert(elementId, message, type) {
        const alert = document.getElementById(elementId);
        alert.textContent = message;
        alert.className = `alert ${type}`;
        setTimeout(() => {
            alert.textContent = '';
            alert.className = 'alert';
        }, 3000);
    }

    escapeHtml(unsafe) {
        if (!unsafe) return '';
        return unsafe
            .toString()
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
}

// Tab Management
function initializeTabs() {
    const tabs = document.querySelectorAll('.tab');
    const tabPanes = document.querySelectorAll('.tab-pane');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const targetId = tab.getAttribute('data-tab');

            // Update active tab
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            // Update active tab pane
            tabPanes.forEach(pane => {
                pane.classList.remove('active');
                if (pane.id === targetId) {
                    pane.classList.add('active');
                }
            });
        });
    });
}

// Global StudentManager and AttendanceManager
let studentManager;
let attendanceManager;

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    initializeTabs();
    studentManager = new StudentManager();
    attendanceManager = new AttendanceManager();
    
    // Make functions available globally for onclick handlers
    window.studentManager = studentManager;
    window.attendanceManager = attendanceManager;
});