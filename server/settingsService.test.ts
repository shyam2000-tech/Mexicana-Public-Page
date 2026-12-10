import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapSettingsDocumentToSiteSettings,
  validateSettingsPayload,
} from './settingsService.ts';
import { DEFAULT_SITE_SETTINGS } from '../src/services/dataDefaults.ts';

const validLogo = {
  id: 'logo_1',
  publicId: 'mexicana/website/logo/mx_123_logo',
  assetId: 'logo_1',
  secureUrl: 'https://res.cloudinary.com/dqpews9xk/image/upload/v1/mexicana/website/logo/mx_123_logo.png',
  resourceType: 'image',
  deliveryType: 'upload',
  format: 'png',
  width: 512,
  height: 512,
  bytes: 40960,
};

test('mapSettingsDocumentToSiteSettings falls back to neutral defaults when no document exists', () => {
  const mapped = mapSettingsDocumentToSiteSettings(null);
  assert.deepEqual(mapped, DEFAULT_SITE_SETTINGS);
});

test('validateSettingsPayload validates branding, logo, heroPhoto, and Cloudinary ownership', () => {
  const ok = validateSettingsPayload(
    {
      brandName: 'MEXICANA',
      tagline: 'More Than Friends.',
      logo: validLogo,
      heroTitle: 'MEXICANA',
      heroSupportingText: 'Our official digital archive.',
      heroPhoto: {
        ...validLogo,
        publicId: 'mexicana/website/hero/mx_456_hero',
        secureUrl:
          'https://res.cloudinary.com/dqpews9xk/image/upload/v1/mexicana/website/hero/mx_456_hero.jpg',
      },
      socialLinks: [{ label: 'Instagram', url: 'https://instagram.com/mexicana' }],
    },
    'dqpews9xk'
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.siteName, 'MEXICANA');
    assert.equal(ok.data.logo?.publicId, 'mexicana/website/logo/mx_123_logo');
    assert.equal(ok.data.heroImages.length, 1);
  }

  // Reject foreign cloud URL
  const badCloud = validateSettingsPayload(
    {
      brandName: 'MEXICANA',
      tagline: 'More Than Friends.',
      logo: {
        ...validLogo,
        secureUrl: 'https://res.cloudinary.com/other/image/upload/v1/mexicana/website/logo/mx.png',
      },
    },
    'dqpews9xk'
  );
  assert.equal(badCloud.ok, false);

  // Reject invalid social URL
  const badSocial = validateSettingsPayload(
    {
      brandName: 'MEXICANA',
      tagline: 'More Than Friends.',
      socialLinks: [{ label: 'Bad', url: 'javascript:alert(1)' }],
    },
    'dqpews9xk'
  );
  assert.equal(badSocial.ok, false);
});
