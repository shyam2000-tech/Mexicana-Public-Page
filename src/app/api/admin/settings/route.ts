import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/server/auth';
import { connectToDatabase } from '@/server/db';
import { Settings } from '@/server/models/index';
import {
  mapSettingsDocumentToSiteSettings,
  validateSettingsPayload,
} from '@/server/settingsService';

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  try {
    await connectToDatabase();
    const doc = await Settings.findOne({ key: 'website' }).lean();
    const settings = mapSettingsDocumentToSiteSettings(doc);

    return NextResponse.json(
      { settings },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load website settings from MongoDB.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid settings update payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validation = validateSettingsPayload(body);
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const updatedDoc = await Settings.findOneAndUpdate(
      { key: 'website' },
      {
        $set: validation.data,
        $setOnInsert: { key: 'website' },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    ).lean();

    const settings = mapSettingsDocumentToSiteSettings(updatedDoc);

    return NextResponse.json(
      { settings },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === 'ValidationError'
            ? err.message
            : 'Failed to save website settings to MongoDB.',
      },
      {
        status: err instanceof Error && err.name === 'ValidationError' ? 400 : 503,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}
