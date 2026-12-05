import { useCallback, useEffect, useRef, useState } from "react";
import type { SlideAudio } from "../types/wrapped";

export function useAudioPreview(activeAudio: SlideAudio | null, paused: boolean) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const clearFade = () => {
    if (fadeTimerRef.current !== null) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  };

  const fadeToVolume = useCallback((targetVol: number, onDone?: () => void) => {
    const el = audioRef.current;
    if (!el) return;
    clearFade();
    const step = (targetVol - el.volume) / 8;
    let ticks = 0;
    fadeTimerRef.current = window.setInterval(() => {
      ticks += 1;
      if (!audioRef.current) {
        clearFade();
        return;
      }
      const next = Math.max(0, Math.min(1, el.volume + step));
      el.volume = next;
      if (ticks >= 8 || Math.abs(el.volume - targetVol) < 0.02) {
        el.volume = targetVol;
        clearFade();
        onDone?.();
      }
    }, 35);
  }, []);

  const unlockAndPlay = useCallback(() => {
    setUnlocked(true);
    setMuted(false);
    const el = audioRef.current;
    if (el && activeAudio?.preview_url) {
      if (el.src !== activeAudio.preview_url) {
        el.src = activeAudio.preview_url;
      }
      el.volume = 0.05;
      el.play()
        .then(() => {
          setIsPlaying(true);
          fadeToVolume(0.65);
        })
        .catch(() => {
          setIsPlaying(false);
        });
    }
  }, [activeAudio, fadeToVolume]);

  const toggleMute = useCallback(() => {
    if (!unlocked) {
      unlockAndPlay();
      return;
    }
    setMuted((prev) => {
      const next = !prev;
      const el = audioRef.current;
      if (el) {
        if (next) {
          fadeToVolume(0, () => {
            el.pause();
            setIsPlaying(false);
          });
        } else if (!paused && activeAudio?.preview_url) {
          el.volume = 0.05;
          el.play()
            .then(() => {
              setIsPlaying(true);
              fadeToVolume(0.65);
            })
            .catch(() => setIsPlaying(false));
        }
      }
      return next;
    });
  }, [unlocked, paused, activeAudio, fadeToVolume, unlockAndPlay]);

  // Switch track smoothly when slide changes
  useEffect(() => {
    if (!audioRef.current) {
      const el = new Audio();
      el.loop = true;
      el.preload = "none";
      audioRef.current = el;
    }
    const el = audioRef.current;

    if (!activeAudio?.preview_url) {
      el.pause();
      setIsPlaying(false);
      return;
    }

    if (el.src !== activeAudio.preview_url) {
      el.src = activeAudio.preview_url;
    }

    if (!unlocked || muted || paused) {
      el.pause();
      setIsPlaying(false);
      return;
    }

    el.volume = 0.04;
    el.play()
      .then(() => {
        setIsPlaying(true);
        fadeToVolume(0.65);
      })
      .catch(() => {
        setIsPlaying(false);
      });
  }, [activeAudio?.preview_url, unlocked, muted, paused, fadeToVolume]);

  useEffect(() => {
    return () => {
      clearFade();
      audioRef.current?.pause();
    };
  }, []);

  return { unlocked, muted, isPlaying, unlockAndPlay, toggleMute };
}
