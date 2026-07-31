const pages = Array.from(document.querySelectorAll(".page"));
const book = document.querySelector(".book");
const leftZone = document.querySelector(".click-zone.left");
const rightZone = document.querySelector(".click-zone.right");

let current = 0;
let isAnimating = false;
let wheelTotal = 0;
let wheelResetTimer = null;
let animationFallbackTimer = null;

const TURN_DURATION = 1100;
const WHEEL_THRESHOLD = 55;
const SWIPE_THRESHOLD = 52;

/* =====================================================
   PAGE STATE + STACK
===================================================== */
function updatePageState() {
  pages.forEach((page, index) => {
    page.classList.toggle("is-current", index === current);
    page.setAttribute("aria-hidden", index === current ? "false" : "true");

    // Trang chưa lật nằm theo thứ tự từ trên xuống.
    // Trang đã lật được hạ xuống phía sau để không chặn trang hiện tại.
    if (page.classList.contains("is-turning")) {
      page.style.zIndex = String(pages.length * 4);
    } else if (index < current) {
      page.style.zIndex = String(index + 1);
    } else {
      page.style.zIndex = String(pages.length * 2 - index);
    }
  });
}

function preloadAround(index) {
  [index - 1, index, index + 1, index + 2].forEach((pageIndex) => {
    if (pageIndex >= 0 && pageIndex < pages.length) {
      loadPageImages(pages[pageIndex]);
    }
  });
}

function finishTurn(page, direction) {
  window.clearTimeout(animationFallbackTimer);
  page.classList.remove("is-turning", `turn-${direction}`);
  page.style.zIndex = "";
  isAnimating = false;
  updatePageState();
}

function waitForTurn(page, direction) {
  const onTransitionEnd = (event) => {
    if (event.target !== page || event.propertyName !== "transform") return;
    page.removeEventListener("transitionend", onTransitionEnd);
    finishTurn(page, direction);
  };

  page.addEventListener("transitionend", onTransitionEnd);

  // Fallback phòng trường hợp trình duyệt không phát transitionend.
  animationFallbackTimer = window.setTimeout(() => {
    page.removeEventListener("transitionend", onTransitionEnd);
    finishTurn(page, direction);
  }, TURN_DURATION + 180);
}

function nextPage() {
  if (isAnimating || current >= pages.length - 1) return;

  isAnimating = true;
  const page = pages[current];

  preloadAround(current + 1);
  page.style.zIndex = String(pages.length * 4);
  page.classList.add("is-turning", "turn-forward");

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      page.classList.add("flipped");
      current += 1;
      updatePageState();
      waitForTurn(page, "forward");
    });
  });
}

function previousPage() {
  if (isAnimating || current <= 0) return;

  isAnimating = true;
  const page = pages[current - 1];

  preloadAround(current - 1);
  page.style.zIndex = String(pages.length * 4);
  page.classList.add("is-turning", "turn-backward");

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      page.classList.remove("flipped");
      current -= 1;
      updatePageState();
      waitForTurn(page, "backward");
    });
  });
}

/* =====================================================
   DESKTOP: MOUSE WHEEL / TRACKPAD
===================================================== */
function shouldIgnoreNavigation(target) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("#dev-panel, input, textarea, select, button, a"));
}

window.addEventListener(
  "wheel",
  (event) => {
    if (shouldIgnoreNavigation(event.target)) return;

    event.preventDefault();
    if (isAnimating) return;

    const dominantDelta =
      Math.abs(event.deltaY) >= Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;

    wheelTotal += dominantDelta;

    window.clearTimeout(wheelResetTimer);
    wheelResetTimer = window.setTimeout(() => {
      wheelTotal = 0;
    }, 160);

    if (wheelTotal >= WHEEL_THRESHOLD) {
      wheelTotal = 0;
      nextPage();
    } else if (wheelTotal <= -WHEEL_THRESHOLD) {
      wheelTotal = 0;
      previousPage();
    }
  },
  { passive: false }
);

/* =====================================================
   MOBILE / TABLET: HORIZONTAL SWIPE
===================================================== */
let touchStartX = 0;
let touchStartY = 0;
let touchEndX = 0;
let touchEndY = 0;
let touchTracking = false;

window.addEventListener(
  "touchstart",
  (event) => {
    if (event.touches.length !== 1 || shouldIgnoreNavigation(event.target)) return;

    const touch = event.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    touchEndX = touchStartX;
    touchEndY = touchStartY;
    touchTracking = true;
  },
  { passive: true }
);

window.addEventListener(
  "touchmove",
  (event) => {
    if (!touchTracking || event.touches.length !== 1) return;

    const touch = event.touches[0];
    touchEndX = touch.clientX;
    touchEndY = touch.clientY;

    const deltaX = touchEndX - touchStartX;
    const deltaY = touchEndY - touchStartY;

    // Chỉ chặn cuộn trình duyệt khi người dùng thực sự đang vuốt ngang.
    if (Math.abs(deltaX) > Math.abs(deltaY) + 8) {
      event.preventDefault();
    }
  },
  { passive: false }
);

window.addEventListener("touchend", () => {
  if (!touchTracking || isAnimating) {
    touchTracking = false;
    return;
  }

  const deltaX = touchEndX - touchStartX;
  const deltaY = touchEndY - touchStartY;
  const isHorizontalSwipe = Math.abs(deltaX) > Math.abs(deltaY) * 1.15;

  if (isHorizontalSwipe && Math.abs(deltaX) >= SWIPE_THRESHOLD) {
    if (deltaX < 0) nextPage();
    if (deltaX > 0) previousPage();
  }

  touchTracking = false;
});

window.addEventListener("touchcancel", () => {
  touchTracking = false;
});

/* =====================================================
   FALLBACK: CLICK + KEYBOARD
===================================================== */
rightZone?.addEventListener("click", nextPage);
leftZone?.addEventListener("click", previousPage);

document.addEventListener("keydown", (event) => {
  if (shouldIgnoreNavigation(event.target)) return;

  if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(event.key)) {
    event.preventDefault();
    nextPage();
  }

  if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) {
    event.preventDefault();
    previousPage();
  }
});

/* =====================================================
   DEV PAGE JUMP
===================================================== */
function goToPage(pageNumber) {
  let target = Number(pageNumber) - 1;
  if (!Number.isFinite(target)) return;

  target = Math.max(0, Math.min(target, pages.length - 1));

  // Nhảy nhanh không chạy liên tiếp hàng chục animation.
  book.classList.add("no-page-transition");

  pages.forEach((page, index) => {
    page.classList.toggle("flipped", index < target);
    page.classList.remove("is-turning", "turn-forward", "turn-backward");
    page.style.zIndex = "";
  });

  current = target;
  preloadAround(current);
  updatePageState();

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      book.classList.remove("no-page-transition");
    });
  });
}

function devJump() {
  const input = document.getElementById("dev-input");
  goToPage(parseInt(input.value, 10));
  input.value = "";
}

const devPanel = document.getElementById("dev-panel");
const devToggle = document.getElementById("dev-toggle");
const devInput = document.getElementById("dev-input");

devToggle?.addEventListener("click", () => {
  devPanel.classList.toggle("collapsed");
  devPanel.classList.toggle("expanded");
});

devInput?.addEventListener("keydown", function (event) {
  if (event.key === "Enter") {
    devJump();
    this.blur();
    devPanel.classList.remove("expanded");
    devPanel.classList.add("collapsed");
  }
});

/* =====================================================
   LAZY-LOAD BACKGROUND IMAGES
===================================================== */
function loadPageImages(page) {
  if (!page) return;

  const items = page.querySelectorAll("[data-bg]");

  items.forEach((element) => {
    const bg = element.getAttribute("data-bg");
    const position = element.getAttribute("data-pos");
    const size = element.getAttribute("data-size");
    const repeat = element.getAttribute("data-repeat");

    if (bg) {
      element.style.backgroundImage = `url('${bg}')`;
      element.style.backgroundSize = size || "cover";
      element.style.backgroundRepeat = repeat || "no-repeat";
      element.style.backgroundPosition = position || "center";
    }

    element.removeAttribute("data-bg");
  });
}

/* =====================================================
   PAGE NUMBER
===================================================== */
const totalPages = pages.length;

pages.forEach((page, index) => {
  const numberBox = page.querySelector(".page-number");
  if (!numberBox) return;

  const currentPage = String(index + 1).padStart(2, "0");
  const total = String(totalPages).padStart(2, "0");
  numberBox.textContent = `${currentPage} / ${total}`;
});

/* =====================================================
   INITIALIZE
===================================================== */
preloadAround(0);
updatePageState();
