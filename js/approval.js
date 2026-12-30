export function createApprovalGate({ dialog, titleEl, descEl, confirmBtn, cancelBtn, onNotify }) {
  let pendingFn = null;

  function requestApproval({ kind, summary, onApproved }) {
    pendingFn = onApproved;
    titleEl.textContent = kind === "delete" ? "Approve Delete?" : "Approve Save?";
    descEl.textContent = summary;
    confirmBtn.className = kind === "delete" ? "btn btn--danger" : "btn btn--accent";
    confirmBtn.textContent = kind === "delete" ? "Approve Delete" : "Approve Save";
    dialog.showModal();
  }

  cancelBtn.addEventListener("click", () => {
    pendingFn = null;
    dialog.close();
    onNotify("Cancelled — no changes written.");
  });

  confirmBtn.addEventListener("click", () => {
    const fn = pendingFn;
    pendingFn = null;
    dialog.close();
    if (fn) fn();
  });

  return {
    requestApproval,
    isOpen: () => Boolean(dialog.open),
  };
}
