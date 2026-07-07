import { useEffect } from 'react';

// --- The bug this fixes ---
// This hook fades in ".reveal" elements once they scroll into view. It
// worked fine when all content was static (rendered instantly on page
// load). But now that watches/cart/wishlist load asynchronously from
// Supabase, elements often get added to the DOM *after* the initial page
// load — and that's where the old version broke:
//
//   1. A new element (e.g. a cart item) gets added to the DOM the moment
//      Supabase data arrives.
//   2. This hook's MutationObserver notices and calls
//      intersectionObserver.observe(newElement) immediately.
//   3. But the browser hasn't finished laying out that element yet — for
//      one frame, its size/position can read as zero/unstable. The very
//      first IntersectionObserver callback can fire with isIntersecting:
//      false purely because of that timing, even though the element is
//      plainly visible on screen.
//   4. Nothing ever re-checks after that — IntersectionObserver only fires
//      again on an actual scroll/resize event. So the element sits at
//      opacity: 0 (the default .reveal state) until the user scrolls,
//      which forces the browser to recompute and finally reveal it.
//
// The fix: wait one animation frame (requestAnimationFrame) before
// observing newly-added elements, so layout has settled first, AND do an
// immediate manual visibility check as a fallback — so an element that's
// already on screen the moment it appears gets revealed right away,
// without depending on IntersectionObserver's first callback timing at all.

const isElementInViewport = (el: Element): boolean => {
  const rect = el.getBoundingClientRect();
  // "rootMargin: 60px" equivalent — matches the old observer's margin.
  return rect.top < window.innerHeight + 60 && rect.bottom > -60;
};

const revealElement = (el: Element) => {
  el.classList.add('visible');

  if (el.classList.contains('reveal-stagger')) {
    const children = Array.from(el.children);
    children.forEach((child, index) => {
      if (child.classList.contains('reveal')) {
        (child as HTMLElement).style.transitionDelay = `${index * 150}ms`;
        child.classList.add('visible');
      }
    });
  }
};

export const useScrollReveal = () => {
  useEffect(() => {
    const intersectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          revealElement(entry.target);
        }
      });
    }, {
      root: null,
      rootMargin: '60px',
      threshold: 0.05,
    });

    const observeNewElements = () => {
      const elements = document.querySelectorAll('.reveal:not(.visible), .reveal-stagger:not(.visible)');
      elements.forEach(el => {
        // Fallback check: if this element is already on screen right now,
        // reveal it immediately rather than waiting on the observer's
        // first callback (which is exactly what was unreliable for
        // freshly-added, not-yet-laid-out elements).
        if (isElementInViewport(el)) {
          revealElement(el);
        } else {
          intersectionObserver.observe(el);
        }
      });
    };

    observeNewElements();

    // Debounced with requestAnimationFrame: batches rapid-fire DOM changes
    // (e.g. a whole list of cart items arriving in one state update) into a
    // single check per frame, and — critically — waits until the browser
    // has actually painted the new layout before checking positions.
    let rafId: number | null = null;
    const mutationObserver = new MutationObserver(() => {
      if (rafId !== null) return; // a check is already scheduled
      rafId = requestAnimationFrame(() => {
        rafId = null;
        observeNewElements();
      });
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      intersectionObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, []);
};



