import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.BACKEND_PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use('/public', express.static(path.join(__dirname, '../../public')));

// In-memory storage (replace with database in production)
interface Template {
  id: number;
  name: string;
  description: string;
  category: string;
  content: string;
  createdAt: string;
}

const templates: Template[] = [
  {
    id: 1,
    name: 'Welcome Email',
    description: 'A welcome email template for new users',
    category: 'transactional',
    content: '<div>Welcome!</div>',
    createdAt: new Date().toISOString(),
  },
  {
    id: 2,
    name: 'Newsletter',
    description: 'Monthly newsletter template',
    category: 'marketing',
    content: '<div>Newsletter content</div>',
    createdAt: new Date().toISOString(),
  },
];

let nextId = 3;

// Helper to safely convert query params to string
const getQuery = (param: any): string => {
  if (Array.isArray(param)) {
    return param[0]?.toString() || '';
  }
  return param?.toString() || '';
};

// Routes

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      database: 'memory',
      templates: templates.length,
    },
  });
});

// Get all templates
app.get('/api/templates', (req, res) => {
  const category = getQuery(req.query.category);
  const search = getQuery(req.query.search);

  let filtered = [...templates];

  if (category) {
    filtered = filtered.filter(t => t.category === category);
  }

  if (search) {
    const searchLower = search.toLowerCase();
    filtered = filtered.filter(
      t =>
        t.name.toLowerCase().includes(searchLower) ||
        t.description.toLowerCase().includes(searchLower)
    );
  }

  res.json({
    templates: filtered,
    total: filtered.length,
  });
});

// Get single template
app.get('/api/templates/:id', (req, res) => {
  const template = templates.find(t => t.id === parseInt(req.params.id));

  if (!template) {
    return res.status(404).json({ error: 'Template not found' });
  }

  res.json(template);
});

// Create new template
app.post('/api/templates', (req, res) => {
  const { name, description, category, content } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Template name is required' });
  }

  const template: Template = {
    id: nextId++,
    name,
    description: description || '',
    category: category || 'custom',
    content: content || '<div>New template</div>',
    createdAt: new Date().toISOString(),
  };

  templates.push(template);

  res.status(201).json(template);
});

// Update template
app.put('/api/templates/:id', (req, res) => {
  const index = templates.findIndex(t => t.id === parseInt(req.params.id));

  if (index === -1) {
    return res.status(404).json({ error: 'Template not found' });
  }

  templates[index] = { ...templates[index], ...req.body, id: templates[index].id };

  res.json(templates[index]);
});

// Delete template
app.delete('/api/templates/:id', (req, res) => {
  const index = templates.findIndex(t => t.id === parseInt(req.params.id));

  if (index === -1) {
    return res.status(404).json({ error: 'Template not found' });
  }

  const deleted = templates.splice(index, 1)[0];
  res.json({ message: 'Template deleted', template: deleted });
});

// Export content endpoint
app.post('/api/export', async (req, res) => {
  try {
    const { html, css, metadata } = req.body;

    console.log('Export received:', { htmlLength: html?.length, cssLength: css?.length });

    res.json({
      success: true,
      message: 'Content exported successfully',
      exportId: Date.now(),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Export failed',
      message: (error as Error).message,
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Backend server running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
  console.log(`📧 Template endpoints:`);
  console.log(` - GET /api/templates`);
  console.log(` - POST /api/templates`);
  console.log(` - PUT /api/templates/:id`);
  console.log(` - DELETE /api/templates/:id`);
});

export default app;
