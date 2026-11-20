import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { html, css, metadata, files } = body;

    // Validate required fields
    if (!html && !css) {
      return NextResponse.json({ error: 'HTML or CSS content is required' }, { status: 400 });
    }

    // Process the export data
    // In a real application, you would:
    // - Save to database
    // - Generate PDF/email
    // - Send to external service

    const exportData = {
      timestamp: new Date().toISOString(),
      html,
      css,
      metadata: metadata || {},
      fileCount: files ? files.length : 0,
    };

    console.log('Export data processed:', exportData);

    return NextResponse.json({
      success: true,
      message: 'Content exported successfully',
      data: exportData,
    });
  } catch (error) {
    console.error('Export error:', error);
    return NextResponse.json(
      { error: 'Failed to export content', details: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'Export API endpoint',
    methods: ['POST'],
    documentation: 'Send HTML/CSS content to export it',
  });
}
