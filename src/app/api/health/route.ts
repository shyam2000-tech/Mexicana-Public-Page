import { NextResponse } from 'next/server';
import { getAdminAuthConfig } from '@/server/auth';
import { connectToDatabase, isDatabaseConnected } from '@/server/db';

export async function GET() {
  try {
    await connectToDatabase();
  } catch {
    // Report disconnected state cleanly without exposing credentials
  }

  const authConfig = getAdminAuthConfig();
  const cloudinaryConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );

  return NextResponse.json(
    {
      ok: true,
      services: {
        databaseConfigured: isDatabaseConnected(),
        cloudinaryConfigured,
        adminConfigured: authConfig.configured,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
