import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/server/db';
import { Settings } from '@/server/models/index';
import { mapSettingsDocumentToSiteSettings } from '@/server/settingsService';
import { DEFAULT_SITE_SETTINGS } from '@/src/services/dataDefaults';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectToDatabase();
    const doc = await Settings.findOne({ key: 'website' })
      .select(
        'siteName tagline siteDescription logo heroImages heroTitle heroSubtitle statementQuote statementPhoto gangSubtitle footerNote aboutContent socialLinks updatedAt'
      )
      .lean();
    const settings = mapSettingsDocumentToSiteSettings(doc);

    return NextResponse.json(
      { settings },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=0, must-revalidate',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { settings: DEFAULT_SITE_SETTINGS },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
