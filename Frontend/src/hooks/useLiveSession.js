import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSocketClient } from '../utils/socketClient';
import useLiveKitMedia from './useLiveKitMedia';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:openrelay.metered.ca:80' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    }
  ],
  iceCandidatePoolSize: 10
};

function isMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

async function applyAdaptiveVideoBitrate(pc, maxKbps = 500) {
  try {
    const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (!sender) return;
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = Math.max(150, Number(maxKbps) || 500) * 1000;
    await sender.setParameters(params);
  } catch {
    // Some browsers disallow setParameters before negotiation completes
  }
}

export default function useLiveSession(sessionId, currentUser) {
  const [session, setSession] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [mediaWarning, setMediaWarning] = useState('');
  const [isEnded, setIsEnded] = useState(false);
  const [isKicked, setIsKicked] = useState(false);

  // SFU / Webinar / HLS transport state
  const [transport, setTransport] = useState('P2P_MESH'); // 'LIVEKIT_SFU' | 'HLS' | 'P2P_STAR' | 'P2P_MESH'
  const [broadcastMode, setBroadcastMode] = useState('INTERACTIVE'); // 'INTERACTIVE' | 'WEBINAR' | 'HLS'
  const [hlsPlaybackUrl, setHlsPlaybackUrl] = useState(null);
  const [stageSpeakerIds, setStageSpeakerIds] = useState([]);
  const [canPublish, setCanPublish] = useState(true);
  const [sfuConfigured, setSfuConfigured] = useState(false);
  const [liveKitConfig, setLiveKitConfig] = useState(null);

  // P2P fallback local media state
  const [p2pLocalStream, setP2pLocalStream] = useState(null);
  const [p2pScreenStream, setP2pScreenStream] = useState(null);
  const [p2pAudioMuted, setP2pAudioMuted] = useState(false);
  const [p2pVideoOff, setP2pVideoOff] = useState(false);
  const [p2pScreenSharing, setP2pScreenSharing] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);

  // Socket presence peers (used for all modes; enriched with streams from either P2P or LiveKit SFU)
  const [socketPeers, setSocketPeers] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [reactions, setReactions] = useState([]);

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const originalMicTrackRef = useRef(null);
  const peerConnectionsRef = useRef(new Map());
  const pendingCandidatesRef = useRef(new Map());
  const isAudioMutedRef = useRef(false);
  const isVideoOffRef = useRef(false);
  const isScreenSharingRef = useRef(false);
  const transportRef = useRef('P2P_MESH');
  const canPublishRef = useRef(true);
  const maxBitrateKbpsRef = useRef(500);

  transportRef.current = transport;
  canPublishRef.current = canPublish;

  const liveKit = useLiveKitMedia({
    config: transport === 'LIVEKIT_SFU' ? liveKitConfig : null,
    onWarning: setMediaWarning
  });

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
    'Content-Type': 'application/json'
  }), []);

  const fetchSessionDetails = useCallback(async () => {
    const res = await fetch(`/api/live-sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.kicked) setIsKicked(true);
      throw new Error(data.error || 'Could not load live classroom.');
    }
    setSession(data.session);
    setIsHost(Boolean(data.isHost));
    if (data.session?.broadcastMode) setBroadcastMode(data.session.broadcastMode);
    setHlsPlaybackUrl(data.session?.hlsPlaybackUrl || null);
    setStageSpeakerIds(Array.isArray(data.session?.stageSpeakerIds) ? data.session.stageSpeakerIds : []);
    setSfuConfigured(Boolean(data.session?.sfuConfigured));
    return data;
  }, [sessionId]);

  const fetchMediaTransport = useCallback(async () => {
    const res = await fetch(`/api/live-sessions/${sessionId}/media-token`, {
      method: 'POST',
      headers: authHeaders()
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.ended) setIsEnded(true);
      if (data.kicked) setIsKicked(true);
      throw new Error(data.error || 'Failed to resolve media transport.');
    }

    const nextTransport = data.transport || 'P2P_MESH';
    setTransport(nextTransport);
    transportRef.current = nextTransport;
    setBroadcastMode(data.broadcastMode || 'INTERACTIVE');
    setHlsPlaybackUrl(data.hlsPlaybackUrl || null);
    setStageSpeakerIds(Array.isArray(data.stageSpeakerIds) ? data.stageSpeakerIds : []);
    setCanPublish(Boolean(data.canPublish));
    canPublishRef.current = Boolean(data.canPublish);
    setSfuConfigured(Boolean(data.sfuConfigured));
    if (data.recommendedMaxVideoBitrateKbps) {
      maxBitrateKbpsRef.current = data.recommendedMaxVideoBitrateKbps;
    }

    if (nextTransport === 'LIVEKIT_SFU' && data.livekitUrl && data.token) {
      setLiveKitConfig({
        livekitUrl: data.livekitUrl,
        token: data.token,
        roomName: data.roomName,
        canPublish: Boolean(data.canPublish)
      });
    } else {
      setLiveKitConfig(null);
    }

    return data;
  }, [sessionId, authHeaders]);

  const stopAllLocalMedia = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setP2pScreenStream(null);
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setP2pLocalStream(null);
    }
    originalMicTrackRef.current = null;
    isScreenSharingRef.current = false;
    setP2pScreenSharing(false);
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    peerConnectionsRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore
      }
    });
    peerConnectionsRef.current.clear();
    pendingCandidatesRef.current.clear();
  }, []);

  const initP2pLocalMedia = useCallback(async ({ publishAllowed = true, isWebinar = false } = {}) => {
    if (!publishAllowed) {
      stopAllLocalMedia();
      isAudioMutedRef.current = true;
      isVideoOffRef.current = true;
      setP2pAudioMuted(true);
      setP2pVideoOff(true);
      return null;
    }

    if (localStreamRef.current) return localStreamRef.current;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMediaWarning('Camera/microphone requires HTTPS or localhost. You can still listen and use chat.');
      isAudioMutedRef.current = true;
      isVideoOffRef.current = true;
      setP2pAudioMuted(true);
      setP2pVideoOff(true);
      return null;
    }

    const videoConstraints = isWebinar
      ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } }
      : { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20, max: 24 } };

    const attempts = [
      { video: videoConstraints, audio: true },
      { video: false, audio: true },
      { video: true, audio: false }
    ];

    for (let idx = 0; idx < attempts.length; idx += 1) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(attempts[idx]);
        localStreamRef.current = stream;
        setP2pLocalStream(stream);
        const hasAudio = stream.getAudioTracks().length > 0;
        const hasVideo = stream.getVideoTracks().length > 0;
        if (hasAudio) originalMicTrackRef.current = stream.getAudioTracks()[0];
        isAudioMutedRef.current = !hasAudio;
        isVideoOffRef.current = !hasVideo;
        setP2pAudioMuted(!hasAudio);
        setP2pVideoOff(!hasVideo);
        if (idx === 1) setMediaWarning('Camera unavailable — joined with microphone only.');
        if (idx === 2) setMediaWarning('Microphone unavailable — joined with camera only.');
        return stream;
      } catch {
        // try next fallback
      }
    }

    setMediaWarning('Camera and microphone permissions were denied or unavailable. You joined in listen-only mode.');
    isAudioMutedRef.current = true;
    isVideoOffRef.current = true;
    setP2pAudioMuted(true);
    setP2pVideoOff(true);
    return null;
  }, [stopAllLocalMedia]);

  const upsertPeerMeta = useCallback((peerInfo) => {
    if (!peerInfo?.socketId) return;
    setSocketPeers((prev) => {
      const idx = prev.findIndex((p) => p.socketId === peerInfo.socketId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...peerInfo };
        return next;
      }
      return [...prev, { ...peerInfo, stream: null }];
    });
  }, []);

  const removePeer = useCallback((socketId) => {
    const pc = peerConnectionsRef.current.get(socketId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      peerConnectionsRef.current.delete(socketId);
    }
    pendingCandidatesRef.current.delete(socketId);
    setSocketPeers((prev) => prev.filter((p) => p.socketId !== socketId));
  }, []);

  const drainPendingCandidates = useCallback(async (socketId, pc) => {
    const queued = pendingCandidatesRef.current.get(socketId);
    if (!queued?.length) return;
    pendingCandidatesRef.current.delete(socketId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale candidates
      }
    }
  }, []);

  const shouldConnectP2pWithPeer = useCallback((peerInfo) => {
    const t = transportRef.current;
    if (t === 'LIVEKIT_SFU' || t === 'HLS') return false;
    if (t === 'P2P_STAR') {
      // Host/Stage speakers connect with everyone; Audience connects ONLY with Host/Stage speakers
      if (canPublishRef.current) return true;
      return Boolean(peerInfo?.isHost || peerInfo?.onStage);
    }
    return true;
  }, []);

  const createPeerConnection = useCallback((peerInfo, socket) => {
    const targetSocketId = peerInfo.socketId;
    const existing = peerConnectionsRef.current.get(targetSocketId);
    if (existing) return existing;

    upsertPeerMeta(peerInfo);
    const pc = new RTCPeerConnection(ICE_CONFIG);
    peerConnectionsRef.current.set(targetSocketId, pc);

    if (canPublishRef.current) {
      const activeStream = localStreamRef.current;
      const activeScreen = screenStreamRef.current;
      const videoTrack = activeScreen?.getVideoTracks()[0] || activeStream?.getVideoTracks()[0] || null;
      const audioTrack = activeStream?.getAudioTracks()[0] || null;

      const outgoingStream = new MediaStream();
      if (audioTrack) {
        outgoingStream.addTrack(audioTrack);
        pc.addTrack(audioTrack, outgoingStream);
      }
      if (videoTrack) {
        outgoingStream.addTrack(videoTrack);
        pc.addTrack(videoTrack, outgoingStream);
        applyAdaptiveVideoBitrate(pc, maxBitrateKbpsRef.current);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('live:signal', {
          targetSocketId,
          signalData: event.candidate,
          type: 'ice-candidate'
        });
      }
    };

    pc.ontrack = (event) => {
      setSocketPeers((prev) =>
        prev.map((peer) => {
          if (peer.socketId !== targetSocketId) return peer;
          const existingTracks = peer.stream ? peer.stream.getTracks() : [];
          const incomingTracks = event.streams?.[0]?.getTracks() || (event.track ? [event.track] : []);
          const trackMap = new Map();
          existingTracks.forEach((t) => {
            if (t.readyState !== 'ended') trackMap.set(t.id, t);
          });
          incomingTracks.forEach((t) => {
            if (t.readyState !== 'ended') trackMap.set(t.id, t);
          });
          return { ...peer, stream: new MediaStream(Array.from(trackMap.values())) };
        })
      );
    };

    return pc;
  }, [upsertPeerMeta]);

  const spawnFloatingReaction = useCallback((reaction, senderName) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const left = 12 + Math.floor(Math.random() * 76);
    setReactions((prev) => [...prev, { id, reaction, senderName, left }]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((item) => item.id !== id));
    }, 2600);
  }, []);

  // Main lifecycle
  useEffect(() => {
    if (!sessionId || !currentUser?.id) return undefined;
    let cancelled = false;
    const socket = getSocketClient();

    const emitJoinRoom = () => {
      if (cancelled) return;
      socket.emit(
        'live:join-room',
        {
          sessionId,
          token: localStorage.getItem('token') || '',
          isAudioMuted: isAudioMutedRef.current,
          isVideoOff: isVideoOffRef.current
        },
        (ack) => {
          if (cancelled || !ack) return;
          if (ack.ended) {
            setIsEnded(true);
            stopAllLocalMedia();
            closeAllPeerConnections();
            fetchSessionDetails().catch(() => {});
          } else if (ack.kicked) {
            setIsKicked(true);
            stopAllLocalMedia();
            closeAllPeerConnections();
          } else if (ack.error) {
            setError(ack.error);
          }
        }
      );
    };

    const handleJoinedSuccess = async ({
      peers: existingPeers = [],
      status,
      broadcastMode: roomMode,
      hlsPlaybackUrl: roomHls,
      stageSpeakerIds: roomStage
    } = {}) => {
      if (cancelled) return;
      if (status) {
        setSession((prev) => (prev ? { ...prev, status } : prev));
      }
      if (roomMode) setBroadcastMode(roomMode);
      if (roomHls !== undefined) setHlsPlaybackUrl(roomHls || null);
      if (Array.isArray(roomStage)) setStageSpeakerIds(roomStage);

      // Register all peers in presence list immediately
      setSocketPeers(existingPeers.map((p) => ({ ...p, stream: null })));

      // Only establish P2P WebRTC connections when running on P2P fallback
      if (transportRef.current === 'LIVEKIT_SFU' || transportRef.current === 'HLS') {
        return;
      }

      for (const peerInfo of existingPeers) {
        if (!shouldConnectP2pWithPeer(peerInfo)) continue;
        try {
          const pc = createPeerConnection(peerInfo, socket);
          const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
          await pc.setLocalDescription(offer);
          socket.emit('live:signal', {
            targetSocketId: peerInfo.socketId,
            signalData: pc.localDescription,
            type: 'offer'
          });
        } catch (err) {
          console.error('Failed creating WebRTC offer:', err);
        }
      }
    };

    const handleUserJoined = ({ peer } = {}) => {
      if (cancelled || !peer?.socketId) return;
      upsertPeerMeta(peer);
      if (shouldConnectP2pWithPeer(peer)) {
        createPeerConnection(peer, socket);
      }
    };

    const handleSignal = async ({ fromSocketId, fromUser, signalData, type } = {}) => {
      if (cancelled || !fromSocketId || !signalData) return;
      if (transportRef.current === 'LIVEKIT_SFU' || transportRef.current === 'HLS') return;
      try {
        let pc = peerConnectionsRef.current.get(fromSocketId);
        if (!pc) {
          pc = createPeerConnection(
            fromUser || { socketId: fromSocketId, userId: fromSocketId, name: 'Participant' },
            socket
          );
        }

        if (type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signalData));
          await drainPendingCandidates(fromSocketId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('live:signal', {
            targetSocketId: fromSocketId,
            signalData: pc.localDescription,
            type: 'answer'
          });
        } else if (type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signalData));
          await drainPendingCandidates(fromSocketId, pc);
        } else if (type === 'ice-candidate') {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(signalData));
          } else {
            const queue = pendingCandidatesRef.current.get(fromSocketId) || [];
            queue.push(signalData);
            pendingCandidatesRef.current.set(fromSocketId, queue);
          }
        }
      } catch (err) {
        console.error('WebRTC signaling error:', err);
      }
    };

    const handlePeerMediaToggled = ({ socketId, isAudioMuted: muted, isVideoOff: vidOff, isScreenSharing: sharing } = {}) => {
      setSocketPeers((prev) =>
        prev.map((p) =>
          p.socketId === socketId
            ? {
                ...p,
                ...(typeof muted === 'boolean' ? { isAudioMuted: muted } : {}),
                ...(typeof vidOff === 'boolean' ? { isVideoOff: vidOff } : {}),
                ...(typeof sharing === 'boolean' ? { isScreenSharing: sharing } : {})
              }
            : p
        )
      );
    };

    const handleHandToggled = ({ socketId, userId, isHandRaised: raised } = {}) => {
      if (userId === currentUser.id) setIsHandRaised(Boolean(raised));
      setSocketPeers((prev) =>
        prev.map((p) =>
          p.socketId === socketId || p.userId === userId
            ? { ...p, isHandRaised: Boolean(raised) }
            : p
        )
      );
    };

    const handleBroadcastConfigChanged = async ({ sessionId: sid, broadcastMode: nextMode, hlsPlaybackUrl: nextHls, stageSpeakerIds: nextStage } = {}) => {
      if (sid !== sessionId) return;
      if (nextMode) setBroadcastMode(nextMode);
      setHlsPlaybackUrl(nextHls || null);
      if (Array.isArray(nextStage)) setStageSpeakerIds(nextStage);
      setSession((prev) => (prev ? { ...prev, broadcastMode: nextMode || prev.broadcastMode, hlsPlaybackUrl: nextHls || null } : prev));

      try {
        const media = await fetchMediaTransport();
        if (media.transport === 'P2P_STAR' || media.transport === 'P2P_MESH') {
          await initP2pLocalMedia({
            publishAllowed: Boolean(media.canPublish),
            isWebinar: media.broadcastMode !== 'INTERACTIVE'
          });
        } else {
          closeAllPeerConnections();
          stopAllLocalMedia();
        }
      } catch {
        // ignore transient refresh failure
      }
    };

    const handleStageUpdated = async ({ sessionId: sid, userId, onStage, stageSpeakerIds: nextStage } = {}) => {
      if (sid !== sessionId) return;
      if (Array.isArray(nextStage)) setStageSpeakerIds(nextStage);
      setSocketPeers((prev) =>
        prev.map((p) =>
          p.userId === userId
            ? { ...p, onStage: Boolean(onStage), ...(onStage ? { isHandRaised: false } : {}) }
            : p
        )
      );

      if (userId === currentUser.id) {
        if (onStage) setIsHandRaised(false);
        try {
          const media = await fetchMediaTransport();
          if (media.transport === 'P2P_STAR' || media.transport === 'P2P_MESH') {
            closeAllPeerConnections();
            await initP2pLocalMedia({
              publishAllowed: Boolean(media.canPublish),
              isWebinar: true
            });
            emitJoinRoom();
          }
        } catch {
          // ignore
        }
      }
    };

    const handleUserLeft = ({ socketId } = {}) => {
      if (socketId) removePeer(socketId);
    };

    const handleChatReceived = (msg) => {
      if (!msg) return;
      setChatMessages((prev) => [...prev, msg]);
    };

    const handleReactionReceived = ({ reaction, senderName } = {}) => {
      if (reaction) spawnFloatingReaction(reaction, senderName || 'Peer');
    };

    const handleSessionStatusChanged = ({ sessionId: sid, status, startedAt } = {}) => {
      if (sid !== sessionId) return;
      setSession((prev) => (prev ? { ...prev, status, ...(startedAt ? { startedAt } : {}) } : prev));
    };

    const handleSessionEnded = ({ sessionId: sid } = {}) => {
      if (sid && sid !== sessionId) return;
      setIsEnded(true);
      setLiveKitConfig(null);
      stopAllLocalMedia();
      closeAllPeerConnections();
      fetchSessionDetails().catch(() => {});
    };

    const handleKicked = ({ sessionId: sid } = {}) => {
      if (sid && sid !== sessionId) return;
      setIsKicked(true);
      setLiveKitConfig(null);
      stopAllLocalMedia();
      closeAllPeerConnections();
    };

    const handleParticipantRemoved = ({ sessionId: sid, userId } = {}) => {
      if (sid && sid !== sessionId) return;
      setSocketPeers((prev) => {
        const target = prev.find((p) => p.userId === userId);
        if (target) {
          const pc = peerConnectionsRef.current.get(target.socketId);
          if (pc) {
            try { pc.close(); } catch { /* ignore */ }
            peerConnectionsRef.current.delete(target.socketId);
          }
          pendingCandidatesRef.current.delete(target.socketId);
        }
        return prev.filter((p) => p.userId !== userId);
      });
    };

    const bootstrap = async () => {
      setIsLoading(true);
      setError('');
      try {
        const data = await fetchSessionDetails();
        if (cancelled) return;

        if (data.session?.status === 'ENDED') {
          setIsEnded(true);
          setIsLoading(false);
          return;
        }

        const media = await fetchMediaTransport();
        if (cancelled) return;

        // Only initialize P2P getUserMedia when running on P2P fallback & allowed to publish
        if (media.transport === 'P2P_MESH' || media.transport === 'P2P_STAR') {
          await initP2pLocalMedia({
            publishAllowed: Boolean(media.canPublish),
            isWebinar: media.broadcastMode !== 'INTERACTIVE'
          });
          if (cancelled) {
            stopAllLocalMedia();
            return;
          }
        }

        socket.on('connect', emitJoinRoom);
        socket.on('live:joined-success', handleJoinedSuccess);
        socket.on('live:user-joined', handleUserJoined);
        socket.on('live:signal', handleSignal);
        socket.on('live:peer-media-toggled', handlePeerMediaToggled);
        socket.on('live:hand-toggled', handleHandToggled);
        socket.on('live:broadcast-config-changed', handleBroadcastConfigChanged);
        socket.on('live:stage-updated', handleStageUpdated);
        socket.on('live:user-left', handleUserLeft);
        socket.on('live:chat-message-received', handleChatReceived);
        socket.on('live:reaction-received', handleReactionReceived);
        socket.on('live:session-status-changed', handleSessionStatusChanged);
        socket.on('live:session-ended', handleSessionEnded);
        socket.on('live:kicked', handleKicked);
        socket.on('live:participant-removed', handleParticipantRemoved);

        if (socket.connected) emitJoinRoom();
        else socket.connect();
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to enter live classroom.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    bootstrap();

    return () => {
      cancelled = true;
      socket.emit('live:leave-room', { sessionId });
      socket.off('connect', emitJoinRoom);
      socket.off('live:joined-success', handleJoinedSuccess);
      socket.off('live:user-joined', handleUserJoined);
      socket.off('live:signal', handleSignal);
      socket.off('live:peer-media-toggled', handlePeerMediaToggled);
      socket.off('live:hand-toggled', handleHandToggled);
      socket.off('live:broadcast-config-changed', handleBroadcastConfigChanged);
      socket.off('live:stage-updated', handleStageUpdated);
      socket.off('live:user-left', handleUserLeft);
      socket.off('live:chat-message-received', handleChatReceived);
      socket.off('live:reaction-received', handleReactionReceived);
      socket.off('live:session-status-changed', handleSessionStatusChanged);
      socket.off('live:session-ended', handleSessionEnded);
      socket.off('live:kicked', handleKicked);
      socket.off('live:participant-removed', handleParticipantRemoved);

      setLiveKitConfig(null);
      closeAllPeerConnections();
      stopAllLocalMedia();
    };
  }, [
    sessionId,
    currentUser?.id,
    fetchSessionDetails,
    fetchMediaTransport,
    initP2pLocalMedia,
    upsertPeerMeta,
    shouldConnectP2pWithPeer,
    createPeerConnection,
    drainPendingCandidates,
    removePeer,
    spawnFloatingReaction,
    closeAllPeerConnections,
    stopAllLocalMedia
  ]);

  // Merge LiveKit SFU remote streams into socket presence peers
  const mergedPeers = useMemo(() => {
    const stageSet = new Set(stageSpeakerIds);
    if (transport !== 'LIVEKIT_SFU') {
      return socketPeers.map((p) => ({
        ...p,
        onStage: Boolean(p.isHost || broadcastMode === 'INTERACTIVE' || stageSet.has(p.userId) || p.onStage)
      }));
    }

    const lkByUserId = new Map(liveKit.remotePeers.map((rp) => [String(rp.userId), rp]));
    const seen = new Set();
    const combined = socketPeers.map((sp) => {
      const uid = String(sp.userId);
      seen.add(uid);
      const lk = lkByUserId.get(uid);
      return {
        ...sp,
        onStage: Boolean(sp.isHost || broadcastMode === 'INTERACTIVE' || stageSet.has(sp.userId) || lk?.canPublish),
        ...(lk
          ? {
              stream: lk.stream,
              isAudioMuted: lk.isAudioMuted,
              isVideoOff: lk.isVideoOff,
              isScreenSharing: lk.isScreenSharing,
              isSpeaking: lk.isSpeaking
            }
          : {})
      };
    });

    // Include any SFU participant not yet in socketPeers
    liveKit.remotePeers.forEach((lk) => {
      if (!seen.has(String(lk.userId))) {
        combined.push({
          ...lk,
          onStage: Boolean(lk.isHost || broadcastMode === 'INTERACTIVE' || stageSet.has(lk.userId) || lk.canPublish),
          isHandRaised: false
        });
      }
    });

    return combined;
  }, [transport, socketPeers, liveKit.remotePeers, stageSpeakerIds, broadcastMode]);

  // P2P media toggles
  const replaceTrackOnAllPeers = useCallback(async (kind, nextTrack) => {
    const updates = [];
    peerConnectionsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === kind);
      if (sender) {
        updates.push(sender.replaceTrack(nextTrack).catch(() => {}));
      }
    });
    await Promise.all(updates);
  }, []);

  const toggleAudio = useCallback(() => {
    if (!canPublishRef.current) return;
    if (transportRef.current === 'LIVEKIT_SFU') {
      liveKit.toggleAudio();
      return;
    }
    const stream = localStreamRef.current;
    const tracks = stream?.getAudioTracks() || [];
    if (!tracks.length) return;
    const nextMuted = !isAudioMutedRef.current;
    tracks.forEach((t) => { t.enabled = !nextMuted; });
    if (originalMicTrackRef.current) originalMicTrackRef.current.enabled = !nextMuted;
    isAudioMutedRef.current = nextMuted;
    setP2pAudioMuted(nextMuted);

    getSocketClient().emit('live:media-toggle', {
      sessionId,
      isAudioMuted: nextMuted,
      isVideoOff: isVideoOffRef.current,
      isScreenSharing: isScreenSharingRef.current
    });
  }, [sessionId, liveKit]);

  const toggleVideo = useCallback(() => {
    if (!canPublishRef.current) return;
    if (transportRef.current === 'LIVEKIT_SFU') {
      liveKit.toggleVideo();
      return;
    }
    const stream = localStreamRef.current;
    const tracks = stream?.getVideoTracks() || [];
    if (!tracks.length) return;
    const nextVideoOff = !isVideoOffRef.current;
    tracks.forEach((t) => { t.enabled = !nextVideoOff; });
    isVideoOffRef.current = nextVideoOff;
    setP2pVideoOff(nextVideoOff);

    getSocketClient().emit('live:media-toggle', {
      sessionId,
      isAudioMuted: isAudioMutedRef.current,
      isVideoOff: nextVideoOff,
      isScreenSharing: isScreenSharingRef.current
    });
  }, [sessionId, liveKit]);

  const stopP2pScreenShare = useCallback(async () => {
    if (!isScreenSharingRef.current) return;
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
      setP2pScreenStream(null);
    }
    if (audioContextRef.current) {
      await audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
      if (originalMicTrackRef.current) {
        await replaceTrackOnAllPeers('audio', originalMicTrackRef.current);
      }
    }
    const cameraTrack = localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null;
    if (cameraTrack) {
      cameraTrack.enabled = !isVideoOffRef.current;
      await replaceTrackOnAllPeers('video', cameraTrack);
    }
    isScreenSharingRef.current = false;
    setP2pScreenSharing(false);
    getSocketClient().emit('live:media-toggle', {
      sessionId,
      isAudioMuted: isAudioMutedRef.current,
      isVideoOff: isVideoOffRef.current,
      isScreenSharing: false
    });
  }, [sessionId, replaceTrackOnAllPeers]);

  const startP2pScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaWarning('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      let displayStream;
      if (isMobileDevice()) {
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      } else {
        try {
          displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: { cursor: 'always' },
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
          });
        } catch {
          displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        }
      }
      const screenVideoTrack = displayStream.getVideoTracks()[0];
      if (!screenVideoTrack) return;

      screenStreamRef.current = displayStream;
      setP2pScreenStream(displayStream);
      isScreenSharingRef.current = true;
      setP2pScreenSharing(true);

      await replaceTrackOnAllPeers('video', screenVideoTrack);

      const screenAudioTrack = displayStream.getAudioTracks()[0];
      const micTrack = originalMicTrackRef.current;
      if (screenAudioTrack) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const dest = ctx.createMediaStreamDestination();
          ctx.createMediaStreamSource(new MediaStream([screenAudioTrack])).connect(dest);
          if (micTrack && micTrack.readyState === 'live') {
            ctx.createMediaStreamSource(new MediaStream([micTrack])).connect(dest);
          }
          const mixedTrack = dest.stream.getAudioTracks()[0];
          if (mixedTrack) await replaceTrackOnAllPeers('audio', mixedTrack);
        } catch {
          // ignore
        }
      }

      screenVideoTrack.onended = () => stopP2pScreenShare();
      getSocketClient().emit('live:media-toggle', {
        sessionId,
        isAudioMuted: isAudioMutedRef.current,
        isVideoOff: isVideoOffRef.current,
        isScreenSharing: true
      });
    } catch (err) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        setMediaWarning('Could not start screen sharing.');
      }
    }
  }, [sessionId, replaceTrackOnAllPeers, stopP2pScreenShare]);

  const toggleScreenShare = useCallback(() => {
    if (!canPublishRef.current) return;
    if (transportRef.current === 'LIVEKIT_SFU') {
      liveKit.toggleScreenShare();
      return;
    }
    if (isScreenSharingRef.current) stopP2pScreenShare();
    else startP2pScreenShare();
  }, [liveKit, startP2pScreenShare, stopP2pScreenShare]);

  // Host Broadcast Mode & Stage Controls
  const updateBroadcastMode = useCallback(async ({ broadcastMode: nextMode, hlsPlaybackUrl: nextHls }) => {
    if (!isHost) return { ok: false, error: 'Host access required.' };
    const res = await fetch(`/api/live-sessions/${sessionId}/broadcast`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({
        ...(nextMode !== undefined ? { broadcastMode: nextMode } : {}),
        ...(nextHls !== undefined ? { hlsPlaybackUrl: nextHls } : {})
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || 'Failed to update broadcast mode.' };
    if (data.session) {
      setSession(data.session);
      setBroadcastMode(data.session.broadcastMode);
      setHlsPlaybackUrl(data.session.hlsPlaybackUrl || null);
    }
    return { ok: true, session: data.session };
  }, [sessionId, isHost, authHeaders]);

  const setStageSpeaker = useCallback(async (userId, onStage) => {
    if (!isHost || !userId) return;
    await fetch(`/api/live-sessions/${sessionId}/stage`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ userId, onStage: Boolean(onStage) })
    }).catch(() => {});
  }, [sessionId, isHost, authHeaders]);

  const sendChatMessage = useCallback((messageText) => {
    const trimmed = String(messageText || '').trim();
    if (!trimmed) return;
    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      senderId: currentUser?.id,
      senderName: currentUser?.name || 'You',
      isHost,
      message: trimmed,
      timestamp: new Date().toISOString(),
      isSelf: true
    };
    setChatMessages((prev) => [...prev, msg]);
    getSocketClient().emit('live:chat-message', { sessionId, message: trimmed });
  }, [sessionId, currentUser?.id, currentUser?.name, isHost]);

  const sendReaction = useCallback((emoji) => {
    if (!emoji) return;
    spawnFloatingReaction(emoji, currentUser?.name || 'You');
    getSocketClient().emit('live:reaction', { sessionId, reaction: emoji });
  }, [sessionId, currentUser?.name, spawnFloatingReaction]);

  const toggleHand = useCallback((targetUserId = null, forcedValue = null) => {
    const nextRaised = forcedValue !== null ? forcedValue : !isHandRaised;
    if (!targetUserId || targetUserId === currentUser?.id) {
      setIsHandRaised(nextRaised);
    }
    getSocketClient().emit('live:hand-toggle', {
      sessionId,
      isHandRaised: nextRaised,
      ...(targetUserId ? { targetUserId } : {})
    });
  }, [sessionId, isHandRaised, currentUser?.id]);

  const kickParticipant = useCallback(async (scholarId) => {
    if (!scholarId || !isHost) return;
    try {
      await fetch(`/api/live-sessions/${sessionId}/remove-participant`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ scholarId })
      });
    } catch {
      getSocketClient().emit('live:kick-participant', { sessionId, scholarId });
    }
  }, [sessionId, isHost, authHeaders]);

  const endSession = useCallback(async () => {
    if (!isHost) return;
    try {
      const res = await fetch(`/api/live-sessions/${sessionId}/end`, {
        method: 'POST',
        headers: authHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.session) setSession(data.session);
      } else {
        getSocketClient().emit('live:end-session', { sessionId });
      }
    } catch {
      getSocketClient().emit('live:end-session', { sessionId });
    } finally {
      setIsEnded(true);
      setLiveKitConfig(null);
      liveKit.disconnect();
      closeAllPeerConnections();
      stopAllLocalMedia();
    }
  }, [sessionId, isHost, authHeaders, liveKit, closeAllPeerConnections, stopAllLocalMedia]);

  const leaveSession = useCallback(() => {
    getSocketClient().emit('live:leave-room', { sessionId });
    setLiveKitConfig(null);
    liveKit.disconnect();
    closeAllPeerConnections();
    stopAllLocalMedia();
  }, [sessionId, liveKit, closeAllPeerConnections, stopAllLocalMedia]);

  const isSfu = transport === 'LIVEKIT_SFU';

  return {
    session,
    isHost,
    isLoading,
    error,
    mediaWarning,
    setMediaWarning,
    isEnded,
    isKicked,
    transport,
    broadcastMode,
    hlsPlaybackUrl,
    stageSpeakerIds,
    canPublish: isSfu ? liveKit.canPublish : canPublish,
    sfuConfigured,
    sfuConnectionState: liveKit.connectionState,
    localStream: isSfu ? liveKit.localStream : p2pLocalStream,
    screenStream: isSfu ? liveKit.screenStream : p2pScreenStream,
    isAudioMuted: isSfu ? liveKit.isAudioMuted : p2pAudioMuted,
    isVideoOff: isSfu ? liveKit.isVideoOff : p2pVideoOff,
    isScreenSharing: isSfu ? liveKit.isScreenSharing : p2pScreenSharing,
    isHandRaised,
    peers: mergedPeers,
    chatMessages,
    reactions,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    updateBroadcastMode,
    setStageSpeaker,
    sendChatMessage,
    sendReaction,
    toggleHand,
    kickParticipant,
    endSession,
    leaveSession
  };
}
