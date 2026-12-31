// Three-state step champion, 1RB1RZ_1LB0RC_1LC1LA.
// https://wiki.bbchallenge.org/wiki/BB%283%29
const rules = {
  A: ["1RB", "1RZ"],
  B: ["1LB", "0RC"],
  C: ["1LC", "1LA"],
};
const machine = document.querySelector("#machine");
const whyButton = document.querySelector(".why");

if (machine && whyButton && typeof machine.showModal === "function") {
  const tape = machine.querySelector(".tape");
  const output = machine.querySelector("output");
  const next = machine.querySelector('[data-action="next"]');
  const back = machine.querySelector('[data-action="back"]');
  const reset = machine.querySelector('[data-action="reset"]');
  const frames = [{ state: "A", head: 0, ones: new Set() }];

  function render() {
    const { state, head, ones } = frames.at(-1);
    const halted = state === "Z";
    tape.replaceChildren();
    for (let cell = -3; cell <= 5; cell++) {
      const square = document.createElement("span");
      square.textContent = ones.has(cell) ? "1" : "0";
      if (cell === head) square.className = "head";
      tape.append(square);
    }
    output.textContent = `Step ${frames.length - 1} · ${halted ? "Halted" : "State " + state} · ${ones.size} ${ones.size === 1 ? "one" : "ones"}`;
    next.disabled = halted;
    back.disabled = reset.disabled = frames.length === 1;
  }

  next.addEventListener("click", () => {
    const { state, head, ones } = frames.at(-1);
    const [write, direction, to] = rules[state][Number(ones.has(head))];
    const updated = new Set(ones);
    if (write === "1") updated.add(head);
    else updated.delete(head);
    frames.push({
      state: to,
      head: head + (direction === "R" ? 1 : -1),
      ones: updated,
    });
    render();
    if (next.disabled) back.focus();
  });
  back.addEventListener("click", () => {
    frames.pop();
    render();
    if (back.disabled) next.focus();
  });
  reset.addEventListener("click", () => {
    frames.length = 1;
    render();
    next.focus();
  });
  whyButton.hidden = false;
  whyButton.addEventListener("click", () => {
    render();
    machine.showModal();
  });
}
