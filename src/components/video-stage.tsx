"use client";

import {
  RoomAudioRenderer,
  StartAudio,
  VideoTrack,
  isTrackReference,
  useConnectionState,
  useTrackToggle,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { ConnectionState, Track } from "livekit-client";
import { Expand, Loader2, Lock, Mic, MicOff, PhoneOff, Shrink, Users, Video, VideoOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

interface VideoStageProps {
  onLeave: () => void;
  localLabel?: string;
  /** When false the Leave button is locked (e.g. the partner cannot quit mid-session). */
  canLeave?: boolean;
}

function initialOf(name?: string) {
  return (name?.trim()?.[0] ?? "?").toUpperCase();
}

function Tile({ trackRef, mirror, label, compact }: { trackRef: TrackReferenceOrPlaceholder; mirror?: boolean; label: string; compact?: boolean }) {
  const hasVideo = isTrackReference(trackRef) && !trackRef.publication.isMuted && trackRef.publication.track;
  const name = trackRef.participant.name || trackRef.participant.identity;

  return (
    <div className="stage-tile">
      {hasVideo ? (
        <VideoTrack trackRef={trackRef} className={mirror ? "stage-video mirror" : "stage-video"} />
      ) : (
        <div className="stage-avatar" aria-hidden>
          <span>{initialOf(name)}</span>
        </div>
      )}
      <div className="stage-label"><i />{compact ? label : `${label}${name ? ` · ${name}` : ""}`}</div>
    </div>
  );
}

export function VideoStage({ onLeave, localLabel = "You", canLeave = true }: VideoStageProps) {
  const connection = useConnectionState();
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }]);
  const [swapped, setSwapped] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const mic = useTrackToggle({ source: Track.Source.Microphone });
  const cam = useTrackToggle({ source: Track.Source.Camera });

  const local = tracks.find((track) => track.participant.isLocal);
  const remote = tracks.find((track) => !track.participant.isLocal);

  useEffect(() => {
    function onChange() { setFullscreen(Boolean(document.fullscreenElement)); }
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch { /* fullscreen not supported */ }
  }, []);

  const connecting = connection !== ConnectionState.Connected;
  const main = swapped ? local : remote;
  const pip = swapped ? remote : local;

  return (
    <div className="stage" ref={stageRef}>
      <RoomAudioRenderer />

      <div className="stage-main">
        {main ? (
          <Tile trackRef={main} mirror={main.participant.isLocal} label={main.participant.isLocal ? localLabel : "Partner"} />
        ) : (
          <div className="stage-waiting">
            <div className="stage-pulse"><Users size={26} /></div>
            <strong>Waiting for your partner</strong>
            <span>They will appear here as soon as they join the room.</span>
          </div>
        )}

        {connecting && (
          <div className="stage-status"><Loader2 size={14} className="spin" /> {connection === ConnectionState.Reconnecting ? "Reconnecting" : "Connecting"}…</div>
        )}

        {pip && (
          <button type="button" className="stage-pip" onClick={() => setSwapped((value) => !value)} aria-label="Swap video">
            <Tile compact trackRef={pip} mirror={pip.participant.isLocal} label={pip.participant.isLocal ? localLabel : "Partner"} />
          </button>
        )}

        <StartAudio label="Click to enable audio" className="stage-start-audio" />
      </div>

      <div className="stage-controls" role="toolbar" aria-label="Call controls">
        <button type="button" {...mic.buttonProps} className={`ctl ${mic.enabled ? "" : "off"}`} aria-label={mic.enabled ? "Mute microphone" : "Unmute microphone"} title={mic.enabled ? "Mute" : "Unmute"}>
          {mic.enabled ? <Mic size={20} /> : <MicOff size={20} />}
        </button>
        <button type="button" {...cam.buttonProps} className={`ctl ${cam.enabled ? "" : "off"}`} aria-label={cam.enabled ? "Turn camera off" : "Turn camera on"} title={cam.enabled ? "Camera off" : "Camera on"}>
          {cam.enabled ? <Video size={20} /> : <VideoOff size={20} />}
        </button>
        <button
          type="button"
          className={`ctl leave${canLeave ? "" : " locked"}`}
          onClick={canLeave ? onLeave : undefined}
          disabled={!canLeave}
          aria-label={canLeave ? "Leave session" : "Leaving is locked until the session ends"}
          title={canLeave ? "Leave" : "Locked until the session ends"}
        >
          {canLeave ? <PhoneOff size={20} /> : <Lock size={20} />}
        </button>
        <button type="button" className="ctl" onClick={toggleFullscreen} aria-label="Toggle fullscreen" title="Fullscreen">
          {fullscreen ? <Shrink size={20} /> : <Expand size={20} />}
        </button>
      </div>
    </div>
  );
}
