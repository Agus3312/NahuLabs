/**
 * Nahu Labs — Premium Final
 *
 * Every animation feels intentional and expensive.
 * Zero dependencies. Intersection Observer for scroll reveals,
 * hero entrance cascade, counter animations, scroll indicator.
 *
 * Inspired by Linear.app, Stripe.com, Vercel.com.
 * All animations respect prefers-reduced-motion.
 */
(function () {
  'use strict';

  // ============================================================
  // REDUCED MOTION CHECK
  // ============================================================
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ============================================================
  // DOM REFERENCES
  // ============================================================
  var siteHeader = document.querySelector('.site-header');
  var mobileMenuToggle = document.querySelector('.mobile-menu-toggle');
  var mobileMenuOverlay = document.querySelector('.mobile-menu-overlay');
  var mobileNavLinks = document.querySelectorAll('.mobile-nav a');

  // ============================================================
  // HEADER HEIGHT (dynamic fallback)
  // ============================================================
  var HEADER_HEIGHT = siteHeader ? siteHeader.offsetHeight : 72;

  // ============================================================
  // MOBILE MENU
  // ============================================================
  if (mobileMenuToggle && mobileMenuOverlay) {
    function openMenu() {
      mobileMenuToggle.classList.add('active');
      mobileMenuToggle.setAttribute('aria-expanded', 'true');
      mobileMenuOverlay.classList.add('active');
      mobileMenuOverlay.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }

    function closeMenu() {
      mobileMenuToggle.classList.remove('active');
      mobileMenuToggle.setAttribute('aria-expanded', 'false');
      mobileMenuOverlay.classList.remove('active');
      mobileMenuOverlay.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    function toggleMenu() {
      if (mobileMenuOverlay.classList.contains('active')) {
        closeMenu();
      } else {
        openMenu();
      }
    }

    mobileMenuToggle.addEventListener('click', toggleMenu);

    mobileNavLinks.forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && mobileMenuOverlay.classList.contains('active')) {
        closeMenu();
        mobileMenuToggle.focus();
      }
    });
  }

  // ============================================================
  // SMOOTH SCROLL FOR ANCHOR LINKS
  // ============================================================
  function smoothScrollTo(target) {
    if (!target) return;

    var targetPosition = target.getBoundingClientRect().top + window.pageYOffset;
    var offsetPosition = targetPosition - HEADER_HEIGHT - 24;

    window.scrollTo({
      top: offsetPosition,
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    });
  }

  function handleAnchorClick(event) {
    var link = event.currentTarget;
    var href = link.getAttribute('href');

    if (!href || href === '#' || !href.startsWith('#')) return;

    var targetId = href.substring(1);
    var target = document.getElementById(targetId);

    if (target) {
      event.preventDefault();
      smoothScrollTo(target);

      if (history.pushState) {
        history.pushState(null, null, href);
      }
    }
  }

  var allHashLinks = document.querySelectorAll('a[href^="#"]');
  allHashLinks.forEach(function (link) {
    link.addEventListener('click', handleAnchorClick);
  });

  // ============================================================
  // HEADER SCROLL BEHAVIOR
  // Transparent → blurred background on scroll.
  // ============================================================
  if (siteHeader) {
    var headerTicking = false;

    window.addEventListener('scroll', function () {
      if (!headerTicking) {
        window.requestAnimationFrame(function () {
          if (window.pageYOffset > 30) {
            siteHeader.classList.add('scrolled');
          } else {
            siteHeader.classList.remove('scrolled');
          }
          headerTicking = false;
        });
        headerTicking = true;
      }
    });
  }

  // ============================================================
  // ACTIVE NAV LINK HIGHLIGHT ON SCROLL
  // ============================================================
  (function () {
    var sections = document.querySelectorAll('section[id]');
    var navLinks = document.querySelectorAll('.main-nav a[href^="#"]');

    if (!sections.length || !navLinks.length) return;

    var navTicking = false;

    function updateActiveNavLink() {
      var scrollPosition = window.pageYOffset + HEADER_HEIGHT + 120;
      var currentSection = null;

      sections.forEach(function (section) {
        var sectionTop = section.offsetTop;
        var sectionBottom = sectionTop + section.offsetHeight;

        if (scrollPosition >= sectionTop && scrollPosition < sectionBottom) {
          currentSection = section;
        }
      });

      navLinks.forEach(function (link) {
        link.classList.remove('nav-active');
      });

      if (currentSection) {
        var currentId = currentSection.getAttribute('id');
        navLinks.forEach(function (link) {
          if (link.getAttribute('href') === '#' + currentId) {
            link.classList.add('nav-active');
          }
        });
      }
    }

    window.addEventListener('scroll', function () {
      if (!navTicking) {
        window.requestAnimationFrame(function () {
          updateActiveNavLink();
          navTicking = false;
        });
        navTicking = true;
      }
    });

    updateActiveNavLink();
  })();

  // ============================================================
  // ANIMATIONS — Skip if user prefers reduced motion
  // ============================================================
  if (prefersReducedMotion) {
    // Immediately show all reveal elements
    document.querySelectorAll('.reveal').forEach(function (el) {
      el.classList.add('visible');
    });

    // Immediately show all hero entrance elements
    document.querySelectorAll('.hero-entrance').forEach(function (el) {
      el.classList.add('entrance-active');
    });

    // Immediately show section dividers
    document.querySelectorAll('.section-divider').forEach(function (el) {
      el.classList.add('visible');
    });

    // No further animation init needed
    return;
  }

  // ============================================================
  // HERO ENTRANCE CASCADE
  // Elements stagger in: label → title → subtitle → body → buttons
  // ============================================================
  function initHeroEntrance() {
    var heroElements = document.querySelectorAll('.hero-entrance');

    if (!heroElements.length) return;

    heroElements.forEach(function (el, index) {
      el.style.setProperty('--entrance-index', index);
    });

    // Brief delay to let the page settle, then cascade entrance
    setTimeout(function () {
      heroElements.forEach(function (el) {
        el.classList.add('entrance-active');
      });
    }, 120);
  }

  // ============================================================
  // SCROLL REVEAL — Intersection Observer
  // Individual elements + stagger containers.
  // ============================================================
  function initScrollReveal() {
    var allRevealEls = document.querySelectorAll('.reveal');
    var staggerContainers = document.querySelectorAll('[data-stagger]');

    // Build a Set of elements inside stagger containers
    var staggerEls = new Set();
    staggerContainers.forEach(function (container) {
      container.querySelectorAll('.reveal').forEach(function (el) {
        staggerEls.add(el);
      });
    });

    // Observer for individual reveal elements (not inside stagger containers)
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.12,
      rootMargin: '0px 0px -50px 0px'
    });

    // Observe individual elements
    allRevealEls.forEach(function (el) {
      if (!staggerEls.has(el)) {
        revealObserver.observe(el);
      }
    });

    // Observer for stagger containers
    staggerContainers.forEach(function (container) {
      var items = container.querySelectorAll('.reveal');

      if (!items.length) return;

      var staggerObserver = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) {
          items.forEach(function (item, index) {
            item.style.setProperty('--stagger-index', index);
            // Force a layout recalculation so the transition picks up the delay
            requestAnimationFrame(function () {
              item.classList.add('visible');
            });
          });
          staggerObserver.unobserve(container);
        }
      }, {
        threshold: 0.08,
        rootMargin: '0px 0px -40px 0px'
      });

      staggerObserver.observe(container);
    });
  }

  // ============================================================
  // COUNTER ANIMATION
  // Animate metric numbers when they scroll into view.
  // Uses easeOutCubic easing over the specified duration.
  // ============================================================
  function initCounterAnimation() {
    var counterEls = document.querySelectorAll('.metric-counter');

    if (!counterEls.length) return;

    function easeOutCubic(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    function animateCounter(el) {
      var target = parseFloat(el.getAttribute('data-counter'));
      var duration = parseInt(el.getAttribute('data-counter-duration') || '1500', 10);
      var decimals = el.getAttribute('data-counter-decimals');
      var suffix = el.getAttribute('data-counter-suffix') || '';
      var startTime = null;
      var startValue = 0;

      function updateCounter(timestamp) {
        if (!startTime) startTime = timestamp;
        var elapsed = timestamp - startTime;
        var progress = Math.min(elapsed / duration, 1);
        var easedProgress = easeOutCubic(progress);
        var currentValue = startValue + (target - startValue) * easedProgress;

        var displayValue;
        if (decimals !== null) {
          displayValue = currentValue.toFixed(parseInt(decimals, 10));
        } else {
          displayValue = Math.round(currentValue).toString();
        }

        // Replace commas with periods for Spanish locale consistency
        el.textContent = displayValue + suffix;

        if (progress < 1) {
          requestAnimationFrame(updateCounter);
        }
      }

      requestAnimationFrame(updateCounter);
    }

    var counterObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          counterObserver.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.4
    });

    counterEls.forEach(function (el) {
      counterObserver.observe(el);
    });
  }

  // ============================================================
  // SECTION DIVIDER ANIMATION
  // Gold gradient lines animate scaleX when they enter viewport.
  // ============================================================
  function initSectionDividers() {
    var dividers = document.querySelectorAll('.section-divider');

    if (!dividers.length) return;

    var dividerObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          // Slight delay so the line draws after section header reveals
          setTimeout(function () {
            entry.target.classList.add('visible');
          }, 400);
          dividerObserver.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.3
    });

    dividers.forEach(function (divider) {
      dividerObserver.observe(divider);
    });
  }

  // ============================================================
  // SCROLL INDICATOR FADE-OUT
  // Animated chevron fades after scrolling past hero.
  // ============================================================
  function initScrollIndicator() {
    var scrollIndicator = document.querySelector('.scroll-indicator');

    if (!scrollIndicator) return;

    var hidden = false;

    window.addEventListener('scroll', function () {
      if (!hidden && window.pageYOffset > 100) {
        scrollIndicator.style.opacity = '0';
        scrollIndicator.style.transition = 'opacity 0.5s ease, animation 0.3s ease';
        scrollIndicator.style.animationPlayState = 'paused';
        hidden = true;
      } else if (hidden && window.pageYOffset <= 80) {
        scrollIndicator.style.opacity = '0.4';
        scrollIndicator.style.animationPlayState = 'running';
        hidden = false;
      }
    });
  }

  // ============================================================
  // PROJECT CARD MOUSE TRACKING GLOW
  // Subtle radial gradient follows cursor on hover for premium feel.
  // ============================================================
  function initCardGlow() {
    var cards = document.querySelectorAll('.project-card');

    if (!cards.length) return;

    cards.forEach(function (card) {
      card.addEventListener('mousemove', function (event) {
        var rect = card.getBoundingClientRect();
        var x = ((event.clientX - rect.left) / rect.width) * 100;
        var y = ((event.clientY - rect.top) / rect.height) * 100;
        card.style.setProperty('--mouse-x', x + '%');
        card.style.setProperty('--mouse-y', y + '%');
      });
    });
  }

  // ============================================================
  // INIT ALL ANIMATIONS
  // ============================================================
  initHeroEntrance();

  // Delay scroll reveal slightly so hero entrance completes first
  setTimeout(function () {
    initScrollReveal();
    initSectionDividers();
  }, 300);

  initCounterAnimation();
  initScrollIndicator();
  initCardGlow();

})();
