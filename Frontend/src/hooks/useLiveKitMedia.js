import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, VideoPresets } from 'livekit-client';

function parseMeta(raw) {
  if (!raw) return {};
  try {
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

function getPub(participant, source) {
  if (!participant) return null;
  if (typeof participant.getTrackPublication === 'function') {
    return participant.getTrackPublication(source) || null;
  }
  const pubs = participant.trackPublications ? Array.from(participant.trackPublications.values()) : [];
  return pubs.find((p) => p.source === source) || null;
}

/**
 * LiveKit SFU media transport.
 * Every participant uploads ONE stream to the SFU (simulcast + dynacast),
 * instead of N-1 P2P streams — enabling 50–150+ interactive and 150–500+ webinar users.
 * Returns peers in the same shape as the P2P hook so the classroom UI can render either transport.
 */
export default function useLiveKitMedia({ config, onWarning }) {
  const enabled = Boolean(config?.livekitUrl && config?.token);
  const [connectionState, setConnectionState] = useState('idle');
  const [localStream, setLocalStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [remotePeers, setRemotePeers] = useState([]);
  const [isAudioMuted, setIsAudioMuted] = useState(true);
  const [isVideoOff, setIsVideoOff] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [canPublish, setCanPublish] = useState(Boolean(config?.canPublish));

  const roomRef = useRef(null);
  const streamCacheRef = useRef(new Map()); // identity -> { key, stream }
  const onWarningRef = useRef(onWarning);
  onWarningRef.current = onWarning;

  const buildCachedStream = useCallback((cacheKey, tracks) => {
    const live = tracks.filter((t) => t && t.readyState !== 'ended');
    if (!live.length) {
      streamCacheRef.current.delete(cacheKey);
      return null;
    }
    const key = live.map((t) => t.id).sort().join('|');
    const cached = streamCacheRef.current.get(cacheKey);
    if (cached && cached.key === key) return cached.stream;
    const stream = new MediaStream(live);
    streamCacheRef.current.set(cacheKey, { key, stream });
    return stream;
  }, []);

  const sync = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;

    // Local participant
    const lp = room.localParticipant;
    const camPub = getPub(lp, Track.Source.Camera);
    const micPub = getPub(lp, Track.Source.Microphone);
    const scrPub = getPub(lp, Track.Source.ScreenShare);
    const camTrack = camPub?.track?.mediaStreamTrack || null;
    const micTrack = micPub?.track?.mediaStreamTrack || null;
    const scrTrack = scrPub?.track?.mediaStreamTrack || null;

    setLocalStream(buildCachedStream('__local__', [camTrack, micTrack]));
    setScreenStream(scrTrack ? buildCachedStream('__local_screen__', [scrTrack]) : null);
    setIsAudioMuted(!micPub || Boolean(micPub.isMuted));
    setIsVideoOff(!camPub || Boolean(camPub.isMuted));
    setIsScreenSharing(Boolean(scrPub && !scrPub.isMuted));
    setCanPublish(Boolean(lp.permissions?.canPublish ?? config?.canPublish));

    // Remote participants
    const remotes = Array.from(room.remoteParticipants?.values?.() || []);
    const activeIds = new Set();
    const list = remotes.map((rp) => {
      activeIds.add(rp.identity);
      const meta = parseMeta(rp.metadata);
      const rCam = getPub(rp, Track.Source.Camera);
      const rMic = getPub(rp, Track.Source.Microphone);
      const rScr = getPub(rp, Track.Source.ScreenShare);
      const rScrAudio = getPub(rp, Track.Source.ScreenShareAudio);
      const sharing = Boolean(rScr?.track && !rScr.isMuted);
      const videoTrack = sharing ? rScr.track.mediaStreamTrack : rCam?.track?.mediaStreamTrack || null;
      const audioTracks = [rMic?.track?.mediaStreamTrack, rScrAudio?.track?.mediaStreamTrack];
      const name = rp.name || meta.name || 'Participant';
      return {
        socketId: `sfu:${rp.identity}`,
        userId: rp.identity,
        name,
        avatarUrl: meta.avatarUrl || null,
        initials: meta.initials || name.slice(0, 2).toUpperCase(),
        isHost: Boolean(meta.isHost),
        isAudioMuted: !rMic || Boolean(rMic.isMuted),
        isVideoOff: !rCam || Boolean(rCam.isMuted),
        isScreenSharing: sharing,
        isSpeaking: Boolean(rp.isSpeaking),
        canPublish: Boolean(rp.permissions?.canPublish),
        stream: buildCachedStream(rp.identity, [videoTrack, ...audioTracks])
      };
    });

    for (const key of Array.from(streamCacheRef.current.keys())) {
      if (!key.startsWith('__') && !activeIds.has(key)) streamCacheRef.current.delete(key);
    }
    setRemotePeers(list);
  }, [buildCachedStream, config?.canPublish]);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;

    const room = new Room({
      adaptiveStream: false, // we render raw MediaStreamTracks, so keep subscriptions active
      dynacast: true,
      videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
      publishDefaults: {
        simulcast: true,
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
        dtx: true,
        red: true
      },
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    roomRef.current = room;

    const events = [
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ParticipantMetadataChanged,
      RoomEvent.ParticipantPermissionsChanged,
      RoomEvent.ActiveSpeakersChanged
    ];
    events.forEach((evt) => room.on(evt, sync));

    room.on(RoomEvent.Reconnecting, () => setConnectionState('reconnecting'));
    room.on(RoomEvent.Reconnected, () => {
      setConnectionState('connected');
      sync();
    });
    room.on(RoomEvent.Disconnected, () => {
      if (!cancelled) setConnectionState('disconnected');
    });
    room.on(RoomEvent.ParticipantPermissionsChanged, async (_prev, participant) => {
      // Promoted to stage → auto-enable mic & camera; demoted → unpublish
      if (participant !== room.localParticipant) return;
      const allowed = Boolean(room.localParticipant.permissions?.canPublish);
      try {
        if (allowed) {
          await room.localParticipant.setMicrophoneEnabled(true);
          await room.localParticipant.setCameraEnabled(true).catch(() => {});
        } else {
          await room.localParticipant.setScreenShareEnabled(false).catch(() => {});
          await room.localParticipant.setCameraEnabled(false).catch(() => {});
          await room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
        }
      } catch {
        // ignore
      }
      sync();
    });

    const connect = async () => {
      setConnectionState('connecting');
      try {
        await room.connect(config.livekitUrl, config.token, { autoSubscribe: true });
        if (cancelled) return;
        setConnectionState('connected');
        if (config.canPublish) {
          try {
            await room.localParticipant.enableCameraAndMicrophone();
          } catch {
            try {
              await room.localParticipant.setMicrophoneEnabled(true);
              onWarningRef.current?.('Camera unavailable — joined with microphone only.');
            } catch {
              onWarningRef.current?.('Camera and microphone unavailable — you joined in listen-only mode.');
            }
          }
        }
        sync();
      } catch (err) {
        if (cancelled) return;
        setConnectionState('failed');
        onWarningRef.current?.(`Could not connect to the media server (${err?.message || 'SFU unavailable'}).`);
      }
    };

    connect();

    return () => {
      cancelled = true;
      events.forEach((evt) => room.off(evt, sync));
      room.removeAllListeners();
      room.disconnect().catch(() => {});
      roomRef.current = null;
      streamCacheRef.current.clear();
      setRemotePeers([]);
      setLocalStream(null);
      setScreenStream(null);
      setConnectionState('idle');
    };
  }, [enabled, config?.livekitUrl, config?.token, config?.canPublish, sync]);

  const toggleAudio = useCallback(async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    try {
      await lp.setMicrophoneEnabled(!lp.isMicrophoneEnabled);
    } catch {
      onWarningRef.current?.('Microphone permission is required to speak.');
    }
    sync();
  }, [sync]);

  const toggleVideo = useCallback(async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    try {
      await lp.setCameraEnabled(!lp.isCameraEnabled);
    } catch {
      onWarningRef.current?.('Camera permission is required to share video.');
    }
    sync();
  }, [sync]);

  const toggleScreenShare = useCallback(async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    try {
      await lp.setScreenShareEnabled(!lp.isScreenShareEnabled, { audio: true });
    } catch (err) {
      if (err?.name !== 'NotAllowedError' && err?.name !== 'AbortError') {
        onWarningRef.current?.('Could not start screen sharing.');
      }
    }
    sync();
  }, [sync]);

  const disconnect = useCallback(() => {
    roomRef.current?.disconnect().catch(() => {});
  }, []);

  return {
    enabled,
    connectionState,
    localStream,
    screenStream,
    remotePeers,
    isAudioMuted,
    isVideoOff,
    isScreenSharing,
    canPublish,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    disconnect
  };
}
