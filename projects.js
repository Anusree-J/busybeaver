// Without JS each project remains readable with its own outbound link.
const projectList = document.querySelector(".project-list");
if (projectList) {
  const items = [...projectList.querySelectorAll(".project")].map((project) => {
    const title = project.querySelector("h3");
    const panel = project.querySelector(".project-detail");
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-controls", panel.id);
    button.append(...title.childNodes);
    title.append(button);
    return { button, panel };
  });

  function selectProject(selected) {
    for (const { button, panel } of items) {
      const open = button === selected;
      button.setAttribute("aria-expanded", String(open));
      panel.hidden = !open;
    }
  }

  const narrow = window.matchMedia?.("(max-width: 740px)");
  items.forEach(({ button }, index) => {
    button.addEventListener("click", () => {
      const collapse =
        narrow?.matches && button.getAttribute("aria-expanded") === "true";
      selectProject(collapse ? null : button);
      // Closing an earlier project can move the new heading above the viewport.
      if (narrow?.matches && button.getBoundingClientRect().top < 0) {
        button.scrollIntoView({ block: "start" });
      }
    });
    button.addEventListener("keydown", (event) => {
      const next = {
        ArrowDown: index + 1,
        ArrowUp: index - 1,
        Home: 0,
        End: items.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = items[(next + items.length) % items.length].button;
      selectProject(target);
      target.focus();
    });
  });
  narrow?.addEventListener("change", () => {
    if (!narrow.matches && items.every(({ panel }) => panel.hidden)) {
      selectProject(items[0].button);
    }
  });
  projectList.style.setProperty("--project-count", items.length);
  projectList.classList.add("interactive");
  selectProject(narrow?.matches ? null : items[0].button);
}
