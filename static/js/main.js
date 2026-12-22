/* ------------------------------------------------------------
   Light and dark theme

   The colours live in css/style.css. This only sets
   data-theme="light" or "dark" on <html> and remembers the choice in
   localStorage, a small key-value store the browser keeps per
   website. The script in each page's <head> reads it back before the
   page is drawn, so the next page opens in the same theme.

   Until the visitor presses the button there is no data-theme at
   all, and the site follows the operating system.
   ------------------------------------------------------------ */

var root = document.documentElement;
var prefersLessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
var themeButton = document.querySelector('.theme-toggle');
var systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)');

function currentTheme() {
  if (root.dataset.theme) {
    return root.dataset.theme;
  }
  return systemPrefersDark.matches ? 'dark' : 'light';
}

/* aria-pressed="true" tells screen readers dark mode is on. The CSS
   uses the same attribute to swap the moon icon for the sun. */
function updateThemeButton() {
  if (themeButton) {
    themeButton.setAttribute('aria-pressed', String(currentTheme() === 'dark'));
  }
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  try {
    localStorage.setItem('theme', theme);
  } catch (error) {
    /* Storage can be blocked (some private windows). The theme still
       changes; it just won't be remembered on the next page. */
  }
  updateThemeButton();
}

function switchTheme() {
  var nextTheme = currentTheme() === 'dark' ? 'light' : 'dark';

  /* document.startViewTransition takes a picture of the page, runs
     the change, then animates from the picture to the new page.
     Browsers without it, and visitors who ask for less motion, get
     the change instantly. */
  if (!document.startViewTransition || prefersLessMotion.matches) {
    applyTheme(nextTheme);
    return;
  }

  /* The new colours spread out in a circle from the button, growing
     until the circle reaches the farthest corner. */
  var box = themeButton.getBoundingClientRect();
  var x = box.left + box.width / 2;
  var y = box.top + box.height / 2;
  var radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  root.classList.add('is-switching-theme');

  var transition = document.startViewTransition(function () {
    applyTheme(nextTheme);
  });

  transition.ready.then(function () {
    root.animate(
      {
        clipPath: [
          'circle(0px at ' + x + 'px ' + y + 'px)',
          'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'
        ]
      },
      {
        duration: 600,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        pseudoElement: '::view-transition-new(root)'
      }
    );
  }).catch(function () {
    /* The animation was skipped; the theme has still changed. */
  });

  transition.finished.finally(function () {
    root.classList.remove('is-switching-theme');
  });
}

if (themeButton) {
  updateThemeButton();
  themeButton.addEventListener('click', switchTheme);
  systemPrefersDark.addEventListener('change', updateThemeButton);
}

/* The back button can show a page straight from memory, exactly as
   it was left. Re-apply the saved theme when that happens. */
window.addEventListener('pageshow', function (event) {
  if (!event.persisted) {
    return;
  }
  try {
    var savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      root.dataset.theme = savedTheme;
    }
  } catch (error) {
    /* Nothing saved or storage blocked: keep what is on screen. */
  }
  updateThemeButton();
});

/* ------------------------------------------------------------
   Tabs on the home page

   Projects, Publications and Open Source share one place. Pressing a
   tab shows its panel and hides the other two; the rest of the page
   stays where it is. The address gets the panel's name
   (index.html#publications), so a link can open a given tab.
   ------------------------------------------------------------ */

var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));

function showTab(tab) {
  tabs.forEach(function (other) {
    var isOpen = other === tab;
    var panel = document.getElementById(other.getAttribute('aria-controls'));
    other.setAttribute('aria-selected', String(isOpen));
    /* Only the open tab is reached with the Tab key; the arrow keys
       move between the three. */
    other.tabIndex = isOpen ? 0 : -1;
    panel.classList.toggle('is-active', isOpen);
  });
}

/* Put a name in the address without moving the page. "push" adds a step
   for the back button; "replace" does not. Some previews don't allow
   either, and the page works without it. */
function setAddress(name, how) {
  try {
    history[how + 'State'](null, '', '#' + name);
  } catch (error) { /* keep the old address */ }
}

/* Open the tab that holds an entry, go to the entry and light it for a
   moment. Returns false if there is no such entry. */
function goToEntry(name) {
  var entry = name && document.getElementById(name);
  var panel = entry && entry.closest('.tab-panel');
  if (!panel || panel === entry) {
    return false;
  }
  showTab(document.getElementById(panel.getAttribute('aria-labelledby')));
  entry.scrollIntoView();
  entry.classList.add('is-target');
  setTimeout(function () {
    entry.classList.remove('is-target');
  }, 2000);
  return true;
}

/* Open the tab, or go to the entry, named in the address. */
function showTabFromAddress() {
  var name = window.location.hash.slice(1);
  tabs.forEach(function (tab) {
    if (tab.getAttribute('aria-controls') === name) {
      showTab(tab);
      tab.parentNode.scrollIntoView();
    }
  });
  if (!goToEntry(name) && name === 'skills') {
    document.getElementById(name).scrollIntoView();
  }
}

tabs.forEach(function (tab, index) {
  tab.addEventListener('click', function () {
    showTab(tab);
    setAddress(tab.getAttribute('aria-controls'), 'replace');
  });

  tab.addEventListener('keydown', function (event) {
    var step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    var next = tabs[(index + step + tabs.length) % tabs.length];
    next.focus();
    next.click();
  });
});

if (tabs.length) {
  showTabFromAddress();
  window.addEventListener('hashchange', showTabFromAddress);
}

/* ------------------------------------------------------------
   Skills on the home page

   Pressing a skill lists the projects, publications and open-source
   entries that used it; pressing it again closes the list. A button in
   the list opens the right tab and goes to the entry, and the browser's
   back button returns to the skills.
   ------------------------------------------------------------ */

var skillButtons = Array.prototype.slice.call(document.querySelectorAll('.skill'));
var skillHint = document.querySelector('.skill-hint');

skillButtons.forEach(function (button) {
  button.addEventListener('click', function () {
    var open = button.getAttribute('aria-pressed') !== 'true';
    skillButtons.forEach(function (other) {
      var isOpen = open && other === button;
      other.setAttribute('aria-pressed', String(isOpen));
      document.getElementById(other.getAttribute('aria-controls')).hidden = !isOpen;
    });
    skillHint.hidden = open;
    if (open) {
      document.querySelector('.skill-results').scrollIntoView({ block: 'nearest' });
    }
  });
});

document.querySelectorAll('.jump').forEach(function (link) {
  link.addEventListener('click', function (event) {
    /* Leave "open in a new tab" to the browser. */
    if (event.metaKey || event.ctrlKey || event.shiftKey) {
      return;
    }
    event.preventDefault();
    var name = link.getAttribute('href').slice(1);
    setAddress('skills', 'replace');
    setAddress(name, 'push');
    goToEntry(name);
  });
});
