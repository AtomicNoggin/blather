import { NextResponse } from 'next/server';

// Sample templates data - in production, load from database
const templates = [
  {
    id: 1,
    name: 'Newsletter Template',
    category: 'email',
    preview: '/templates/newsletter.jpg',
    description: 'Professional newsletter layout with header, content sections, and footer',
    createdAt: '2024-01-15T10:00:00Z',
  },
  {
    id: 2,
    name: 'Welcome Email',
    category: 'transactional',
    preview: '/templates/welcome.jpg',
    description: 'Welcoming template for new user onboarding',
    createdAt: '2024-01-20T14:30:00Z',
  },
  {
    id: 3,
    name: 'Product Announcement',
    category: 'marketing',
    preview: '/templates/product.jpg',
    description: 'Showcase new products with images and descriptions',
    createdAt: '2024-02-01T09:15:00Z',
  },
];

export async function GET() {
  return NextResponse.json({
    templates,
    count: templates.length,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, category, description, content } = body;

    if (!name || !category) {
      return NextResponse.json({ error: 'Name and category are required' }, { status: 400 });
    }

    // In production, save to database
    const newTemplate = {
      id: templates.length + 1,
      name,
      category,
      description: description || '',
      content: content || '<div>New template</div>',
      preview: `/templates/${category.toLowerCase()}.jpg`,
      createdAt: new Date().toISOString(),
    };

    // Add to templates array (temporary)
    templates.push(newTemplate);

    return NextResponse.json({ success: true, template: newTemplate }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create template' }, { status: 500 });
  }
}
