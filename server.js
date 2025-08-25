require('dotenv').config(); // Load environment variables from .env file

const express = require('express');
const path = require('path');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const fileUpload = require('express-fileupload');
const mysql = require('mysql2/promise'); // Using promise-based MySQL
const fs = require('fs');
const app = express();
const port = process.env.PORT || 3000;

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(bodyParser.json());
app.use(fileUpload({
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
    abortOnLimit: true
}));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadsDir));

// MySQL connection pool
const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Initialize database tables
async function initializeDatabase() {
    try {
        const connection = await db.getConnection();
        
        // Create images table if not exists
        await connection.query(`
            CREATE TABLE IF NOT EXISTS images (
                id INT AUTO_INCREMENT PRIMARY KEY,
                data LONGBLOB,
                mimetype VARCHAR(100),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        // Create activities table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS activities (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(255) UNIQUE,
                description TEXT,
                image_url VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        // Create gallery table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS gallery (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(255) UNIQUE,
                images JSON,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        // Create birthdays table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS birthdays (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) UNIQUE,
                date DATE,
                image_url VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        // Create planner table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS planner (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(255) UNIQUE,
                pdf_url VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        connection.release();
        console.log('Database tables initialized');
    } catch (error) {
        console.error('Database initialization error:', error);
    }
}

initializeDatabase();

// Environment Variables
const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SECRET_KEY = process.env.SECRET_KEY;

// Verify Token Middleware
const verifyToken = (req, res, next) => {
    const token = req.query.token || req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ success: false, message: 'No token provided' });
    
    jwt.verify(token, SECRET_KEY, (err, decoded) => {
        if (err) return res.status(401).json({ success: false, message: 'Invalid token' });
        req.user = decoded;
        next();
    });
};

// View Routes
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'views', 'index.html')));
app.get('/home', (req, res) => res.sendFile(path.join(__dirname, 'views', 'Home.html')));
app.get('/about', (req, res) => res.sendFile(path.join(__dirname, 'views', 'about.html')));
app.get('/admissions', (req, res) => res.sendFile(path.join(__dirname, 'views', 'admissions.html')));
app.get('/academics', (req, res) => res.sendFile(path.join(__dirname, 'views', 'academics.html')));
app.get('/secondary', (req, res) => res.sendFile(path.join(__dirname, 'views', 'secondary.html')));
app.get('/senior-secondary', (req, res) => res.sendFile(path.join(__dirname, 'views', 'senior-secondary.html')));
app.get('/hostel', (req, res) => res.sendFile(path.join(__dirname, 'views', 'hostel.html')));
app.get('/signin', (req, res) => res.sendFile(path.join(__dirname, 'views', 'signin.html')));
app.get('/activities', (req, res) => res.sendFile(path.join(__dirname, 'views', 'activities.html')));
app.get('/Login', (req, res) => res.sendFile(path.join(__dirname, 'views', 'Login.html')));
app.get('/staff', (req, res) => res.sendFile(path.join(__dirname, 'views', 'staff.html')));
app.get('/planner', (req, res) => res.sendFile(path.join(__dirname, 'views', 'planner.html')));
app.get('/gallery', (req, res) => res.sendFile(path.join(__dirname, 'views', 'gallery.html')));
app.get('/birthday', (req, res) => res.sendFile(path.join(__dirname, 'views', 'birthday.html')));

// Admin View Routes (protected)
app.get('/admin-activities', verifyToken, (req, res) => 
    res.sendFile(path.join(__dirname, 'views', 'admin-activities.html')));
app.get('/admin-gallery', verifyToken, (req, res) => 
    res.sendFile(path.join(__dirname, 'views', 'admin-gallery.html')));
app.get('/admin-birthday', verifyToken, (req, res) => 
    res.sendFile(path.join(__dirname, 'views', 'admin-birthday.html')));
app.get('/admin-planner', verifyToken, (req, res) => 
    res.sendFile(path.join(__dirname, 'views', 'admin-planner.html')));

// API Routes

// Authentication
app.post('/signin', async (req, res) => {
    const { username, password } = req.body;
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        const token = jwt.sign({ username }, SECRET_KEY, { expiresIn: '1h' });
        res.json({ success: true, token });
    } else {
        res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
});

// Form Submission
app.post('/submit-form', async (req, res) => {
    const { parentName, mobile, email, city, branch } = req.body;
    try {
        // Here you would typically save to database or send email
        console.log('New inquiry:', { parentName, mobile, email, city, branch });
        res.json({ success: true, message: 'Form submitted successfully' });
    } catch (error) {
        console.error('Form submission error:', error);
        res.status(500).json({ success: false, message: 'Error processing form' });
    }
});

// File Upload Endpoints
app.post('/upload-image', async (req, res) => {
    if (!req.files?.image) {
        return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    try {
        const file = req.files.image;
        const fileName = `${Date.now()}-${file.name}`;
        const filePath = path.join(uploadsDir, fileName);
        
        await file.mv(filePath);
        res.json({ success: true, imageUrl: `/uploads/${fileName}` });
    } catch (error) {
        console.error('Image upload error:', error);
        res.status(500).json({ success: false, message: 'File upload failed' });
    }
});

app.post('/upload-images', async (req, res) => {
    if (!req.files?.images) {
        return res.status(400).json({ success: false, message: 'No files uploaded' });
    }

    try {
        const files = Array.isArray(req.files.images) ? req.files.images : [req.files.images];
        const uploadPromises = files.map(async file => {
            const fileName = `${Date.now()}-${file.name}`;
            const filePath = path.join(uploadsDir, fileName);
            await file.mv(filePath);
            return `/uploads/${fileName}`;
        });

        const imageUrls = await Promise.all(uploadPromises);
        res.json({ success: true, imageUrls });
    } catch (error) {
        console.error('Multiple image upload error:', error);
        res.status(500).json({ success: false, message: 'File upload failed' });
    }
});

app.post('/upload-pdf', async (req, res) => {
    if (!req.files?.pdf) {
        return res.status(400).json({ success: false, message: 'No PDF file uploaded' });
    }

    const pdfFile = req.files.pdf;

    // Validate file type
    if (!pdfFile.mimetype.includes('pdf')) {
        return res.status(400).json({ success: false, message: 'Only PDF files are allowed' });
    }

    try {
        // Generate unique filename
        const fileName = `${Date.now()}-${pdfFile.name.replace(/\s+/g, '-')}`;
        const filePath = path.join(uploadsDir, fileName);

        // Move file to uploads directory
        await pdfFile.mv(filePath);

        res.json({ 
            success: true, 
            pdfUrl: `/uploads/${fileName}` 
        });
    } catch (error) {
        console.error('PDF upload error:', error);
        res.status(500).json({ success: false, message: 'PDF upload failed' });
    }
});
// Activities Endpoints
app.post('/add-activity', verifyToken, async (req, res) => {
    const { title, description, image } = req.body;
    
    try {
        const [result] = await db.query(
            'INSERT INTO activities (title, description, image_url) VALUES (?, ?, ?)',
            [title, description, image]
        );
        res.json({ success: true, id: result.insertId });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Activity with this title already exists' });
        }
        console.error('Add activity error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

app.get('/get-activities', async (req, res) => {
    try {
        const [activities] = await db.query('SELECT * FROM activities ORDER BY created_at DESC');
        res.json(activities);
    } catch (error) {
        console.error('Get activities error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

app.post('/delete-activity', verifyToken, async (req, res) => {
    const { id } = req.body;
    
    try {
        const [result] = await db.query('DELETE FROM activities WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Activity not found' });
        }
        res.json({ success: true, message: 'Activity deleted successfully' });

    } catch (error) {
        console.error('Delete activity error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

// Gallery Endpoints
app.post('/add-gallery-item', verifyToken, async (req, res) => {
    const { title, images } = req.body;
    
    try {
        const [result] = await db.query(
            'INSERT INTO gallery (title, images) VALUES (?, ?)',
            [title, JSON.stringify(images)]
        );
        res.json({ success: true, id: result.insertId });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Gallery item with this title already exists' });
        }
        console.error('Add gallery item error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

app.get('/get-gallery', async (req, res) => {
    try {
        const [galleryItems] = await db.query('SELECT * FROM gallery ORDER BY created_at DESC');
        // Parse the JSON string for images
        const parsedItems = galleryItems.map(item => ({
            ...item,
            images: JSON.parse(item.images)
        }));
        res.json(parsedItems);
    } catch (error) {
        console.error('Get gallery error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

app.post('/delete-gallery-item', verifyToken, async (req, res) => {
    const { id } = req.body;
    
    try {
        const [result] = await db.query('DELETE FROM gallery WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Gallery item not found' });
        }
        res.json({ success: true });
    } catch (error) {
        console.error('Delete gallery item error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

// Birthday Endpoints
app.post('/add-birthday', verifyToken, async (req, res) => {
    const { name, date, image } = req.body;
    
    try {
        const [result] = await db.query(
            'INSERT INTO birthdays (name, date, image_url) VALUES (?, ?, ?)',
            [name, date, image]
        );
        res.json({ success: true, id: result.insertId });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Birthday with this name already exists' });
        }
        console.error('Add birthday error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

app.get('/get-birthdays', async (req, res) => {
    try {
        const [birthdays] = await db.query('SELECT * FROM birthdays ORDER BY date ASC');
        res.json(birthdays);
    } catch (error) {
        console.error('Get birthdays error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

app.post('/delete-birthday', verifyToken, async (req, res) => {
    const { id } = req.body;
    
    try {
        const [result] = await db.query('DELETE FROM birthdays WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Birthday not found' });
        }
        res.json({ success: true });
    } catch (error) {
        console.error('Delete birthday error:', error);
        res.status(500).json({ success: false, message: 'Database error' });
    }
});

// Planner Endpoints
// Planner Endpoints - Updated and Fixed

// Updated Planner Endpoints

// Add Planner Item
app.post('/add-planner-item', verifyToken, async (req, res) => {
    if (!req.files?.pdf) {
        return res.status(400).json({ success: false, message: 'No PDF file uploaded' });
    }

    const pdfFile = req.files.pdf;
    const title = req.body.title;

    // Validate file type
    if (!pdfFile.mimetype.includes('pdf')) {
        return res.status(400).json({ success: false, message: 'Only PDF files are allowed' });
    }

    try {
        // Generate unique filename
        const fileName = `${Date.now()}-${pdfFile.name.replace(/\s+/g, '-')}`;
        const filePath = path.join(uploadsDir, fileName);

        // Move file to uploads directory
        await pdfFile.mv(filePath);

        // Insert into database
        const [result] = await db.query(
            'INSERT INTO planner (title, pdf_url) VALUES (?, ?)',
            [title, `/uploads/${fileName}`]
        );

        res.json({ 
            success: true, 
            id: result.insertId,
            title,
            pdfUrl: `/uploads/${fileName}`,
            created_at: new Date()
        });
    } catch (error) {
        console.error('Add planner item error:', error);

        // Delete the uploaded file if database operation failed
        if (req.files?.pdf) {
            const fileName = `${Date.now()}-${req.files.pdf.name.replace(/\s+/g, '-')}`;
            const filePath = path.join(uploadsDir, fileName);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ 
                success: false, 
                message: 'Planner item with this title already exists' 
            });
        }

        res.status(500).json({ 
            success: false, 
            message: 'Failed to add planner item' 
        });
    }
});

// Get Planner Items
app.get('/get-planner', async (req, res) => {
    try {
        const [plannerItems] = await db.query(`
            SELECT id, title, pdf_url, created_at 
            FROM planner 
            ORDER BY created_at DESC
        `);
        
        res.json(plannerItems);
    } catch (error) {
        console.error('Get planner error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to fetch planner items' 
        });
    }
});

// Delete Planner Item
app.post('/delete-planner-item', verifyToken, async (req, res) => {
    const { id } = req.body;
    
    try {
        // First get the PDF URL before deletion
        const [plannerItem] = await db.query('SELECT pdf_url FROM planner WHERE id = ?', [id]);
        
        if (!plannerItem.length) {
            return res.status(404).json({ 
                success: false, 
                message: 'Planner item not found' 
            });
        }

        // Delete the planner record
        const [result] = await db.query('DELETE FROM planner WHERE id = ?', [id]);
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Planner item not found' 
            });
        }
        
        // Delete the associated PDF file if it exists
        const pdfUrl = plannerItem[0].pdf_url;
        if (pdfUrl && pdfUrl.startsWith('/uploads/')) {
            const filePath = path.join(__dirname, pdfUrl);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }
        
        res.json({ success: true });
    } catch (error) {
        console.error('Delete planner error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Database error' 
        });
    }
});
// Cleanup old birthdays (runs daily)
setInterval(async () => {
    try {
        const [result] = await db.query(
            'DELETE FROM birthdays WHERE created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)'
        );
        if (result.affectedRows > 0) {
            console.log(`Cleaned up ${result.affectedRows} old birthdays`);
        }
    } catch (error) {
        console.error('Birthday cleanup error:', error);
    }
}, 24 * 60 * 60 * 1000); // Run daily

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint not found' });
});

// Start the server
app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
});