import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getTimeGreeting } from '../../utils/date';

interface OpeningSequenceProps {
  userName?: string;
  onBeforeExit?: () => void;
  onComplete: () => void;
}

const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const OpeningSequence: React.FC<OpeningSequenceProps> = ({
  userName = 'Yahia',
  onBeforeExit,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<'draw' | 'glow' | 'greet' | 'exit'>('draw');
  const greeting = `${getTimeGreeting()}, ${(userName || 'Yahia').trim() || 'Yahia'}.`;

  const onBeforeExitRef = useRef(onBeforeExit);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onBeforeExitRef.current = onBeforeExit;
    onCompleteRef.current = onComplete;
  }, [onBeforeExit, onComplete]);

  useEffect(() => {
    const timers: number[] = [];

    if (prefersReducedMotion) {
      setPhase('greet');
      timers.push(
        window.setTimeout(() => {
          onBeforeExitRef.current?.();
          setPhase('exit');
        }, 1250)
      );
      timers.push(window.setTimeout(() => onCompleteRef.current(), 1650));
      return () => timers.forEach(window.clearTimeout);
    }

    // 1.50s: Complete NEXUS wordmark subtle luminous glow & finish
    timers.push(window.setTimeout(() => setPhase('glow'), 1500));
    // 1.92s: Smooth transition into personalized greeting
    timers.push(window.setTimeout(() => setPhase('greet'), 1920));
    // 3.45s: Ensure Overview is active and fade out cleanly (~3.95s total)
    timers.push(
      window.setTimeout(() => {
        onBeforeExitRef.current?.();
        setPhase('exit');
      }, 3450)
    );
    timers.push(window.setTimeout(() => onCompleteRef.current(), 3950));

    return () => timers.forEach(window.clearTimeout);
  }, [prefersReducedMotion]);

  const handleSkip = () => {
    onBeforeExitRef.current?.();
    setPhase('exit');
    window.setTimeout(() => onCompleteRef.current(), 260);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkip();
    };
    const onBack = (e: Event) => {
      e.preventDefault();
      handleSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('nexus:back', onBack);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('nexus:back', onBack);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isGreetingVisible = phase === 'greet' || phase === 'exit';
  const isGlowActive = phase === 'glow' || isGreetingVisible;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={`NEXUS. ${greeting} Ready to make today count?`}
      initial={{ opacity: 1 }}
      animate={
        phase === 'exit'
          ? { opacity: 0, scale: 1.015 }
          : { opacity: 1, scale: 1 }
      }
      transition={{ duration: prefersReducedMotion ? 0.35 : 0.5, ease: EASE_EDITORIAL }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none px-6"
      style={{
        backgroundColor: '#421121',
        paddingTop: 'var(--nexus-safe-top)',
        paddingBottom: 'var(--nexus-safe-bottom)',
      }}
    >
      {/* Subtle architectural radial lighting in deep burgundy + warm champagne undertone */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        initial={{ opacity: 0.25 }}
        animate={{ opacity: isGlowActive ? 0.9 : 0.65 }}
        transition={{ duration: 1.2, ease: EASE_EDITORIAL }}
        style={{
          background:
            'radial-gradient(circle at 50% 46%, rgba(139, 64, 82, 0.38) 0%, rgba(100, 31, 53, 0.22) 38%, rgba(41, 9, 20, 0.85) 100%)',
        }}
      />

      {/* Center Stage Container */}
      <div className="relative z-10 w-full max-w-2xl flex flex-col items-center text-center">
        {/* Sweeping initial champagne light stroke across viewport */}
        {!prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 w-[min(92vw,720px)]"
            initial={{ opacity: 0 }}
            animate={{
              opacity: isGreetingVisible ? 0 : [0, 1, 0.85, 0],
            }}
            transition={{
              duration: 1.65,
              times: [0, 0.14, 0.65, 1],
              ease: EASE_EDITORIAL,
            }}
          >
            <svg viewBox="0 0 720 8" className="w-full h-2 overflow-visible" fill="none">
              <defs>
                <linearGradient id="nexus-sweep-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#E9D9C7" stopOpacity="0" />
                  <stop offset="35%" stopColor="#E9D9C7" stopOpacity="0.85" />
                  <stop offset="50%" stopColor="#FFFDF9" stopOpacity="1" />
                  <stop offset="65%" stopColor="#E9D9C7" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#E9D9C7" stopOpacity="0" />
                </linearGradient>
              </defs>
              <motion.path
                d="M 10 4 L 710 4"
                stroke="url(#nexus-sweep-grad)"
                strokeWidth="1.35"
                strokeLinecap="round"
                initial={{ pathLength: 0, pathOffset: 0 }}
                animate={{ pathLength: [0, 0.48, 0.22], pathOffset: [0, 0.26, 0.78] }}
                transition={{ duration: 0.78, ease: EASE_EDITORIAL }}
              />
            </svg>
          </motion.div>
        )}

        {/* Wordmark Stage */}
        <motion.div
          className="relative flex flex-col items-center"
          animate={
            isGreetingVisible
              ? { y: prefersReducedMotion ? 0 : -14, scale: prefersReducedMotion ? 1 : 0.76 }
              : { y: 0, scale: 1 }
          }
          transition={{ duration: 0.65, ease: EASE_EDITORIAL }}
        >
          {/* Luminous Champagne Halo appearing after wordmark completes */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-10 -inset-y-6 rounded-full"
            initial={{ opacity: 0, scale: 0.86 }}
            animate={
              isGlowActive
                ? {
                    opacity: prefersReducedMotion ? 0.18 : [0, 0.42, 0.2],
                    scale: prefersReducedMotion ? 1 : [0.88, 1.06, 1],
                  }
                : { opacity: 0, scale: 0.86 }
            }
            transition={{ duration: 0.9, ease: EASE_EDITORIAL }}
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(233, 217, 199, 0.34) 0%, rgba(183, 123, 128, 0.14) 45%, rgba(66, 17, 33, 0) 74%)',
            }}
          />

          {/* Custom Geometric Vector Wordmark: N - E - X - U - S drawn stroke by stroke */}
          <svg
            viewBox="0 0 512 118"
            className="w-[260px] sm:w-[340px] md:w-[400px] h-auto overflow-visible"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="nexus-champagne-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FFFDF9" stopOpacity="0" />
                <stop offset="45%" stopColor="#FFFDF9" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#E9D9C7" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFDF9" stopOpacity="0" />
              </linearGradient>
              <filter id="nexus-soft-glow" x="-15%" y="-25%" width="130%" height="150%">
                <feGaussianBlur stdDeviation="3.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Primary Architectural Letter Strokes */}
            <g
              stroke="#FFFDF9"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={isGlowActive ? 'url(#nexus-soft-glow)' : undefined}
            >
              {/* N */}
              <motion.path
                d="M 36 92 L 36 26 L 88 92 L 88 26"
                initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: { delay: 0.32, duration: 0.38, ease: EASE_EDITORIAL },
                  opacity: { delay: 0.3, duration: 0.12 },
                }}
              />

              {/* E */}
              <motion.path
                d="M 182 26 L 132 26 L 132 92 L 182 92"
                initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: { delay: 0.54, duration: 0.36, ease: EASE_EDITORIAL },
                  opacity: { delay: 0.52, duration: 0.12 },
                }}
              />
              <motion.path
                d="M 132 59 L 172 59"
                initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: { delay: 0.72, duration: 0.2, ease: EASE_EDITORIAL },
                  opacity: { delay: 0.7, duration: 0.1 },
                }}
              />

              {/* X */}
              <motion.path
                d="M 224 26 L 280 92"
                initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: { delay: 0.78, duration: 0.3, ease: EASE_EDITORIAL },
                  opacity: { delay: 0.76, duration: 0.1 },
                }}
              />
              <motion.path
                d="M 280 26 L 224 92"
                initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: { delay: 0.9, duration: 0.3, ease: EASE_EDITORIAL },
                  opacity: { delay: 0.88, duration: 0.1 },
                }}
              />

              {/* U */}
              <motion.path
                d="M 322 26 L 322 66 C 322 83 335 93 351 93 C 367 93 380 83 380 66 L 380 26"
                initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: { delay: 1.0, duration: 0.36, ease: EASE_EDITORIAL },
                  opacity: { delay: 0.98, duration: 0.12 },
                }}
              />

              {/* S */}
              <motion.path
                d="M 476 37 C 471 28 460 25 447 25 C 431 25 422 33 422 43 C 422 54 434 57 451 60 C 468 63 478 68 478 79 C 478 89 467 94 449 94 C 434 94 423 90 418 82"
                initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: { delay: 1.18, duration: 0.38, ease: EASE_EDITORIAL },
                  opacity: { delay: 1.16, duration: 0.12 },
                }}
              />
            </g>

            {/* Subtle Nexus emblem convergence node at center of X */}
            <motion.circle
              cx="252"
              cy="59"
              r="5.2"
              fill="#421121"
              stroke="#E9D9C7"
              strokeWidth="2.4"
              initial={{ scale: prefersReducedMotion ? 1 : 0, opacity: prefersReducedMotion ? 1 : 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 1.42, duration: 0.28, ease: EASE_EDITORIAL }}
              style={{ transformOrigin: '252px 59px' }}
            />

            {/* Champagne luminous finishing glint trace once full word completes */}
            {!prefersReducedMotion && (
              <motion.g
                stroke="url(#nexus-champagne-sheen)"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ opacity: 0 }}
                animate={
                  phase === 'glow'
                    ? { opacity: [0, 0.9, 0] }
                    : { opacity: 0 }
                }
                transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
              >
                <path d="M 36 92 L 36 26 L 88 92 L 88 26" />
                <path d="M 182 26 L 132 26 L 132 92 L 182 92" />
                <path d="M 132 59 L 172 59" />
                <path d="M 224 26 L 280 92" />
                <path d="M 280 26 L 224 92" />
                <path d="M 322 26 L 322 66 C 322 83 335 93 351 93 C 367 93 380 83 380 66 L 380 26" />
                <path d="M 476 37 C 471 28 460 25 447 25 C 431 25 422 33 422 43 C 422 54 434 57 451 60 C 468 63 478 68 478 79 C 478 89 467 94 449 94 C 434 94 423 90 418 82" />
              </motion.g>
            )}
          </svg>

          {/* Subtle champagne architectural divider line */}
          <motion.div
            aria-hidden="true"
            className="mt-3 h-px bg-gradient-to-r from-transparent via-[#E9D9C7]/60 to-transparent"
            initial={{ width: prefersReducedMotion ? 160 : 0, opacity: prefersReducedMotion ? 0.55 : 0 }}
            animate={
              isGreetingVisible
                ? { width: 180, opacity: 0.45 }
                : isGlowActive
                  ? { width: 120, opacity: 0.6 }
                  : { width: 0, opacity: 0 }
            }
            transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
          />
        </motion.div>

        {/* Personalized Greeting Stage */}
        <motion.div
          className="mt-4 min-h-[92px] flex flex-col items-center justify-start"
          initial={{ opacity: prefersReducedMotion ? 1 : 0 }}
          animate={{ opacity: isGreetingVisible ? 1 : 0 }}
          transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
        >
          <div className="overflow-hidden py-1">
            <motion.h1
              className="text-2xl sm:text-3xl md:text-4xl font-medium tracking-[-0.015em] text-[#FFFDF9]"
              initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
              animate={
                isGreetingVisible
                  ? { opacity: 1, y: 0 }
                  : { opacity: prefersReducedMotion ? 1 : 0, y: prefersReducedMotion ? 0 : 20 }
              }
              transition={{ duration: 0.52, ease: EASE_EDITORIAL }}
            >
              {greeting}
            </motion.h1>
          </div>

          <div className="overflow-hidden mt-2">
            <motion.p
              className="text-sm sm:text-base font-normal tracking-[0.02em] text-[#E9D9C7]/90"
              initial={prefersReducedMotion ? { opacity: 0.9, y: 0 } : { opacity: 0, y: 12 }}
              animate={
                isGreetingVisible
                  ? { opacity: 0.92, y: 0 }
                  : { opacity: prefersReducedMotion ? 0.9 : 0, y: prefersReducedMotion ? 0 : 12 }
              }
              transition={{
                delay: prefersReducedMotion ? 0 : 0.24,
                duration: 0.48,
                ease: EASE_EDITORIAL,
              }}
            >
              Ready to make today count?
            </motion.p>
          </div>
        </motion.div>
      </div>

      {/* Unobtrusive Skip Action */}
      <motion.button
        type="button"
        onClick={handleSkip}
        initial={{ opacity: 0 }}
        animate={{ opacity: phase === 'exit' ? 0 : 0.65 }}
        whileHover={{ opacity: 1 }}
        transition={{ delay: prefersReducedMotion ? 0 : 0.65, duration: 0.3 }}
        className="absolute bottom-8 px-4 py-2 text-xs font-medium tracking-wide text-[#E9D9C7] hover:text-[#FFFDF9] focus-visible:outline-2 focus-visible:outline-[#E9D9C7] rounded-lg transition-colors"
        style={{ marginBottom: 'var(--nexus-safe-bottom)' }}
      >
        Skip
      </motion.button>
    </motion.div>
  );
};
