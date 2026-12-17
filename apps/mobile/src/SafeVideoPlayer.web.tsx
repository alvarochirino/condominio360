/**
 * Versión web del reproductor de «La tele del velatacú» (exportación web de la app, usada en pruebas y
 * capturas). La app nativa usa src/SafeVideoPlayer.tsx con WebView sin toques y controles propios.
 */
import { createElement } from 'react';
import { View } from 'react-native';
import type { KidsChannelVideo } from '@condominio360/shared';

export const PLAYER_ORIGIN = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';

export function embedUrl(v: Pick<KidsChannelVideo, 'provider' | 'videoId'>) {
  const id = String(v.videoId ?? '').replace(/[^A-Za-z0-9_-]/g, '');
  return v.provider === 'youtube'
    ? `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&fs=0&iv_load_policy=3&modestbranding=1`
    : `https://player.vimeo.com/video/${id}?title=0&byline=0&portrait=0&dnt=1&pip=0`;
}

export function SafeVideoPlayer({ video }: { video: KidsChannelVideo; onEnded?: () => void }) {
  return (
    <View style={{ aspectRatio: 16 / 9, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000' }}>
      {video.provider === 'archivo'
        ? createElement('video', { src: video.fileUrl ?? '', controls: true, controlsList: 'nodownload nofullscreen', disablePictureInPicture: true, style: { width: '100%', height: '100%' } })
        : createElement('iframe', {
            src: embedUrl(video),
            title: video.title,
            allow: 'autoplay; encrypted-media',
            sandbox: 'allow-scripts allow-same-origin allow-presentation',
            referrerPolicy: 'strict-origin-when-cross-origin',
            style: { border: 0, width: '100%', height: '100%' },
          })}
    </View>
  );
}
