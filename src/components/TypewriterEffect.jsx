import React, { useState, useEffect, useRef, memo } from 'react';

/**
 * Senior-engineered, flicker-free Typewriter component.
 * - Prevents layout shift using an invisible ghost element reserving the exact footprint of the longest phrase.
 * - Handles typing, pausing, and deleting using a deterministic state machine.
 * - Safe against React 18 StrictMode double-mounting with comprehensive ref-based timer cleanup.
 * - Hardware-accelerated blinking neon cursor.
 */
function TypewriterEffect({
  roles = [
    'MERN Stack Developer',
    'Frontend Engineer',
    'React.js Specialist',
    'UI/UX Craftsman',
  ],
  typeSpeed = 85,
  deleteSpeed = 42,
  pauseEnd = 2000,
  pauseStart = 360,
  className = '',
}) {
  const [roleIndex, setRoleIndex] = useState(0);
  const [displayText, setDisplayText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // Single timeout reference to guarantee zero competing loops or memory leaks
  const timerRef = useRef(null);

  // Identify the longest role for layout reservation
  const longestRole = roles.reduce(
    (longest, role) => (role.length > longest.length ? role : longest),
    ''
  );

  useEffect(() => {
    const currentWord = roles[roleIndex];

    // Clear any pending timeout on state change or unmount
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    if (isPaused) {
      if (!isDeleting) {
        // Paused at full text completion — let user read comfortably
        timerRef.current = setTimeout(() => {
          setIsPaused(false);
          setIsDeleting(true);
        }, pauseEnd);
      } else {
        // Paused at empty text before typing next phrase
        timerRef.current = setTimeout(() => {
          setIsPaused(false);
          setIsDeleting(false);
          setRoleIndex((prev) => (prev + 1) % roles.length);
        }, pauseStart);
      }

      return () => {
        if (timerRef.current) clearTimeout(timerRef.current);
      };
    }

    // Active typing or deleting phase
    if (!isDeleting) {
      if (displayText.length < currentWord.length) {
        timerRef.current = setTimeout(() => {
          setDisplayText(currentWord.slice(0, displayText.length + 1));
        }, typeSpeed);
      } else {
        // Just reached the end of the current word
        setIsPaused(true);
      }
    } else {
      if (displayText.length > 0) {
        timerRef.current = setTimeout(() => {
          setDisplayText(currentWord.slice(0, displayText.length - 1));
        }, deleteSpeed);
      } else {
        // Just finished deleting the current word
        setIsPaused(true);
      }
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [
    displayText,
    isDeleting,
    isPaused,
    roleIndex,
    roles,
    typeSpeed,
    deleteSpeed,
    pauseEnd,
    pauseStart,
  ]);

  return (
    <span
      className={`relative inline-flex max-w-full items-center align-baseline ${className}`}
      aria-label={`Role: ${roles[roleIndex]}`}
    >
      {/* 
        Ghost Reservation Element:
        Renders the longest role with visibility: hidden to reserve the exact layout width
        and height. This completely eliminates horizontal and vertical layout shift (CLS).
      */}
      <span
        aria-hidden="true"
        className="invisible pointer-events-none select-none font-mono opacity-0 whitespace-nowrap"
      >
        {longestRole}
      </span>

      {/* Visible Typing Content anchored to the container */}
      <span
        className="absolute left-0 top-0 bottom-0 flex items-center font-mono text-cyan-300 whitespace-nowrap"
        aria-live="polite"
      >
        <span>{displayText}</span>
        {/* Crisp Glowing Neon Blinking Cursor */}
        <span
          className="inline-block w-[3px] h-[1.15em] ml-1 bg-cyan-400 rounded-full shadow-[0_0_10px_#22d3ee] align-middle animate-typewriter-cursor"
          aria-hidden="true"
        />
      </span>
    </span>
  );
}

export default memo(TypewriterEffect);
