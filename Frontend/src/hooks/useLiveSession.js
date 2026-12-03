import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocketClient } from '../utils/socketClient';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    {
      urls: 'stun:openrelay.metered.ca:80'
    },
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

export default function useLiveSession(sessionId, currentUser) {
  const [session, setSession] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [mediaWarning, setMediaWarning] = useState('');
  const [isEnded, setIsEnded] = useState(false);
  const [isKicked, setIsKicked] = useState(false);

  const [localStream, setLocalStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);

  const [peers, setPeers] = useState([]); // Array<{ socketId, userId, name, avatarUrl, initials, isHost, isAudioMuted, isVideoOff, isScreenSharing, isHandRaised, stream }>
  const [chatMessages, setChatMessages] = useState([]);
  const [reactions, setReactions] = useState([]);

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const originalMicTrackRef = useRef(null);
  const peerConnectionsRef = useRef(new Map()); // Map<socketId, RTCPeerConnection>
  const pendingCandidatesRef = useRef(new Map()); // Map<socketId, RTCIceCandidateInit[]>
  const isAudioMutedRef = useRef(false);
  const isVideoOffRef = useRef(false);
  const isScreenSharingRef = useRef(false);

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
      if (data.kicked) {
        setIsKicked(true);
      }
      throw new Error(data.error || 'Could not load live classroom.');
    }
    setSession(data.session);
    setIsHost(Boolean(data.isHost));
    return data;
  }, [sessionId]);

  const stopAllLocalMedia = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
    originalMicTrackRef.current = null;
    isScreenSharingRef.current = false;
    setIsScreenSharing(false);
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
    setPeers([]);
  }, []);

  const initLocalMedia = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMediaWarning('Camera/microphone requires HTTPS or localhost. You can still listen and use chat.');
      isAudioMutedRef.current = true;
      isVideoOffRef.current = true;
      setIsAudioMuted(true);
      setIsVideoOff(true);
      return null;
    }

    const attempts = [
      { video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true },
      { video: false, audio: true },
      { video: true, audio: false }
    ];

    for (let idx = 0; idx < attempts.length; idx += 1) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(attempts[idx]);
        localStreamRef.current = stream;
        setLocalStream(stream);
        const hasAudio = stream.getAudioTracks().length > 0;
        const hasVideo = stream.getVideoTracks().length > 0;
        if (hasAudio) {
          originalMicTrackRef.current = stream.getAudioTracks()[0];
        }
        isAudioMutedRef.current = !hasAudio;
        isVideoOffRef.current = !hasVideo;
        setIsAudioMuted(!hasAudio);
        setIsVideoOff(!hasVideo);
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
    setIsAudioMuted(true);
    setIsVideoOff(true);
    return null;
  }, []);

  const upsertPeerMeta = useCallback((peerInfo) => {
    if (!peerInfo?.socketId) return;
    setPeers((prev) => {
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
    setPeers((prev) => prev.filter((p) => p.socketId !== socketId));
  }, []);

  const drainPendingCandidates = useCallback(async (socketId, pc) => {
    const queued = pendingCandidatesRef.current.get(socketId);
    if (!queued?.length) return;
    pendingCandidatesRef.current.delete(socketId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('Error applying queued ICE candidate:', err);
      }
    }
  }, []);

  const createPeerConnection = useCallback((peerInfo, socket) => {
    const targetSocketId = peerInfo.socketId;
    const existing = peerConnectionsRef.current.get(targetSocketId);
    if (existing) return existing;

    upsertPeerMeta(peerInfo);
    const pc = new RTCPeerConnection(ICE_CONFIG);
    peerConnectionsRef.current.set(targetSocketId, pc);

    // Attach active local tracks (prefer screen video if currently sharing)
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
      setPeers((prev) =>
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
          // Always wrap in a brand-new MediaStream so React detects state change and re-binds video/audio
          return { ...peer, stream: new MediaStream(Array.from(trackMap.values())) };
        })
      );
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        // Keep participant visible unless they actually leave the room
      }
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

  // Main lifecycle: load session, initialize media, join socket room, wire signaling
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

    const handleJoinedSuccess = async ({ peers: existingPeers = [], status } = {}) => {
      if (cancelled) return;
      if (status) {
        setSession((prev) => (prev ? { ...prev, status } : prev));
      }
      // New joiner initiates SDP offer to every existing peer in the room
      for (const peerInfo of existingPeers) {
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
      // Existing peers pre-create RTCPeerConnection and wait for the new joiner's offer
      createPeerConnection(peer, socket);
    };

    const handleSignal = async ({ fromSocketId, fromUser, signalData, type } = {}) => {
      if (cancelled || !fromSocketId || !signalData) return;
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
      setPeers((prev) =>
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
      if (userId === currentUser.id) {
        setIsHandRaised(Boolean(raised));
      }
      setPeers((prev) =>
        prev.map((p) =>
          p.socketId === socketId || p.userId === userId
            ? { ...p, isHandRaised: Boolean(raised) }
            : p
        )
      );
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
      stopAllLocalMedia();
      closeAllPeerConnections();
      fetchSessionDetails().catch(() => {});
    };

    const handleKicked = ({ sessionId: sid } = {}) => {
      if (sid && sid !== sessionId) return;
      setIsKicked(true);
      stopAllLocalMedia();
      closeAllPeerConnections();
    };

    const handleParticipantRemoved = ({ sessionId: sid, userId } = {}) => {
      if (sid && sid !== sessionId) return;
      setPeers((prev) => {
        const target = prev.find((p) => p.userId === userId);
        if (target) {
          const pc = peerConnectionsRef.current.get(target.socketId);
          if (pc) {
            try {
              pc.close();
            } catch {
              // ignore
            }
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

        // Short-circuit if session already ENDED: never ask for camera/mic or open WebRTC
        if (data.session?.status === 'ENDED') {
          setIsEnded(true);
          setIsLoading(false);
          return;
        }

        await initLocalMedia();
        if (cancelled) {
          stopAllLocalMedia();
          return;
        }

        socket.on('connect', emitJoinRoom);
        socket.on('live:joined-success', handleJoinedSuccess);
        socket.on('live:user-joined', handleUserJoined);
        socket.on('live:signal', handleSignal);
        socket.on('live:peer-media-toggled', handlePeerMediaToggled);
        socket.on('live:hand-toggled', handleHandToggled);
        socket.on('live:user-left', handleUserLeft);
        socket.on('live:chat-message-received', handleChatReceived);
        socket.on('live:reaction-received', handleReactionReceived);
        socket.on('live:session-status-changed', handleSessionStatusChanged);
        socket.on('live:session-ended', handleSessionEnded);
        socket.on('live:kicked', handleKicked);
        socket.on('live:participant-removed', handleParticipantRemoved);

        if (socket.connected) {
          emitJoinRoom();
        } else {
          socket.connect();
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to enter live classroom.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    bootstrap();

    return () => {
      cancelled = true;
      socket.emit('live:leave-room', { sessionId });
      // Pass exact handler references so other listeners on the shared singleton socket remain intact
      socket.off('connect', emitJoinRoom);
      socket.off('live:joined-success', handleJoinedSuccess);
      socket.off('live:user-joined', handleUserJoined);
      socket.off('live:signal', handleSignal);
      socket.off('live:peer-media-toggled', handlePeerMediaToggled);
      socket.off('live:hand-toggled', handleHandToggled);
      socket.off('live:user-left', handleUserLeft);
      socket.off('live:chat-message-received', handleChatReceived);
      socket.off('live:reaction-received', handleReactionReceived);
      socket.off('live:session-status-changed', handleSessionStatusChanged);
      socket.off('live:session-ended', handleSessionEnded);
      socket.off('live:kicked', handleKicked);
      socket.off('live:participant-removed', handleParticipantRemoved);

      closeAllPeerConnections();
      stopAllLocalMedia();
    };
  }, [
    sessionId,
    currentUser?.id,
    fetchSessionDetails,
    initLocalMedia,
    createPeerConnection,
    drainPendingCandidates,
    removePeer,
    spawnFloatingReaction,
    closeAllPeerConnections,
    stopAllLocalMedia
  ]);

  const toggleAudio = useCallback(() => {
    const stream = localStreamRef.current;
    const tracks = stream?.getAudioTracks() || [];
    if (!tracks.length) return;
    const nextMuted = !isAudioMutedRef.current;
    tracks.forEach((t) => {
      t.enabled = !nextMuted;
    });
    if (originalMicTrackRef.current) {
      originalMicTrackRef.current.enabled = !nextMuted;
    }
    isAudioMutedRef.current = nextMuted;
    setIsAudioMuted(nextMuted);

    getSocketClient().emit('live:media-toggle', {
      sessionId,
      isAudioMuted: nextMuted,
      isVideoOff: isVideoOffRef.current,
      isScreenSharing: isScreenSharingRef.current
    });
  }, [sessionId]);

  const toggleVideo = useCallback(() => {
    const stream = localStreamRef.current;
    const tracks = stream?.getVideoTracks() || [];
    if (!tracks.length) return;
    const nextVideoOff = !isVideoOffRef.current;
    tracks.forEach((t) => {
      t.enabled = !nextVideoOff;
    });
    isVideoOffRef.current = nextVideoOff;
    setIsVideoOff(nextVideoOff);

    getSocketClient().emit('live:media-toggle', {
      sessionId,
      isAudioMuted: isAudioMutedRef.current,
      isVideoOff: nextVideoOff,
      isScreenSharing: isScreenSharingRef.current
    });
  }, [sessionId]);

  const replaceTrackOnAllPeers = useCallback(async (kind, nextTrack) => {
    const updates = [];
    peerConnectionsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === kind);
      if (sender) {
        updates.push(sender.replaceTrack(nextTrack).catch((err) => console.warn(`replaceTrack(${kind}) error:`, err)));
      }
    });
    await Promise.all(updates);
  }, []);

  const stopScreenShare = useCallback(async () => {
    if (!isScreenSharingRef.current) return;

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
      setScreenStream(null);
    }

    if (audioContextRef.current) {
      await audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
      if (originalMicTrackRef.current) {
        await replaceTrackOnAllPeers('audio', originalMicTrackRef.current);
      }
    }

    // Restore camera track
    let cameraTrack = localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null;
    if (!cameraTrack && !isVideoOffRef.current && navigator.mediaDevices?.getUserMedia) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
        cameraTrack = camStream.getVideoTracks()[0] || null;
        if (cameraTrack && localStreamRef.current) {
          localStreamRef.current.addTrack(cameraTrack);
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
      } catch {
        // camera unavailable
      }
    }
    if (cameraTrack) {
      cameraTrack.enabled = !isVideoOffRef.current;
      await replaceTrackOnAllPeers('video', cameraTrack);
    }

    isScreenSharingRef.current = false;
    setIsScreenSharing(false);
    getSocketClient().emit('live:media-toggle', {
      sessionId,
      isAudioMuted: isAudioMutedRef.current,
      isVideoOff: isVideoOffRef.current,
      isScreenSharing: false
    });
  }, [sessionId, replaceTrackOnAllPeers]);

  const startScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaWarning('Screen sharing is not supported in this browser.');
      return;
    }

    try {
      let displayStream;
      if (isMobileDevice()) {
        // Mobile browsers throw OverconstrainedError if extra constraints are passed
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      } else {
        try {
          displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: { cursor: 'always' },
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false
            }
          });
        } catch {
          displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        }
      }

      const screenVideoTrack = displayStream.getVideoTracks()[0];
      if (!screenVideoTrack) return;

      screenStreamRef.current = displayStream;
      setScreenStream(displayStream);
      isScreenSharingRef.current = true;
      setIsScreenSharing(true);

      await replaceTrackOnAllPeers('video', screenVideoTrack);

      // Mix microphone + tab/system audio via Web Audio API when screen audio is captured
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
          if (mixedTrack) {
            await replaceTrackOnAllPeers('audio', mixedTrack);
          }
        } catch (mixErr) {
          console.warn('Could not mix tab audio with microphone:', mixErr);
        }
      }

      screenVideoTrack.onended = () => {
        stopScreenShare();
      };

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
  }, [sessionId, replaceTrackOnAllPeers, stopScreenShare]);

  const toggleScreenShare = useCallback(() => {
    if (isScreenSharingRef.current) {
      stopScreenShare();
    } else {
      startScreenShare();
    }
  }, [startScreenShare, stopScreenShare]);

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
      closeAllPeerConnections();
      stopAllLocalMedia();
    }
  }, [sessionId, isHost, authHeaders, closeAllPeerConnections, stopAllLocalMedia]);

  const leaveSession = useCallback(() => {
    getSocketClient().emit('live:leave-room', { sessionId });
    closeAllPeerConnections();
    stopAllLocalMedia();
  }, [sessionId, closeAllPeerConnections, stopAllLocalMedia]);

  return {
    session,
    isHost,
    isLoading,
    error,
    mediaWarning,
    setMediaWarning,
    isEnded,
    isKicked,
    localStream,
    screenStream,
    isAudioMuted,
    isVideoOff,
    isScreenSharing,
    isHandRaised,
    peers,
    chatMessages,
    reactions,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    sendChatMessage,
    sendReaction,
    toggleHand,
    kickParticipant,
    endSession,
    leaveSession
  };
}
