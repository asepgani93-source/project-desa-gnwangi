/* ========================================
   DESA GUNUNGWANGI - JavaScript
   Interaktivitas & Animasi
   ======================================== */

document.addEventListener('DOMContentLoaded', function () {

  // ============================================
  // 0. Dark Mode Toggle (Color-Scheme Standard)
  // ============================================
  const themeToggleBtn = document.getElementById('themeToggle');
  const colorMeta = document.querySelector('meta[name="color-scheme"]');
  const darkMql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function applyThemeUI(scheme) {
    if (colorMeta) colorMeta.content = scheme || 'light dark';
    if (scheme === 'light' || scheme === 'dark') {
      document.documentElement.setAttribute('data-theme', scheme);
    } else {
      const osDark = darkMql ? darkMql.matches : false;
      document.documentElement.setAttribute('data-theme', osDark ? 'dark' : 'light');
    }
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (themeToggleBtn) {
      themeToggleBtn.innerHTML = isDark ? '<i class="ti ti-sun icon"></i>' : '<i class="ti ti-moon icon"></i>';
      const label = isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap';
      themeToggleBtn.setAttribute('aria-label', label);
      themeToggleBtn.setAttribute('title', label);
    }
  }

  let savedTheme = null;
  try { savedTheme = localStorage.getItem('theme'); } catch (_) {}
  applyThemeUI(savedTheme);

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', function () {
      const currentlyDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const targetTheme = currentlyDark ? 'light' : 'dark';
      const osScheme = darkMql && darkMql.matches ? 'dark' : 'light';
      try {
        if (targetTheme === osScheme) {
          localStorage.removeItem('theme');
          applyThemeUI(null);
        } else {
          localStorage.setItem('theme', targetTheme);
          applyThemeUI(targetTheme);
        }
      } catch (_) {
        applyThemeUI(targetTheme);
      }
    });
  }

  if (darkMql && typeof darkMql.addEventListener === 'function') {
    darkMql.addEventListener('change', function () {
      let currentStored = null;
      try { currentStored = localStorage.getItem('theme'); } catch (_) {}
      if (!currentStored) applyThemeUI(null);
    });
  }

  window.addEventListener('storage', function (e) {
    if (e.key === 'theme') applyThemeUI(e.newValue);
  });

  // ============================================
  // 1. Mobile Menu Drawer
  // ============================================
  const menuBtn = document.getElementById('mobileMenuBtn');
  const drawer = document.getElementById('mobileDrawer');
  const overlay = document.getElementById('mobileOverlay');
  const closeBtn = document.getElementById('mobileCloseBtn');

  function openDrawer() {
    drawer.classList.add('active');
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    drawer.classList.remove('active');
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  if (menuBtn) menuBtn.addEventListener('click', openDrawer);
  if (overlay) overlay.addEventListener('click', closeDrawer);
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);

  // Mobile nav accordion
  document.querySelectorAll('.mobile-nav-link[data-toggle]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      e.preventDefault();
      const target = document.getElementById(this.dataset.toggle);
      if (target) {
        target.classList.toggle('active');
        const chevron = this.querySelector('.chevron');
        if (chevron) {
          chevron.style.transform = target.classList.contains('active')
            ? 'rotate(180deg)'
            : 'rotate(0deg)';
        }
      }
    });
  });

  // ============================================
  // 2. Sticky Navbar & Scroll-to-Top (Passive RAF)
  // ============================================
  const navbar = document.querySelector('.navbar');
  const scrollTopBtn = document.getElementById('scrollTop');
  let scrollTicking = false;

  function syncScrollUI() {
    const y = window.scrollY;
    if (navbar) navbar.classList.toggle('scrolled', y > 50);
    if (scrollTopBtn) scrollTopBtn.classList.toggle('visible', y > 400);
    scrollTicking = false;
  }

  if (navbar || scrollTopBtn) {
    window.addEventListener('scroll', function () {
      if (!scrollTicking) {
        scrollTicking = true;
        window.requestAnimationFrame(syncScrollUI);
      }
    }, { passive: true });
    syncScrollUI();
  }

  // ============================================
  // 3. Image Slider
  // ============================================
  const sliderTrack = document.querySelector('.slider-track');
  const slides = document.querySelectorAll('.slider-slide');
  const dots = document.querySelectorAll('.slider-dot');
  const prevBtn = document.querySelector('.slider-arrow.prev');
  const nextBtn = document.querySelector('.slider-arrow.next');
  let currentSlide = 0;
  let slideInterval = null;

  function goToSlide(index) {
    if (slides.length === 0) return;
    currentSlide = (index + slides.length) % slides.length;
    if (sliderTrack) {
      sliderTrack.style.transform = 'translateX(-' + (currentSlide * 100) + '%)';
    }
    dots.forEach(function (dot, i) {
      dot.classList.toggle('active', i === currentSlide);
    });
  }

  function nextSlide() {
    goToSlide(currentSlide + 1);
  }

  function prevSlide() {
    goToSlide(currentSlide - 1);
  }

  function startAutoSlide() {
    if (slideInterval || slides.length === 0 || document.hidden) return;
    slideInterval = setInterval(nextSlide, 5000);
  }

  function stopAutoSlide() {
    clearInterval(slideInterval);
    slideInterval = null;
  }

  if (nextBtn) nextBtn.addEventListener('click', function () { stopAutoSlide(); nextSlide(); startAutoSlide(); });
  if (prevBtn) prevBtn.addEventListener('click', function () { stopAutoSlide(); prevSlide(); startAutoSlide(); });

  dots.forEach(function (dot, i) {
    dot.addEventListener('click', function () {
      stopAutoSlide();
      goToSlide(i);
      startAutoSlide();
    });
  });

  if (slides.length > 0) {
    startAutoSlide();
  }

  if (scrollTopBtn) {
    scrollTopBtn.addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // ============================================
  // 5. Scroll Animations (Intersection Observer)
  // ============================================
  const animatedElements = document.querySelectorAll('.animate-on-scroll');

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.1,
      rootMargin: '0px 0px -50px 0px'
    });

    animatedElements.forEach(function (el) {
      observer.observe(el);
    });
  } else {
    // Fallback for older browsers
    animatedElements.forEach(function (el) {
      el.classList.add('visible');
    });
  }

  // ============================================
  // 6. Statistik Counter Animation
  // ============================================
  function animateCounter(el) {
    const target = parseInt(el.dataset.target, 10);
    if (isNaN(target) || target <= 0) {
      el.textContent = '0';
      return;
    }
    
    const duration = 2000;
    const step = Math.max(1, Math.floor(target / (duration / 16)));
    let current = 0;

    function update() {
      current += step;
      if (current >= target) {
        el.textContent = target.toLocaleString('id-ID');
      } else {
        el.textContent = current.toLocaleString('id-ID');
        requestAnimationFrame(update);
      }
    }

    update();
  }

  async function initCounters() {
    const counters = document.querySelectorAll('[data-counter]');
    
    // Attempt to fetch real database stats
    try {
      const res = await fetch('/api/penduduk/stats');
      const data = await res.json();
      
      if (data.status === 'success' && counters.length >= 4) {
        // Total Penduduk
        counters[0].dataset.target = data.total_penduduk;
        
        // Laki-laki
        const laki = data.jenis_kelamin.find(j => j.jenis_kelamin === 'L');
        counters[1].dataset.target = laki ? laki.jumlah : 0;
        
        // Perempuan
        const perempuan = data.jenis_kelamin.find(j => j.jenis_kelamin === 'P');
        counters[2].dataset.target = perempuan ? perempuan.jumlah : 0;
        
        // Kepala Keluarga
        const kk = data.shdk.find(s => s.shdk === 'Kepala Keluarga');
        counters[3].dataset.target = kk ? kk.jumlah : 0;
      }
    } catch (err) {
      console.warn('Gagal memuat statistik penduduk, menggunakan data bawaan.', err);
    }

    if ('IntersectionObserver' in window) {
      const counterObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            animateCounter(entry.target);
            counterObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.5 });

      counters.forEach(function (el) {
        counterObserver.observe(el);
      });
    } else {
      counters.forEach(function (el) {
        animateCounter(el);
      });
    }
  }

  initCounters();

  // ============================================
  // 7. Jadwal Sholat (Real-time Aladhan API)
  // ============================================
  async function fetchSholatTimes() {
    try {
      // API Aladhan untuk Kabupaten Majalengka
      const url = 'https://api.aladhan.com/v1/timingsByCity?city=Majalengka&country=Indonesia&method=11';
      const response = await fetch(url);
      const data = await response.json();
      
      if (data && data.code === 200) {
        const timings = data.data.timings;
        const sholatTimes = {
          subuh: timings.Fajr,
          dzuhur: timings.Dhuhr,
          ashar: timings.Asr,
          maghrib: timings.Maghrib,
          isya: timings.Isha
        };

        document.querySelectorAll('.sholat-time').forEach(function (el) {
          const name = el.dataset.name;
          if (sholatTimes[name]) {
            el.textContent = sholatTimes[name] + ' WIB';
          }
        });
      }
    } catch (err) {
      console.warn('Gagal mengambil jadwal sholat dari API, menggunakan fallback statis', err);
      // Fallback
      const fallbackTimes = { subuh: '04:30', dzuhur: '11:55', ashar: '15:10', maghrib: '17:45', isya: '19:00' };
      document.querySelectorAll('.sholat-time').forEach(function (el) {
        const name = el.dataset.name;
        if (fallbackTimes[name]) el.textContent = fallbackTimes[name] + ' WIB';
      });
    }
  }

  fetchSholatTimes();

  // ============================================
  // 8. Clock Widget (Simple Digital)
  // ============================================
  const clockEl = document.getElementById('digitalClock');
  const dateEl = document.getElementById('digitalDate');

  function updateClock() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    if (clockEl) {
      clockEl.textContent = hours + ':' + minutes + ':' + seconds;
    }

    if (dateEl) {
      const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      dateEl.textContent = days[now.getDay()] + ', ' +
        now.getDate() + ' ' + months[now.getMonth()] + ' ' + now.getFullYear();
    }
  }

  let clockInterval = null;
  function startClock() {
    if (clockInterval || (!clockEl && !dateEl) || document.hidden) return;
    updateClock();
    clockInterval = setInterval(updateClock, 1000);
  }
  function stopClock() {
    clearInterval(clockInterval);
    clockInterval = null;
  }

  if (clockEl || dateEl) startClock();

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopAutoSlide();
      stopClock();
    } else {
      startAutoSlide();
      startClock();
    }
  });

  // ============================================
  // 9. Typing Effect for Hero
  // ============================================
  const typingEl = document.getElementById('typingText');
  if (typingEl) {
    const texts = ['Website Resmi', 'Portal Informasi', 'Layanan Digital'];
    let textIndex = 0;
    let charIndex = 0;
    let isDeleting = false;

    function typeEffect() {
      const currentText = texts[textIndex];

      if (isDeleting) {
        typingEl.textContent = currentText.substring(0, charIndex - 1);
        charIndex--;
      } else {
        typingEl.textContent = currentText.substring(0, charIndex + 1);
        charIndex++;
      }

      let speed = isDeleting ? 50 : 100;

      if (!isDeleting && charIndex === currentText.length) {
        speed = 2000; // Pause at end
        isDeleting = true;
      } else if (isDeleting && charIndex === 0) {
        isDeleting = false;
        textIndex = (textIndex + 1) % texts.length;
        speed = 500;
      }

      setTimeout(typeEffect, speed);
    }

    typeEffect();
  }

  // ============================================
  // 10. Tab Switching for Berita
  // ============================================
  document.querySelectorAll('.berita-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.berita-tab').forEach(function (t) {
        t.classList.remove('active');
      });
      this.classList.add('active');
    });
  });

  // ============================================
  // 11. Smooth anchor scrolling
  // ============================================
  document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
    anchor.addEventListener('click', function (e) {
      const targetId = this.getAttribute('href');
      if (targetId === '#') return;
      e.preventDefault();
      const target = document.querySelector(targetId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
  // ============================================
  // 12. Check Auth Session globally
  // ============================================
  async function checkGlobalAuth() {
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      if (data.loggedIn && data.user) {
        const isStaff = data.user.role === 'admin' || data.user.role === 'operator';
        window.__authRole = data.user.role;
        const targetHref = isStaff ? '/admin' : '/layanan-mandiri';
        const targetLabel = isStaff ? 'Admin Panel' : 'Portal Warga';

        const loginLinks = document.querySelectorAll('a[href="/#layanan-mandiri"], a[href="/login"]');
        loginLinks.forEach(link => {
          link.href = targetHref;
          link.innerHTML = targetLabel;

          const parentContainer = link.closest('ul') || link.closest('.mobile-subnav');
          if (parentContainer && !parentContainer.querySelector('.btn-logout-global')) {
            const isMobile = parentContainer.classList.contains('mobile-subnav');
            if (!isMobile) {
              const li = document.createElement('li');
              li.className = 'nav-dropdown-item';
              li.innerHTML = '<a href="#" class="nav-dropdown-link btn-logout-global" style="color:#ef4444;" onclick="doLogout(event)">Logout</a>';
              parentContainer.appendChild(li);
            } else {
              const a = document.createElement('a');
              a.href = '#';
              a.className = 'btn-logout-global';
              a.style.color = '#ef4444';
              a.onclick = doLogout;
              a.innerHTML = 'Logout';
              parentContainer.appendChild(a);
            }
          }
        });
      }
    } catch (err) {}
  }
  
  checkGlobalAuth();

});

// Global Logout function
window.doLogout = async function(e) {
  if(e) e.preventDefault();
  const isStaff = window.__authRole === 'admin' || window.__authRole === 'operator';
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = isStaff ? '/admin/login' : '/';
};
