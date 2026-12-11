import { computeProximityVoiceGain } from './mpTypes';

export interface VoiceSignalTransport {
  sendOffer(targetId: string, sdp: RTCSessionDescriptionInit): void;
  sendAnswer(targetId: string, sdp: RTCSessionDescriptionInit): void;
  sendIceCandidate(targetId: string, candidate: RTCIceCandidateInit): void;
  sendVoiceState(state: {
    voiceJoined: boolean;
    voiceMuted: boolean;
    voiceSpeaking: boolean;
  }): void;
}

export interface ProximityVoiceStatus {
  supported: boolean;
  joined: boolean;
  muted: boolean;
  pushToTalk: boolean;
  pttHeld: boolean;
  speaking: boolean;
  permissionState: 'prompt' | 'granted' | 'denied' | 'unavailable';
  errorMessage: string | null;
  activePeerCount: number;
}

interface PeerVoiceLink {
  peerId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  gainNode: GainNode | null;
  sourceNode: MediaStreamAudioSourceNode | null;
  remoteStream: MediaStream | null;
  lastGain: number;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class ProximityVoiceController {
  private readonly transport: VoiceSignalTransport;
  private readonly onStatusChange: (status: ProximityVoiceStatus) => void;

  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private localPlayerId: string | null = null;

  private readonly peers = new Map<string, PeerVoiceLink>();
  private readonly blockedPeerIds = new Set<string>();
  private readonly lastDistances = new Map<string, number>();

  private joined = false;
  private muted = false;
  private pushToTalk = false;
  private pttHeld = false;
  private speaking = false;
  private roomVoiceEnabled = true;
  private permissionState: ProximityVoiceStatus['permissionState'] = 'prompt';
  private errorMessage: string | null = null;
  private speakingPollTimer: number | null = null;

  constructor(
    transport: VoiceSignalTransport,
    onStatusChange: (status: ProximityVoiceStatus) => void,
  ) {
    this.transport = transport;
    this.onStatusChange = onStatusChange;
  }

  public isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof RTCPeerConnection !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia)
    );
  }

  public getStatus(): ProximityVoiceStatus {
    return {
      supported: this.isSupported(),
      joined: this.joined,
      muted: this.muted,
      pushToTalk: this.pushToTalk,
      pttHeld: this.pttHeld,
      speaking: this.speaking,
      permissionState: this.permissionState,
      errorMessage: this.errorMessage,
      activePeerCount: this.peers.size,
    };
  }

  public setLocalPlayerId(id: string | null): void {
    this.localPlayerId = id;
  }

  public setRoomVoiceEnabled(enabled: boolean): void {
    this.roomVoiceEnabled = enabled;
    if (!enabled && this.joined) {
      this.leaveVoice('Voice chat disabled by room host.');
    } else {
      this.emitStatus();
    }
  }

  public setBlockedPeerIds(ids: Iterable<string>): void {
    this.blockedPeerIds.clear();
    for (const id of ids) {
      this.blockedPeerIds.add(id);
    }
    this.applyDistances(this.lastDistances);
  }

  public async joinVoice(): Promise<boolean> {
    if (!this.roomVoiceEnabled) {
      this.errorMessage = 'Voice chat is currently disabled in this room.';
      this.emitStatus();
      return false;
    }

    if (!this.isSupported()) {
      this.permissionState = 'unavailable';
      this.errorMessage = 'WebRTC microphone voice is not supported in this browser.';
      this.emitStatus();
      return false;
    }

    try {
      this.errorMessage = null;
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      }
      this.permissionState = 'granted';
      this.joined = true;
      this.setupLocalAnalyser(this.localStream);
      this.syncMicTrackEnabled();
      this.startSpeakingMonitor();
      this.transport.sendVoiceState({
        voiceJoined: true,
        voiceMuted: this.isEffectivelyMuted(),
        voiceSpeaking: false,
      });
      this.emitStatus();
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.permissionState = 'denied';
        this.errorMessage = 'Microphone permission denied. Allow mic access in browser settings.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.permissionState = 'unavailable';
        this.errorMessage = 'No microphone detected on this device.';
      } else {
        this.permissionState = 'unavailable';
        this.errorMessage = 'Unable to initialize microphone audio.';
      }
      this.joined = false;
      this.emitStatus();
      return false;
    }
  }

  public leaveVoice(reason?: string): void {
    this.joined = false;
    this.speaking = false;
    this.pttHeld = false;
    if (reason) this.errorMessage = reason;
    this.stopSpeakingMonitor();

    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }

    this.transport.sendVoiceState({
      voiceJoined: false,
      voiceMuted: true,
      voiceSpeaking: false,
    });
    this.emitStatus();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMicTrackEnabled();
    if (this.joined) {
      this.transport.sendVoiceState({
        voiceJoined: true,
        voiceMuted: this.isEffectivelyMuted(),
        voiceSpeaking: false,
      });
    }
    this.emitStatus();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setPushToTalk(enabled: boolean): void {
    this.pushToTalk = enabled;
    if (!enabled) this.pttHeld = false;
    this.syncMicTrackEnabled();
    if (this.joined) {
      this.transport.sendVoiceState({
        voiceJoined: true,
        voiceMuted: this.isEffectivelyMuted(),
        voiceSpeaking: false,
      });
    }
    this.emitStatus();
  }

  public setPttHeld(held: boolean): void {
    if (!this.pushToTalk || !this.joined) return;
    if (this.pttHeld === held) return;
    this.pttHeld = held;
    this.syncMicTrackEnabled();
    this.transport.sendVoiceState({
      voiceJoined: true,
      voiceMuted: this.isEffectivelyMuted(),
      voiceSpeaking: held,
    });
    this.emitStatus();
  }

  private isEffectivelyMuted(): boolean {
    if (!this.joined || this.muted) return true;
    if (this.pushToTalk && !this.pttHeld) return true;
    return false;
  }

  private syncMicTrackEnabled(): void {
    if (!this.localStream) return;
    const enabled = !this.isEffectivelyMuted();
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = enabled;
    }
    if (!enabled) {
      this.speaking = false;
    }
  }

  private setupLocalAnalyser(stream: MediaStream): void {
    try {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
        }
      }
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    } catch {
      // Optional visual speaking meter; voice still functions without analyser
    }
  }

  private startSpeakingMonitor(): void {
    this.stopSpeakingMonitor();
    this.speakingPollTimer = window.setInterval(() => {
      if (!this.joined || this.isEffectivelyMuted() || !this.analyser || !this.analyserData) {
        if (this.speaking) {
          this.speaking = false;
          this.transport.sendVoiceState({
            voiceJoined: this.joined,
            voiceMuted: this.isEffectivelyMuted(),
            voiceSpeaking: false,
          });
          this.emitStatus();
        }
        return;
      }

      this.analyser.getByteFrequencyData(this.analyserData);
      let sum = 0;
      for (let i = 0; i < this.analyserData.length; i++) {
        sum += this.analyserData[i];
      }
      const avg = sum / this.analyserData.length;
      const nowSpeaking = avg > 14;
      if (nowSpeaking !== this.speaking) {
        this.speaking = nowSpeaking;
        this.transport.sendVoiceState({
          voiceJoined: true,
          voiceMuted: false,
          voiceSpeaking: nowSpeaking,
        });
        this.emitStatus();
      }
    }, 180);
  }

  private stopSpeakingMonitor(): void {
    if (this.speakingPollTimer !== null) {
      window.clearInterval(this.speakingPollTimer);
      this.speakingPollTimer = null;
    }
  }

  public syncVoicePeers(voiceJoinedPeerIds: string[]): void {
    if (!this.joined || !this.localPlayerId || !this.roomVoiceEnabled) return;
    const activeSet = new Set(voiceJoinedPeerIds.filter((id) => id !== this.localPlayerId));

    for (const existingId of Array.from(this.peers.keys())) {
      if (!activeSet.has(existingId)) {
        this.closePeer(existingId);
      }
    }

    for (const peerId of activeSet) {
      if (!this.peers.has(peerId) && this.localPlayerId < peerId) {
        void this.createOfferToPeer(peerId);
      }
    }
    this.emitStatus();
  }

  private ensurePeerConnection(peerId: string): PeerVoiceLink {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.volume = 1;

    const link: PeerVoiceLink = {
      peerId,
      pc,
      audioEl,
      gainNode: null,
      sourceNode: null,
      remoteStream: null,
      lastGain: 1,
    };

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.transport.sendIceCandidate(peerId, ev.candidate.toJSON());
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      link.remoteStream = stream;
      audioEl.srcObject = stream;
      try {
        if (this.audioCtx) {
          audioEl.muted = true; // Output routed through Web Audio GainNode for smooth spatial attenuation
          const src = this.audioCtx.createMediaStreamSource(stream);
          const gain = this.audioCtx.createGain();
          gain.gain.value = link.lastGain;
          src.connect(gain);
          gain.connect(this.audioCtx.destination);
          link.sourceNode = src;
          link.gainNode = gain;
        } else {
          audioEl.muted = false;
          audioEl.volume = link.lastGain;
          void audioEl.play().catch(() => {});
        }
      } catch {
        audioEl.muted = false;
        audioEl.volume = link.lastGain;
        void audioEl.play().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId);
      }
    };

    this.peers.set(peerId, link);
    return link;
  }

  private async createOfferToPeer(peerId: string): Promise<void> {
    try {
      const link = this.ensurePeerConnection(peerId);
      const offer = await link.pc.createOffer();
      await link.pc.setLocalDescription(offer);
      if (link.pc.localDescription) {
        this.transport.sendOffer(peerId, link.pc.localDescription.toJSON());
      }
    } catch {
      this.closePeer(peerId);
    }
  }

  public async handleOffer(fromId: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    if (!this.joined || !this.roomVoiceEnabled) return;
    try {
      const link = this.ensurePeerConnection(fromId);
      await link.pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await link.pc.createAnswer();
      await link.pc.setLocalDescription(answer);
      if (link.pc.localDescription) {
        this.transport.sendAnswer(fromId, link.pc.localDescription.toJSON());
      }
      this.emitStatus();
    } catch {
      this.closePeer(fromId);
    }
  }

  public async handleAnswer(fromId: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    const link = this.peers.get(fromId);
    if (!link) return;
    try {
      await link.pc.setRemoteDescription(new RTCSessionDescription(sdp));
    } catch {
      this.closePeer(fromId);
    }
  }

  public async handleIceCandidate(fromId: string, candidate: RTCIceCandidateInit): Promise<void> {
    const link = this.peers.get(fromId);
    if (!link) return;
    try {
      await link.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore late ICE candidates
    }
  }

  public applyDistances(distances: Map<string, number>): void {
    this.lastDistances.clear();
    for (const [id, d] of distances.entries()) {
      this.lastDistances.set(id, d);
    }
    for (const [peerId, link] of this.peers.entries()) {
      const dist = distances.get(peerId) ?? 999;
      const gainVal = this.blockedPeerIds.has(peerId) ? 0 : computeProximityVoiceGain(dist);
      link.lastGain = gainVal;
      if (link.gainNode && this.audioCtx) {
        link.gainNode.gain.setTargetAtTime(gainVal, this.audioCtx.currentTime, 0.06);
      } else {
        link.audioEl.volume = gainVal;
      }
    }
  }

  private closePeer(peerId: string): void {
    const link = this.peers.get(peerId);
    if (!link) return;
    this.peers.delete(peerId);
    try {
      link.sourceNode?.disconnect();
      link.gainNode?.disconnect();
    } catch {
      // Ignore
    }
    try {
      link.audioEl.srcObject = null;
      link.pc.close();
    } catch {
      // Ignore
    }
  }

  private emitStatus(): void {
    this.onStatusChange(this.getStatus());
  }

  public dispose(): void {
    this.leaveVoice();
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
