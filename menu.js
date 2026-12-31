const menuButton = document.querySelector(".menu-toggle");
const menu = document.getElementById("main-nav");
const narrow = window.matchMedia?.("(max-width: 820px)");

if (menuButton && menu && narrow) {
  function setOpen(open) {
    menuButton.hidden = !narrow.matches;
    menu.hidden = narrow.matches && !open;
    menuButton.setAttribute("aria-expanded", String(open));
  }

  setOpen(false);
  narrow.addEventListener("change", () => setOpen(false));
  menuButton.addEventListener("click", () => setOpen(menu.hidden));
  menu.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && narrow.matches && !menu.hidden) {
      setOpen(false);
      menuButton.focus();
    }
  });
}
