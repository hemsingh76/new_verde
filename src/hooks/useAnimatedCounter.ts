import { useEffect, useState, useCallback } from 'react';

export const useAnimatedCounter = (end: number, duration: number = 2000) => {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => {
    setElement(node);
  }, []);

  useEffect(() => {
    if (!element) return;

    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = timestamp - startTime;
      const percentage = Math.min(progress / duration, 1);

      // easeOutExpo
      const easePercentage = percentage === 1 ? 1 : 1 - Math.pow(2, -10 * percentage);

      const currentCount = Math.floor(end * easePercentage);
      element.textContent = currentCount.toString();

      if (percentage < 1) {
        requestAnimationFrame(animate);
      } else {
        element.textContent = end.toString();
      }
    };

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        startTime = null;
        requestAnimationFrame(animate);
      }
    }, { threshold: 0 });

    const timeoutId = setTimeout(() => observer.observe(element), 300);

    return () => {
      clearTimeout(timeoutId);
      observer.unobserve(element);
    };
  }, [element, end, duration]);

  return ref;
};
