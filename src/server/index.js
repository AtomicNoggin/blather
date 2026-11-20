const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../public')));

// Multer setup for file uploads
const upload = multer({
  dest: path.join(__dirname, '../../uploads'),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept images and MJML files
    if (file.mimetype.startsWith('image/') || file.originalname.endsWith('.mjml')) {
      cb(null, true);
    } else {
      cb(new Error('Only image and MJML files are allowed'));
    }
  },
});

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.post('/api/export', upload.array('files', 10), async (req, res) => {
  try {
    const { html, css, metadata } = req.body;
    const files = req.files;

    // Save exported content
    const exportData = {
      html,
      css,
      metadata: metadata ? JSON.parse(metadata) : {},
      files: files?.map(f => ({
        name: f.filename,
        originalName: f.originalname,
        mimetype: f.mimetype,
        size: f.size,
      })),
    };

    // Here you would typically save to database or file system
    console.log('Export data:', exportData);

    res.json({
      success: true,
      message: 'Content exported successfully',
      data: exportData,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Export failed',
      error: error.message,
    });
  }
});

app.get('/api/templates', (req, res) => {
  // Sample templates - you'd typically load these from a database
  const templates = [
    {
      id: 'newsletter',
      name: 'Newsletter',
      preview: '/templates/newsletter-preview.jpg',
      description: 'A standard newsletter template',
    },
    {
      id: 'welcome-email',
      name: 'Welcome Email',
      preview: '/templates/welcome-preview.jpg',
      description: 'Welcome email for new subscribers',
    },
  ];

  res.json({ templates });
});

app.post('/api/templates', (req, res) => {
  // Create new template
  const { name, description, content } = req.body;

  // In a real app, you'd save this to a database
  console.log('Creating template:', { name, description });

  res.json({
    success: true,
    template: { id: Date.now(), name, description, content },
  });
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});

module.exports = app;
