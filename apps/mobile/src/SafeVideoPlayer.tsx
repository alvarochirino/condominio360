/**
 * Reproductor seguro de «La tele del velatacú» (fase 13, extensión aprobada).
 *
 * YouTube y Vimeo: WebView con una página propia que carga el reproductor por su API. El WebView no recibe
 * toques (`pointerEvents="none"`): los botones son de la app, así el velatacú nunca toca el logo, el título
 * ni las sugerencias. Al pausar o terminar, una capa propia tapa el reproductor. No se navega fuera de la
 * página ni se abren ventanas nuevas. MP4 propio: expo-video con controles nativos.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { KidsChannelVideo } from '@condominio360/shared';
import { API_URL } from './api';
import { Icon, type IconName } from './Icon';
import { body, heading, useTheme } from './theme';

type St = 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';

/** Origen https de la API: YouTube exige un origen válido para su API de reproductor. */
export const PLAYER_ORIGIN = (() => {
  try {
    const u = new URL(API_URL);
    return `${u.protocol === 'http:' && u.hostname !== 'localhost' ? 'https:' : u.protocol}//${u.host}`;
  } catch {
    return 'https://localhost';
  }
})();
const BASE_URL = `${PLAYER_ORIGIN}/velatacu-player`;
const PLAYER_HOSTS = ['youtube-nocookie.com', 'youtube.com', 'vimeo.com', 'player.vimeo.com'];
const hostOk = (url: string) => {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return PLAYER_HOSTS.some((d) => h === d || h.endsWith(`.${d}`));
  } catch {
    return false;
  }
};

const HEAD = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p,iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style></head><body>`;
const SEND = `function send(t,x){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({t:t,x:x}))}`;

export function playerHtml(v: Pick<KidsChannelVideo, 'provider' | 'videoId'>, origin = PLAYER_ORIGIN) {
  const id = String(v.videoId ?? '').replace(/[^A-Za-z0-9_-]/g, '');
  if (v.provider === 'youtube')
    return `${HEAD}<div id="p"></div><script src="https://www.youtube.com/iframe_api"></script><script>${SEND}
var player;var S={'-1':'ready','0':'ended','1':'playing','2':'paused','3':'buffering','5':'ready'};
function onYouTubeIframeAPIReady(){player=new YT.Player('p',{host:'https://www.youtube-nocookie.com',videoId:'${id}',playerVars:{enablejsapi:1,rel:0,playsinline:1,controls:0,fs:0,iv_load_policy:3,disablekb:1,modestbranding:1,origin:'${origin}'},events:{onReady:function(){send('state','ready')},onStateChange:function(e){send('state',S[String(e.data)]||'ready')},onError:function(e){send('state','error')}}})}
window.cmd=function(c,v){if(!player||!player.playVideo)return;if(c==='play')player.playVideo();if(c==='pause')player.pauseVideo();if(c==='seek')player.seekTo(Math.max(0,player.getCurrentTime()+v),true);if(c==='restart'){player.seekTo(0,true);player.playVideo()}};
</script></body></html>`;
  return `${HEAD}<iframe id="p" src="https://player.vimeo.com/video/${id}?title=0&byline=0&portrait=0&dnt=1&controls=0&playsinline=1&pip=0&keyboard=0" allow="autoplay"></iframe><script src="https://player.vimeo.com/api/player.js"></script><script>${SEND}
var p=new Vimeo.Player(document.getElementById('p'));p.ready().then(function(){send('state','ready')}).catch(function(){send('state','error')});
p.on('play',function(){send('state','playing')});p.on('pause',function(){send('state','paused')});p.on('ended',function(){send('state','ended')});p.on('bufferstart',function(){send('state','buffering')});p.on('error',function(){send('state','error')});
window.cmd=function(c,v){if(c==='play')p.play();if(c==='pause')p.pause();if(c==='seek')p.getCurrentTime().then(function(t){p.setCurrentTime(Math.max(0,t+v))});if(c==='restart')p.setCurrentTime(0).then(function(){p.play()})};
</script></body></html>`;
}

function Ctrl({ icon, label, onPress, disabled }: { icon?: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{ flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, opacity: disabled ? 0.5 : 1 }}
    >
      {icon && <Icon name={icon} size={18} color={t.green} fill={icon === 'play' ? t.green : 'none'} strokeWidth={icon === 'play' ? 0 : 1.9} />}
      <Text style={[body(14, 700), { color: t.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** Capa propia que tapa el reproductor cuando no se está viendo. */
export function Cover({ st, onPlay, onRestart }: { st: St; onPlay: () => void; onRestart: () => void }) {
  const msg =
    st === 'ended' ? '¡Ya terminamos! Mirá otro del canal' : st === 'paused' ? 'En pausa' : st === 'error' ? 'Este video no se puede ver ahora' : st === 'loading' ? 'Cargando…' : '¿Lo vemos?';
  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: '#0e3626f2', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 }}>
      <Text style={[heading(18), { color: '#fff', textAlign: 'center' }]}>{msg}</Text>
      {st !== 'error' && st !== 'loading' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={st === 'ended' ? 'Ver de nuevo' : 'Reproducir'}
          onPress={st === 'ended' ? onRestart : onPlay}
          style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="play" size={26} color="#0e3626" fill="#0e3626" strokeWidth={0} />
        </Pressable>
      )}
    </View>
  );
}

function WebPlayer({ v, onEnded }: { v: KidsChannelVideo; onEnded?: () => void }) {
  const ref = useRef<WebView>(null);
  const [st, setSt] = useState<St>('loading');
  const cmd = (c: string, n = 0) => ref.current?.injectJavaScript(`window.cmd&&window.cmd(${JSON.stringify(c)},${n});true;`);
  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { t: string; x: St };
      if (m.t !== 'state') return;
      setSt(m.x);
      if (m.x === 'ended') onEnded?.();
    } catch {
      /* mensajes ajenos se ignoran */
    }
  };
  // Sólo la página inicial y los marcos del reproductor; cualquier otra navegación se bloquea.
  const allow = (r: ShouldStartLoadRequest) => r.url === BASE_URL || r.url === 'about:blank' || r.url.startsWith(`${BASE_URL}#`) || (r.isTopFrame === false && hostOk(r.url));
  const playing = st === 'playing' || st === 'buffering';
  return (
    <View>
      <View style={{ aspectRatio: 16 / 9, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000' }}>
        <View pointerEvents="none" style={{ flex: 1 }}>
          <WebView
            ref={ref}
            source={{ html: playerHtml(v), baseUrl: BASE_URL }}
            originWhitelist={['https://*']}
            onMessage={onMessage}
            onShouldStartLoadWithRequest={allow}
            setSupportMultipleWindows={false}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo={false}
            allowsLinkPreview={false}
            allowsBackForwardNavigationGestures={false}
            javaScriptCanOpenWindowsAutomatically={false}
            scrollEnabled={false}
            style={{ backgroundColor: '#000' }}
          />
        </View>
        {!playing && <Cover st={st} onPlay={() => cmd('play')} onRestart={() => cmd('restart')} />}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        <Ctrl icon={playing ? 'pause' : 'play'} label={playing ? 'Pausa' : 'Ver'} disabled={st === 'loading' || st === 'error'} onPress={() => cmd(playing ? 'pause' : st === 'ended' ? 'restart' : 'play')} />
        <Ctrl label="−10 s" disabled={!playing} onPress={() => cmd('seek', -10)} />
        <Ctrl label="+10 s" disabled={!playing} onPress={() => cmd('seek', 10)} />
        <Ctrl label="Desde el inicio" disabled={st === 'loading' || st === 'error'} onPress={() => cmd('restart')} />
      </View>
    </View>
  );
}

function FilePlayer({ v, onEnded }: { v: KidsChannelVideo; onEnded?: () => void }) {
  const player = useVideoPlayer(v.fileUrl ?? '', (p) => {
    p.loop = false;
  });
  const [ended, setEnded] = useState(false);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  useEffect(() => {
    const sub = player.addListener('playToEnd', () => {
      setEnded(true);
      onEnded?.();
    });
    return () => sub.remove();
  }, [player, onEnded]);
  return (
    <View style={{ aspectRatio: 16 / 9, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000' }}>
      <VideoView player={player} style={{ flex: 1 }} nativeControls allowsFullscreen={false} allowsPictureInPicture={false} contentFit="contain" />
      {ended && !isPlaying && (
        <Cover
          st="ended"
          onPlay={() => player.play()}
          onRestart={() => {
            setEnded(false);
            player.currentTime = 0;
            player.play();
          }}
        />
      )}
    </View>
  );
}

export function SafeVideoPlayer({ video, onEnded }: { video: KidsChannelVideo; onEnded?: () => void }) {
  return video.provider === 'archivo' ? <FilePlayer key={video.id} v={video} onEnded={onEnded} /> : <WebPlayer key={video.id} v={video} onEnded={onEnded} />;
}
