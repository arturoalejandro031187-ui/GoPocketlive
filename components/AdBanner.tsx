'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type AdCampaign = {
  id: string;
  title: string;
  description?: string | null;
  ad_type: string;
  placement: string;
  image_url?: string | null;
  link_url?: string | null;
  priority: number;
};

/**
 * Publicidad activa (API legacy): todas las piezas apiladas, sin carrusel.
 */
export function AdBanner({ placement = 'all' }: { placement?: string }) {
  const [ads, setAds] = useState<AdCampaign[]>([]);

  useEffect(() => {
    const loadAds = async () => {
      try {
        const res = await fetch(`/api/ads/active?placement=${encodeURIComponent(placement)}&limit=20`);
        const json = await res.json().catch(() => ({}));
        if (json?.ok && Array.isArray(json.campaigns)) {
          setAds(json.campaigns);
        }
      } catch (e) {
        console.error('[AD BANNER] Error:', e);
      }
    };
    void loadAds();
  }, [placement]);

  const trackClick = async (adId: string) => {
    try {
      await fetch('/api/ads/track', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ campaign_id: adId, event_type: 'click' }),
      });
    } catch {
      // noop
    }
  };

  if (ads.length === 0) return null;

  return (
    <div className="space-y-3">
      {ads.map((campaign) => (
        <AdBannerCard key={campaign.id} campaign={campaign} onClick={() => void trackClick(campaign.id)} />
      ))}
    </div>
  );
}

function AdBannerCard({ campaign, onClick }: { campaign: AdCampaign; onClick: () => void }) {
  useEffect(() => {
    void (async () => {
      try {
        await fetch('/api/ads/track', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ campaign_id: campaign.id, event_type: 'view' }),
        });
      } catch {
        // noop
      }
    })();
  }, [campaign.id]);

  const inner = (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-pink-100 to-purple-100 p-4">
      {campaign.image_url ? (
        <img src={campaign.image_url} alt={campaign.title} className="h-full w-full object-cover" />
      ) : (
        <div className="p-4">
          <div className="text-sm font-bold text-gray-900">{campaign.title}</div>
          {campaign.description && <div className="mt-1 text-xs text-gray-700">{campaign.description}</div>}
        </div>
      )}
    </div>
  );

  if (campaign.link_url) {
    return (
      <Link
        href={campaign.link_url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        className="block"
      >
        {inner}
      </Link>
    );
  }

  return <div>{inner}</div>;
}
